"""Shared clip-key rules for the reader mode (Word Fun Reader).

Used by tools/studio.py (/api/reader), tools/gen_reader_audio.py and
tools/gen_audio.py so key generation cannot drift from the game's JS:

    slug   = lowercase, non-alphanumerics -> '_'  (same as slug() in content.js)
    word   = rw_<slug>
    sent   = rs_<packid>_<slug>
    extras = bracketed sentence words other than the target word; each gets
             rw_<slug> when the word is itself a pack word, else rx_<slug>
"""
import json
import re
import string
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKS_JSON = ROOT / "src" / "modes" / "reader" / "packs.json"


def slug(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def load_packs():
    return json.loads(PACKS_JSON.read_text())


def brackets(sentence):
    return re.findall(r"\[([^\]]+)\]", sentence)


def clean(sentence):
    return re.sub(r"[\[\]]", "", sentence)


def pack_words(packs):
    return {slug(w["w"]) for p in packs for w in p["words"]}


def extra_key(word, all_words):
    return ("rw_" if slug(word) in all_words else "rx_") + slug(word)


def reader_packs():
    """API shape: packs with per-word computed clip keys + plain sentence text."""
    data = load_packs()
    all_words = pack_words(data["packs"])
    out = []
    for p in data["packs"]:
        words = []
        for w in p["words"]:
            extras, seen = [], set()
            for b in brackets(w["s"]):
                if slug(b) == slug(w["w"]) or slug(b) in seen:
                    continue
                seen.add(slug(b))
                extras.append({"word": b, "key": extra_key(b, all_words)})
            kid_head = None
            if w.get("kid"):
                kd = next((k for k in data.get("kids", []) if k["id"] == w["kid"]), None)
                kid_head = kd["head"] if kd else None
            words.append({
                "w": w["w"], "emoji": w.get("emoji", ""), "kid_head": kid_head,
                "sentence": clean(w.get("stts") or w["s"]),
                "word_key": "rw_" + slug(w["w"]),
                "sent_key": f"rs_{p['id']}_{slug(w['w'])}",
                "extras": extras,
            })
        out.append({"id": p["id"], "title": p["title"],
                    "emoji": p.get("emoji", ""), "color": p.get("color", "#ff5c8a"),
                    "words": words})
    return out


# mirror of LETTER_SOUNDS in src/content.js — keep in sync
LETTER_SOUNDS = {
    "a": "ah", "b": "buh", "c": "kuh", "d": "duh", "e": "eh", "f": "fff",
    "g": "guh", "h": "hhh", "i": "ih", "j": "juh", "k": "kuh", "l": "lll",
    "m": "mmm", "n": "nnn", "o": "aw", "p": "puh", "q": "kwuh", "r": "rrr",
    "s": "sss", "t": "tuh", "u": "uh", "v": "vvv", "w": "wuh", "x": "ks",
    "y": "yuh", "z": "zzz",
}


def letter_clips():
    """rl_<a-z> babble keys — recordable letter voices for tap/hold."""
    return [("rl_" + ch, "{} \u2014 \"{}! {}! {}!\"".format(ch.upper(), snd, snd, snd), "letter")
            for ch, snd in LETTER_SOUNDS.items()]


def reader_clips():
    """Flat [(key, text, kind)] for generation/manifests. kind: word|sent|extra."""
    data = load_packs()
    all_words = pack_words(data["packs"])
    clips, seen = [], set()

    def add(key, text, kind):
        if key not in seen:
            seen.add(key)
            clips.append((key, text, kind))

    for p in data["packs"]:
        for w in p["words"]:
            add("rw_" + slug(w["w"]), (w.get("tts") or w["w"]) + "!", "word")
            add(f"rs_{p['id']}_{slug(w['w'])}", clean(w.get("stts") or w["s"]), "sent")
            for b in brackets(w["s"]):
                if slug(b) == slug(w["w"]):
                    continue
                add(extra_key(b, all_words), b + "!", "extra")
    for key, text, kind in letter_clips():
        add(key, text, kind)
    return clips
