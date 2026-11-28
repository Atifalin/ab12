#!/usr/bin/env python3
"""Generate the reader mode's default voice clips with local Kokoro TTS.

Reads src/modes/reader/packs.json via tools/reader_keys.py (shared key rules),
synthesises rw_/rs_/rx_ clips into public/audio/ as mono AAC .m4a.
Never calls ElevenLabs — Kokoro only.

Usage:
    python3 tools/gen_reader_audio.py                 # all clips
    python3 tools/gen_reader_audio.py --only-missing  # skip existing + cached
    python3 tools/gen_reader_audio.py --only rs_      # one key prefix
    python3 tools/gen_reader_audio.py --list          # print keys, do nothing

Re-execs itself under the Kokoro venv python ($KOKORO_PY, default
/Volumes/EZdisk/AiVids/tools/kokoro-venv/bin/python).
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "audio"
CACHE = ROOT / "tools" / ".reader_audio_cache.json"
KOKORO_PY = os.environ.get("KOKORO_PY", "/Volumes/EZdisk/AiVids/tools/kokoro-venv/bin/python")
MODEL = os.environ.get("KOKORO_MODEL", str(Path.home() / ".cache/hyperframes/tts/models/kokoro-v1.0.onnx"))
VOICES = os.environ.get("KOKORO_VOICES", str(Path.home() / ".cache/hyperframes/tts/voices/voices-v1.0.bin"))
VOICE = os.environ.get("KOKORO_VOICE", "af_heart")
SPEED = {"word": 0.9, "extra": 0.9, "sent": 0.95}

sys.path.insert(0, str(ROOT / "tools"))
import reader_keys  # noqa: E402

# re-exec under the Kokoro venv once
if "kokoro_onnx" not in sys.modules and Path(KOKORO_PY).exists() \
        and Path(sys.executable) != Path(KOKORO_PY):
    os.execv(KOKORO_PY, [KOKORO_PY, str(Path(__file__).resolve()), *sys.argv[1:]])

SILENCE_TH = 10 ** (-45 / 20)


def trim(samples, sr):
    """Leading/trailing silence trim on a float sample list (20 ms RMS windows)."""
    import numpy as np
    a = np.asarray(samples, dtype=np.float64)
    n = len(a)
    win = max(1, int(sr * 0.02))
    th2 = SILENCE_TH ** 2
    cs = np.concatenate([[0.0], np.cumsum(a * a)])

    def loud(i):
        j = min(n, i + win)
        return (cs[j] - cs[i]) / (j - i) >= th2

    lo, hi = 0, n - 1
    while lo < n and not loud(lo):
        lo += win
    while hi > lo and not loud(max(0, hi - win)):
        hi -= win
    lo = max(0, lo - int(sr * 0.05))
    hi = min(n - 1, hi + int(sr * 0.12))
    return a[lo:hi + 1] if hi > lo else a


def main():
    clips = reader_keys.reader_clips()
    only = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
    only_missing = "--only-missing" in sys.argv
    if "--list" in sys.argv:
        for k, t, kind in clips:
            print(f"{k}\t{kind}\t{t}")
        print(f"{len(clips)} clips")
        return
    if only:
        clips = [c for c in clips if c[0].startswith(only)]

    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    todo = []
    for key, text, kind in clips:
        h = hashlib.sha256(f"{key}|{text}|{VOICE}|{SPEED.get(kind, 0.9)}".encode()).hexdigest()[:16]
        done = (OUT / f"{key}.m4a").exists() and cache.get(key) == h
        if only_missing and done:
            continue
        todo.append((key, text, kind, h))
    if not todo:
        print(f"nothing to do — {len(clips)} clips already generated")
        return
    print(f"{len(todo)} of {len(clips)} clips to synthesise (voice: {VOICE})")

    OUT.mkdir(exist_ok=True)
    # rl_<ch> letter babble: build from the bundled snd_<ch> clip — repeat the
    # phonic 3x, pitched up ~5 semitones into a silly squeaky voice (ffmpeg).
    letters = [c for c in todo if c[2] == "letter"]
    todo = [c for c in todo if c[2] != "letter"]
    for key, text, kind, h in letters:
        src = OUT / ("snd_" + key[3:] + ".m4a")
        if not src.exists():
            print(f"  !! {key}: missing source {src.name}")
            continue
        m4a = OUT / f"{key}.m4a"
        filt = "asetrate=44100*1.335,aresample=44100"
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(src), "-af", filt,
             str(Path(str(m4a) + ".tmp.m4a"))], check=True,
            capture_output=True)
        # repeat 3x with small gaps
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(Path(str(m4a) + ".tmp.m4a")),
             "-filter_complex",
             "[0:a]apad=pad_dur=0.12,asplit=3[a1][a2][a3];[a1][a2][a3]concat=n=3:v=0:a=1[out]",
             "-map", "[out]", "-c:a", "aac", "-b:a", "64k", str(m4a)],
            check=True, capture_output=True)
        Path(str(m4a) + ".tmp.m4a").unlink(missing_ok=True)
        cache[key] = h
    if letters:
        print(f"built {len(letters)} rl_ letter clips")

    if not todo:
        CACHE.write_text(json.dumps(cache, indent=1))
        return
    import kokoro_onnx
    import numpy as np
    import soundfile as sf
    model = kokoro_onnx.Kokoro(MODEL, VOICES)

    for i, (key, text, kind, h) in enumerate(todo, 1):
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "o.wav"
            samples, sr = model.create(text, voice=VOICE, speed=SPEED[kind])
            pcm = np.clip(trim(samples, sr), -1, 1) * 32767
            sf.write(str(wav), pcm.astype(np.int16), sr, subtype="PCM_16")
            m4a = OUT / f"{key}.m4a"
            subprocess.run(
                ["afconvert", "-f", "m4af", "-d", "aac", "-b", "64000",
                 str(wav), str(m4a)], check=True)
        cache[key] = h
        if i % 20 == 0 or i == len(todo):
            CACHE.write_text(json.dumps(cache))
            print(f"  {i}/{len(todo)}  {key}")
    CACHE.write_text(json.dumps(cache))
    print(f"done -> {OUT}")


if __name__ == "__main__":
    main()
