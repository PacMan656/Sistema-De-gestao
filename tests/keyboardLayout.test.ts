import assert from 'node:assert/strict';
import test from 'node:test';
import { KEYBOARD_ROWS } from '../src/shared/keyboardLayout.ts';

test('layout do teste de teclado não repete códigos', () => {
  const codes = KEYBOARD_ROWS.flat().map(([code]) => code);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of ['KeyA', 'Digit0', 'F12', 'IntlRo', 'Numpad9']) assert.ok(codes.includes(code), code);
});
