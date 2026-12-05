export const capacityBands = [
  { below: 1, label: '0%', color: '#e7ede8' },
  { below: 25, label: '<25%', color: '#d7ecd8' },
  { below: 50, label: '25–49%', color: '#b9dfbd' },
  { below: 75, label: '50–74%', color: '#ffe09c' },
  { below: 100, label: '75–99%', color: '#f8bdac' },
  { below: Infinity, label: '100%+', color: '#f49d92' },
];

export const unknownCapacity = { label: 'Нет данных', color: '#e1e3e5' };

export function capacityFill(amount, capacity) {
  if (!Number.isFinite(capacity) || capacity <= 0) {
    return { label: 'н/д', color: unknownCapacity.color };
  }
  const percent = Math.floor(amount * 100 / capacity);
  const band = amount > 0 && percent === 0
    ? capacityBands[1]
    : capacityBands.find(({ below }) => percent < below);
  return {
    label: amount > 0 && percent === 0 ? '<1%' : `${percent}%`,
    color: band.color,
  };
}
