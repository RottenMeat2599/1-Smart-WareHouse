import assert from 'node:assert/strict';
import test from 'node:test';
import { checkLocationQr } from '../src/locationQr.mjs';

test('подтверждает подходящий QR и озвучивает нужный адрес при ошибке', () => {
  assert.deepEqual(checkLocationQr('A-1-1', 'A-1-1'), { error: '', speech: 'Правильная ячейка. Адрес А, 1, 1.' });
  assert.equal(checkLocationQr('A-1-2', 'A-1-2').error, '');
  const wrong = checkLocationQr('A-1-1', 'B-1-2');
  assert.match(wrong.error, /Нужна ячейка B-1-2/);
  assert.equal(wrong.speech, 'Неправильная ячейка. Нужна ячейка Б, 1, 2.');
  assert.match(checkLocationQr('A-1-2', 'A-1-1').error, /Нужна ячейка A-1-1/);
  assert.match(checkLocationQr('A-1-99', 'A-1-1').error, /QR-код ячейки A-1-99 не подходит/);
});

test('нормализует адреса и выдаёт отдельный ответ для других кодов', () => {
  assert.equal(checkLocationQr(' в‑1—20 ', 'B-1-20').error, '');
  for (const payload of ['2000000000015', 'https://example.com/A-1-1', 'Ячейка A-1-1', '']) {
    const result = checkLocationQr(payload, 'A-1-1');
    assert.match(result.error, /не содержит адрес ячейки/);
    assert.equal(result.speech, 'Код не содержит адрес ячейки.');
  }
});
