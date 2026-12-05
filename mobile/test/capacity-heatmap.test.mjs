import assert from 'node:assert/strict';
import test from 'node:test';
import { capacityBands, capacityFill, unknownCapacity } from '../src/capacityHeatmap.mjs';

test('различает пустые, загруженные и переполненные ячейки', () => {
  for (const [amount, band] of [[0, 0], [24, 1], [25, 2], [50, 3], [75, 4], [100, 5], [125, 5]]) {
    assert.deepEqual(capacityFill(amount, 100), { label: `${amount}%`, color: capacityBands[band].color });
  }
  assert.deepEqual(capacityFill(1, 200), { label: '<1%', color: capacityBands[1].color });
});

test('без вместимости не показывает нулевой или выдуманный процент', () => {
  for (const capacity of [null, 0, undefined]) {
    assert.deepEqual(capacityFill(15, capacity), { label: 'н/д', color: unknownCapacity.color });
  }
});
