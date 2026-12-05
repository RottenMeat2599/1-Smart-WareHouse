import assert from 'node:assert/strict';
import test from 'node:test';
import { checkLocationQr } from '../src/locationQr.mjs';

test('accepts organizer QR payloads for source and destination independently', () => {
  assert.equal(checkLocationQr('A-1-1', 'A-1-1'), '');
  assert.equal(checkLocationQr('A-1-2', 'A-1-2'), '');
  assert.match(checkLocationQr('A-1-1', 'A-1-2'), /Нужна ячейка A-1-2/);
  assert.match(checkLocationQr('A-1-2', 'A-1-1'), /Нужна ячейка A-1-1/);
  assert.match(checkLocationQr('A-1-99', 'A-1-1'), /QR-код ячейки A-1-99 не подходит/);
});

test('normalizes visually identical addresses and rejects other content', () => {
  assert.equal(checkLocationQr(' в‑1—20 ', 'B-1-20'), '');
  for (const payload of ['2000000000015', 'https://example.com/A-1-1', 'Ячейка A-1-1', '']) {
    assert.match(checkLocationQr(payload, 'A-1-1'), /не содержит адрес ячейки/);
  }
});
