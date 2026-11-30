import learn from './learn.js';
import smash from './smash.js';
import find from './find.js';
import spell from './spell.js';
import peekaboo from './peekaboo.js';
import wordmonsters from './wordmonsters.js';
import animalfarm from './animalfarm.js';
import sortit from './sortit.js';
import feed from './feed.js';
import puzzle from './puzzle.js';
import buildgo from './buildgo.js';
import reader from './reader/index.js';
import playrooms from './playrooms/index.js';

// registry order = original home order; category views filter this list
export const MODES = [learn, smash, find, spell, peekaboo, wordmonsters, animalfarm, buildgo, sortit, feed, puzzle, reader, playrooms];
