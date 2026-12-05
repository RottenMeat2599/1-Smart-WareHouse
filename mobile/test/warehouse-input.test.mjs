import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDemoApi } from '../src/demo.mjs';
import { confirmationPayload, mapRows, matchingCell, parseAddress, stockSpeech } from '../src/model.mjs';

const seed = JSON.parse(readFileSync(new URL('../../backend/seeds/demo.json', import.meta.url), 'utf8'));

test('карта показывает обе зоны по четыре ряда из пяти ячеек с исходными адресами', async () => {
  const cells = await createDemoApi(seed).cells();
  assert.equal(cells.length, 40);
  const racks = Array.from({ length: 20 }, (_, index) => index + 1);
  for (const zone of ['A', 'B']) {
    const rows = mapRows(cells.filter(cell => cell.zone === zone).reverse());
    assert.deepEqual(rows.map(row => row.length), [5, 5, 5, 5]);
    assert.deepEqual(rows.flat().map(cell => cell.address), racks.map(rack => `${zone}-1-${rack}`));
    for (const [rowIndex, row] of rows.entries()) {
      for (const [columnIndex, cell] of row.entries()) {
        assert.deepEqual([cell.row, cell.column], [rowIndex + 1, columnIndex + 1]);
      }
    }
  }
  assert.deepEqual(cells.filter(cell => matchingCell(cell, 'А-1-1')).map(cell => cell.address), ['A-1-1']);
  assert.equal(cells.filter(cell => matchingCell(cell, 'А-1')).length, 20);
});

test('карта сохраняет порядок адресов и ширину ячеек в неполном ряду', () => {
  const cells = [
    { id: 8, row: 2, column: 3 },
    { id: 5, row: 1, column: 11 },
    { id: 3, row: 1, column: 3 },
    { id: 6, row: 2, column: 1 },
    { id: 1, row: 1, column: 1 },
    { id: 4, row: 1, column: 10 },
  ];
  assert.deepEqual(mapRows(cells).map(row => row.map(cell => cell?.id ?? null)), [
    [1, 3, 4, 5, 6],
    [8, null, null, null, null],
  ]);
});

test('распознаёт адрес с цифрами, словами и произнесёнными дефисами', () => {
  for (const phrase of [
    'Остатки в ячейке А-1-1',
    'Остатки в ячейке а один один',
    'Остатки в ячейке А дефис один дефис один.',
  ]) {
    assert.equal(parseAddress(phrase), 'A-1-1');
  }
  assert.equal(parseAddress('Остатки в ячейке бэ'), null);
});

test('демо использует строковые EAN-13, пригодные для сканирования', () => {
  for (const { code } of seed.products) {
    assert.match(code, /^\d{13}$/);
    const weighted = [...code].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0);
    assert.equal(weighted % 10, 0, code);
  }
});

test('контрольный отбор проверяет этикетку, а голосовой ответ использует актуальный остаток', async () => {
  const api = createDemoApi(seed);
  const address = parseAddress('Остатки в ячейке А-1-1');
  const balances = async () => Promise.all(
    [address, 'A-1-2'].map(async cell => (await api.cellByAddress(cell)).stocks[0]?.quantity ?? 0),
  );
  const [picking, placement] = await api.tasks();
  assert.equal(placement.product_sku, 'SKU-0001');
  assert.equal(stockSpeech(await api.cellByAddress(address)), 'Ячейка А, 1, 1 пуста.');
  await assert.rejects(api.cellByAddress('A-99-99'), { code: 'CELL_NOT_FOUND' });

  await api.confirmTask(placement.id, confirmationPayload(placement, 10));
  assert.deepEqual(await balances(), [10, 0]);

  const movement = await api.createMovement({
    type: 'movement', product_id: 1, source_cell_id: 1, target_cell_id: 2, planned_quantity: 4,
  });
  await api.confirmTask(movement.id, confirmationPayload(movement, 4));
  assert.deepEqual(await balances(), [6, 4]);

  await assert.rejects(api.validateCode(picking.id, '2000000000022'), { code: 'PRODUCT_CODE_MISMATCH' });
  await assert.rejects(api.validateCode(picking.id, '2000000009995'), { code: 'UNKNOWN_PRODUCT_CODE' });
  assert.deepEqual(await balances(), [6, 4]);

  const code = '2000000000015';
  assert.equal((await api.validateCode(picking.id, code)).sku, 'SKU-0001');
  await api.confirmTask(picking.id, confirmationPayload(picking, 3, code));
  assert.deepEqual(await balances(), [6, 1]);
  assert.equal(stockSpeech(await api.cellByAddress(address)), 'Ячейка А, 1, 1. Вода питьевая, 6 единиц.');
  assert.equal((await api.cellByAddress(address)).stocks[0].product_sku, 'SKU-0001');
  assert.equal((await api.operations())[0].product_sku, 'SKU-0001');
});
