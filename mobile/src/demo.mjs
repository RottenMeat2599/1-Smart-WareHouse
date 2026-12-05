import { WarehouseError } from './http.mjs';

export function createDemoApi(seed) {
  const products = new Map(seed.products.map(product => [product.id, product]));
  const locations = new Map(seed.cells.map(cell => [cell.id, cell]));
  const inventory = new Map(seed.cells.map(cell => [cell.id, new Map()]));
  for (const stock of seed.stocks) {
    if (stock.quantity > 0) inventory.get(stock.cell_id).set(stock.product_id, stock.quantity);
  }
  const tasks = [];
  const operations = [];

  function fail(code, message) {
    throw new WarehouseError(message, { code });
  }

  function cellView(id) {
    const stocks = Array.from(inventory.get(id), ([product_id, quantity]) => {
      const { name, sku } = products.get(product_id);
      return { product_id, product_name: name, product_sku: sku, quantity };
    }).sort((a, b) => a.product_id - b.product_id);
    return { ...locations.get(id), occupied: stocks.length > 0, stocks };
  }

  function create(input) {
    const product = products.get(input.product_id);
    const source = input.source_cell_id ?? null;
    const target = input.target_cell_id ?? null;
    const task = {
      ...input,
      id: tasks.length + 1,
      status: 'pending',
      product_name: product.name,
      product_sku: product.sku,
      source_cell_id: source,
      target_cell_id: target,
      source_address: locations.get(source)?.address ?? null,
      target_address: locations.get(target)?.address ?? null,
      created_at: new Date().toISOString(),
      actual_quantity: null,
      completed_at: null,
    };
    tasks.unshift(task);
    return { ...task };
  }

  function findTask(id) {
    const task = tasks.find(candidate => candidate.id === id);
    if (!task) fail('TASK_NOT_FOUND', 'Задание не найдено.');
    return task;
  }

  function checkCode(task, code) {
    const product = seed.products.find(item => item.code === code);
    if (!product) fail('UNKNOWN_PRODUCT_CODE', 'Товар с таким кодом не найден.');
    if (product.id !== task.product_id) fail('PRODUCT_CODE_MISMATCH', 'Код принадлежит другому товару.');
    return product;
  }

  create({ type: 'placement', product_id: 1, target_cell_id: 1, planned_quantity: 10 });
  create({ type: 'picking', product_id: 1, source_cell_id: 2, planned_quantity: 3 });

  return {
    async cells() { return Array.from(locations.keys(), cellView); },
    async cellByAddress(address) {
      const location = seed.cells.find(cell => cell.address === address);
      if (!location) fail('CELL_NOT_FOUND', `Ячейка ${address} не найдена.`);
      return cellView(location.id);
    },
    async tasks() { return tasks.filter(task => task.status === 'pending').map(task => ({ ...task })); },
    async task(id) { return { ...findTask(id) }; },
    async createMovement(input) {
      if (!products.has(input.product_id)) fail('PRODUCT_NOT_FOUND', 'Товар не найден.');
      if (!locations.has(input.source_cell_id) || !locations.has(input.target_cell_id)) {
        fail('CELL_NOT_FOUND', 'Ячейка не найдена.');
      }
      if (input.source_cell_id === input.target_cell_id || !Number.isInteger(input.planned_quantity) || input.planned_quantity < 1) {
        fail('VALIDATION_ERROR', 'Проверьте ячейки и количество.');
      }
      return create(input);
    },
    async validateCode(id, code) { return { ...checkCode(findTask(id), code) }; },
    async confirmTask(id, input) {
      const task = findTask(id);
      const amount = input.actual_quantity;
      if (task.status === 'completed') fail('TASK_ALREADY_COMPLETED', 'Задание уже выполнено.');
      if (!Number.isInteger(amount) || amount < 1 || amount > task.planned_quantity) {
        fail('VALIDATION_ERROR', 'Фактическое количество должно быть в пределах плана.');
      }
      if ((input.source_cell_id ?? null) !== task.source_cell_id || (input.target_cell_id ?? null) !== task.target_cell_id) {
        fail('CELL_MISMATCH', 'Ячейка не соответствует заданию.');
      }
      if (task.type === 'picking') checkCode(task, input.scanned_code);
      const source = inventory.get(task.source_cell_id);
      const target = inventory.get(task.target_cell_id);
      const balance = source?.get(task.product_id) ?? 0;
      if (source && balance < amount) fail('INSUFFICIENT_STOCK', 'Недостаточно товара в исходной ячейке.');
      if (source) {
        if (balance === amount) source.delete(task.product_id);
        else source.set(task.product_id, balance - amount);
      }
      if (target) target.set(task.product_id, (target.get(task.product_id) ?? 0) + amount);
      task.status = 'completed';
      task.actual_quantity = amount;
      task.completed_at = new Date().toISOString();
      operations.unshift({ ...task, id: operations.length + 1, task_id: task.id, quantity: amount, created_at: task.completed_at });
      return { ...task };
    },
    async operations() { return operations.map(operation => ({ ...operation })); },
  };
}
