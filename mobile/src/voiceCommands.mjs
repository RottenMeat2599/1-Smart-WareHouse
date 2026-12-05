import { parseAddress, spokenAddress, stockSpeech } from './model.mjs';

const zoneNames = {
  a: 'A', а: 'A', эй: 'A',
  b: 'B', б: 'B', в: 'B', бе: 'B', бэ: 'B', вэ: 'B', би: 'B',
};

export function parseVoiceCommand(value) {
  const phrase = value.trim().replace(/[.!?]+$/, '').trim().toLocaleLowerCase('ru');
  if (/^где(?:[\s,:]|$)/u.test(phrase)) {
    const query = phrase
      .replace(/^где[\s,:]*/u, '')
      .replace(/^(?:товар|артикул)(?:[\s,:]+|$)/u, '')
      .replace(/^[«"“]+|[»"”]+$/gu, '')
      .trim();
    return query ? { type: 'product', query } : null;
  }

  const zoneQuery = phrase.match(/^сколько\s+(?:пустых|свободных)\s+ячеек\s+в\s+зоне\s+(.+)$/u);
  if (zoneQuery) {
    const word = zoneQuery[1];
    const zone = Object.hasOwn(zoneNames, word) ? zoneNames[word] : /^[a-z]$/.test(word) ? word.toUpperCase() : null;
    return zone ? { type: 'zone', zone } : null;
  }

  const address = parseAddress(phrase);
  return address ? { type: 'cell', address } : null;
}

export async function resolveVoiceCommand(api, command) {
  if (command.type === 'cell') {
    const cell = await api.cellByAddress(command.address);
    return { cell, speech: stockSpeech(cell) };
  }

  const cells = await api.cells();
  if (command.type === 'zone') {
    const zoneCells = cells.filter(cell => cell.zone === command.zone);
    const empty = zoneCells.filter(cell => !cell.occupied).length;
    const summary = zoneCells.length ? `Пустых ячеек: ${empty} из ${zoneCells.length}.` : 'Зона не найдена.';
    return { title: `Зона ${command.zone}`, summary, speech: `Зона ${spokenAddress(command.zone)}. ${summary}` };
  }

  const sku = command.query.replace(/^(?:sku|ску)[\s‐‑‒–—-]*(\d+)$/u, 'sku-$1');
  const matches = cells.flatMap(cell => cell.stocks
    .filter(stock => stock.product_name.toLocaleLowerCase('ru').includes(command.query) ||
      stock.product_sku?.toLowerCase().includes(sku))
    .map(stock => ({ ...stock, address: cell.address })));
  if (!matches.length) {
    const summary = 'На складе нет остатков по этому запросу.';
    return { title: 'Где товар', summary, speech: summary };
  }

  const spoken = matches.slice(0, 5).map(stock =>
    `${stock.product_name}, ячейка ${spokenAddress(stock.address)}, количество ${stock.quantity}`);
  if (matches.length > spoken.length) {
    spoken.push(`Всего совпадений: ${matches.length}. Полный список на экране`);
  }
  return { title: 'Где товар', matches, speech: spoken.join('. ') + '.' };
}
