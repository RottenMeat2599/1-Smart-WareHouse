import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDemoApi } from '../src/demo.mjs';
import { parseVoiceCommand, resolveVoiceCommand } from '../src/voiceCommands.mjs';

const seed = JSON.parse(readFileSync(new URL('../../backend/seeds/demo.json', import.meta.url), 'utf8'));

test('распознаёт команды по ячейке, товару и свободным ячейкам', () => {
  assert.deepEqual(parseVoiceCommand('Остатки в ячейке А-1-1'), { type: 'cell', address: 'A-1-1' });
  assert.deepEqual(parseVoiceCommand('Где товар: «Вода питьевая»?'), { type: 'product', query: 'вода питьевая' });
  assert.deepEqual(parseVoiceCommand('Сколько свободных ячеек в зоне Б ?'), { type: 'zone', zone: 'B' });
  assert.equal(parseVoiceCommand('Где товар?'), null);
});

test('голосовой поиск товара и подсчёт ячеек учитывают последнее размещение', async () => {
  const api = createDemoApi(seed);
  const run = text => resolveVoiceCommand(api, parseVoiceCommand(text));
  const originalEmpty = (await api.cells()).filter(cell => cell.zone === 'A' && !cell.occupied).length;
  assert.equal((await run('Сколько пустых ячеек в зоне А')).summary, `Пустых ячеек: ${originalEmpty} из 20.`);
  assert.equal((await run('Где товар SKU-0001')).matches, undefined);
  const task = (await api.tasks()).find(candidate => candidate.type === 'placement');
  await api.confirmTask(task.id, { target_cell_id: 1, actual_quantity: 10 });

  const result = await run('Где товар ску 0001');
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].address, 'A-1-1');
  assert.equal(result.matches[0].quantity, 10);
  assert.match(result.speech, /Ячейка А, 1, 1/iu);
  assert.equal((await run('Сколько пустых ячеек в зоне А')).summary, `Пустых ячеек: ${originalEmpty - 1} из 20.`);
  assert.equal((await run('Сколько пустых ячеек в зоне Z')).summary, 'Зона не найдена.');
});
