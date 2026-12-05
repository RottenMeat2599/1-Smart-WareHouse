import { spokenAddress } from './model.mjs';

const visualMatches = { А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', К: 'K', М: 'M', О: 'O', Р: 'P', Т: 'T', Х: 'X', У: 'Y' };

function locationAddress(value) {
  const normalized = value.trim().toUpperCase().replace(/[‐‑‒–—―−﹣－]/gu, '-');
  const match = /^([A-ZАВСЕНКМОРТХУ])-(\d+)-(\d+)$/u.exec(normalized);
  if (!match) return null;
  const [, zone, row, column] = match;
  return `${visualMatches[zone] ?? zone}-${row}-${column}`;
}

export function checkLocationQr(value, expectedAddress) {
  const address = locationAddress(value);
  const expected = spokenAddress(expectedAddress);
  if (!address) {
    return {
      error: 'Код не содержит адрес ячейки. Отсканируйте QR-код на ячейке.',
      speech: 'Код не содержит адрес ячейки.',
    };
  }
  if (address !== locationAddress(expectedAddress)) {
    return {
      error: `QR-код ячейки ${address} не подходит. Нужна ячейка ${expectedAddress}.`,
      speech: `Неправильная ячейка. Нужна ячейка ${expected}.`,
    };
  }
  return { error: '', speech: `Правильная ячейка. Адрес ${expected}.` };
}
