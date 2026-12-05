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
  if (!address) return 'Код не содержит адрес ячейки. Отсканируйте QR-код на ячейке.';
  if (address !== locationAddress(expectedAddress)) {
    return `QR-код ячейки ${address} не подходит. Нужна ячейка ${expectedAddress}.`;
  }
  return '';
}
