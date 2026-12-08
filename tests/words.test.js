import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORDS } from '../src/words.js';
import { FORBIDDEN_LETTERS, HARD_LETTERS, isValidWord } from '../src/letters.js';

test('words: только статические буквы, без запрещённых', () => {
  assert.ok(WORDS.length > 0);
  for (const word of WORDS) {
    assert.ok(isValidWord(word), `слово ${word} содержит недопустимые буквы`);
    for (const l of FORBIDDEN_LETTERS) assert.ok(!word.includes(l), `${word}: запрещённая буква ${l}`);
  }
});

test('words: без повторов', () => {
  assert.equal(new Set(WORDS).size, WORDS.length);
});

test('words: без сложных букв — модель различает их хуже', () => {
  for (const word of WORDS) {
    for (const l of HARD_LETTERS) assert.ok(!word.includes(l), `${word}: сложная буква ${l}`);
  }
});
