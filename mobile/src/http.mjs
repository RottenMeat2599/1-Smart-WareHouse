export class WarehouseError extends Error {
  constructor(message, { code, status, uncertain = false } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.uncertain = uncertain;
  }
}

export function createHttpApi(base, fetcher = fetch) {
  const apiUrl = base.trim().replace(/\/+$/, '');

  async function request(path, { body, expected = 200, signal } = {}) {
    const writing = body !== undefined;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    const timeout = setTimeout(cancel, 8000);
    try {
      let response;
      try {
        response = await fetcher(apiUrl + path, {
          signal: controller.signal,
          headers: { Accept: 'application/json', ...(writing && { 'Content-Type': 'application/json' }) },
          ...(writing && { method: 'POST', body: JSON.stringify(body) }),
        });
      } catch {
        throw new WarehouseError('Сервер склада недоступен. Проверьте подключение.', { uncertain: writing });
      }
      const data = await response.json().catch(() => null);
      if (response.status !== expected) {
        throw new WarehouseError(data?.error?.message ?? `Ошибка сервера (HTTP ${response.status}).`, {
          code: data?.error?.code,
          status: response.status,
          uncertain: writing && (response.ok || response.status >= 500),
        });
      }
      if (!data || typeof data !== 'object') {
        throw new WarehouseError('Сервер прислал ответ в неизвестном формате.', { uncertain: writing });
      }
      return data;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
    }
  }

  async function list(path, signal) {
    const { items } = await request(path, { signal });
    if (!Array.isArray(items)) throw new WarehouseError('Сервер прислал список в неизвестном формате.');
    return items;
  }

  return {
    cells: signal => list('/cells', signal),
    cellByAddress: address => request(`/cells/by-address/${encodeURIComponent(address)}`),
    tasks: signal => list('/tasks?status=pending', signal),
    task: id => request(`/tasks/${id}`),
    createMovement: body => request('/tasks', { body, expected: 201 }),
    validateCode: (id, code) => request(`/tasks/${id}/validate-code`, { body: { code } }),
    confirmTask: (id, body) => request(`/tasks/${id}/confirm`, { body }),
    operations: signal => list('/operations', signal),
  };
}
