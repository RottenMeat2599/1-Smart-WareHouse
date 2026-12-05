export const taskNames = {
  placement: 'Размещение',
  movement: 'Перемещение',
  picking: 'Отбор',
};

const integerLimit = 2147483647;
const numberWords = {
  один: 1, одна: 1, единица: 1, два: 2, две: 2, три: 3, четыре: 4,
  пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10,
  одиннадцать: 11, двенадцать: 12, тринадцать: 13, четырнадцать: 14,
  пятнадцать: 15, шестнадцать: 16, семнадцать: 17, восемнадцать: 18,
  девятнадцать: 19, двадцать: 20, тридцать: 30, сорок: 40,
  пятьдесят: 50, шестьдесят: 60, семьдесят: 70, восемьдесят: 80, девяносто: 90,
};
const zoneLetters = { а: 'A', б: 'B', бе: 'B', вэ: 'B', в: 'B', эй: 'A', би: 'B' };

export function parseAddress(transcript) {
  const words = transcript.toLowerCase()
    .replace(/[-‐‑‒–—−.,:;!?]+/gu, ' ')
    .replace(/([a-zа-яё])(?=\d)/gu, '$1 ')
    .replace(/(\d)(?=[a-zа-яё])/gu, '$1 ')
    .trim().split(/\s+/u).filter(word => word !== 'дефис' && word !== 'тире');
  const address = [];
  let spokenTens = false;
  for (const word of words) {
    const digits = /^\d+$/.test(word);
    const number = digits ? Number(word) : numberWords[word];
    if (Number.isInteger(number)) {
      if (spokenTens && !digits && number < 10) {
        address[address.length - 1] += number;
        spokenTens = false;
      } else {
        address.push(number);
        spokenTens = !digits && number >= 20 && number % 10 === 0;
      }
    } else {
      address.push(zoneLetters[word] ?? word.toUpperCase());
      spokenTens = false;
    }
  }
  const normalized = address.join(' ');
  const match = normalized.match(/(?:^|\s)([A-Z])\s*(\d+)\s+(\d+)(?:\s|$)/u);
  return match && Number(match[2]) > 0 && Number(match[3]) > 0
    ? `${match[1]}-${Number(match[2])}-${Number(match[3])}`
    : null;
}

export function quantityValue(text, maximum = integerLimit) {
  if (!/^\d+$/.test(text.trim())) return null;
  const amount = Number(text);
  return Number.isInteger(amount) && amount > 0 && amount <= maximum ? amount : null;
}

export function matchingCell(cell, search) {
  const query = search.trim().toLocaleLowerCase('ru');
  if (!query) return true;
  const address = parseAddress(query);
  const addressPrefix = query.replace(/^([абв])(?=[\s\d-]|$)/u, (_, zone) => zoneLetters[zone].toLowerCase());
  const addressMatches = address ? cell.address === address : cell.address.toLowerCase().includes(addressPrefix);
  return addressMatches || cell.stocks.some(stock =>
    stock.product_name.toLocaleLowerCase('ru').includes(query) || stock.product_sku?.toLowerCase().includes(query));
}

export function productLabel({ product_name, product_sku }) {
  return product_sku ? `${product_name} · ${product_sku}` : product_name;
}

export function mapGrid(cells) {
  const rows = [...new Set(cells.map(cell => cell.row))].sort((a, b) => a - b);
  const columns = [...new Set(cells.map(cell => cell.column))].sort((a, b) => a - b);
  const coordinates = new Map(cells.map(cell => [`${cell.row}:${cell.column}`, cell]));
  return { columns, rows, at: (row, column) => coordinates.get(`${row}:${column}`) };
}

export function movementPayload(draft, amount) {
  return {
    type: 'movement',
    product_id: draft.productId,
    source_cell_id: draft.sourceId,
    target_cell_id: draft.targetId,
    planned_quantity: amount,
  };
}

export function confirmationPayload(task, amount, code) {
  return {
    actual_quantity: amount,
    ...(task.source_cell_id != null && { source_cell_id: task.source_cell_id }),
    ...(task.target_cell_id != null && { target_cell_id: task.target_cell_id }),
    ...(task.type === 'picking' && { scanned_code: code }),
  };
}

export function spokenAddress(address) {
  const [zone, ...coordinates] = address.split('-');
  const spokenZone = { A: 'А', B: 'Б' }[zone] ?? zone;
  return [spokenZone, ...coordinates].join(', ');
}

export function stockSpeech(cell) {
  const address = spokenAddress(cell.address);
  if (!cell.stocks.length) return `Ячейка ${address} пуста.`;

  const plural = new Intl.PluralRules('ru-RU');
  const units = { one: 'единица', few: 'единицы', many: 'единиц', other: 'единицы' };
  const stocks = cell.stocks.map(({ product_name, quantity }) => `${product_name}, ${quantity} ${units[plural.select(quantity)]}`);
  return `Ячейка ${address}. ${stocks.join('. ')}.`;
}
