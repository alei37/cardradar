import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyParty, classifyPopularity, curatedRank, normalizeTitleKey } from '../packages/catalog/src/classify.ts';
import { POPULAR_TITLES } from '../packages/catalog/src/popular.ts';

test('classifyParty recognises Nintendo and third-party publishers', () => {
  assert.equal(classifyParty('Nintendo', 'Nintendo'), 'first_party');
  assert.equal(classifyParty('Nintendo', 'Monolith Soft'), 'first_party');
  assert.equal(classifyParty('CAPCOM', 'Capcom'), 'third_party');
  assert.equal(classifyParty(undefined, undefined), 'third_party');
});

test('popularity rank and tier follow the curated list', () => {
  assert.equal(curatedRank(POPULAR_TITLES[0]), 0);
  assert.equal(curatedRank(`${POPULAR_TITLES[0]} (Deluxe)`), 1000);
  assert.equal(classifyPopularity(POPULAR_TITLES[0], 'Nintendo'), 'hot');
  assert.equal(classifyPopularity(POPULAR_TITLES[80], 'SEGA'), 'normal');
  assert.equal(classifyPopularity(POPULAR_TITLES[200], 'Some Indie'), 'niche');
  assert.equal(classifyPopularity('Unknown Tiny Game', 'Indie Studio'), 'niche');
  assert.equal(classifyPopularity('Unknown Nintendo Game', 'Nintendo'), 'hot');
  assert.equal(normalizeTitleKey('The Legend of Zelda™: Tears of the Kingdom'), 'the legend of zelda tears of the kingdom');
});
