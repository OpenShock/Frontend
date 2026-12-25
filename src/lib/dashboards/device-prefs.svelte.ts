/** Dashboard choices that are remembered on this device only: the last one used and the tab order. */

const LAST_KEY = 'openshock:dashboard-last';
const ORDER_KEY = 'openshock:dashboard-order';

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the choice then lasts until the page is closed.
  }
}

export class DashboardPrefs {
  #lastId = $state<string | null>(null);
  #order = $state.raw<string[]>([]);

  constructor() {
    const last = read(LAST_KEY);
    const order = read(ORDER_KEY);
    if (typeof last === 'string') this.#lastId = last;
    if (Array.isArray(order)) this.#order = order.filter((id) => typeof id === 'string');
  }

  get lastId() {
    return this.#lastId;
  }
  set lastId(id: string | null) {
    if (id === this.#lastId) return;
    this.#lastId = id;
    write(LAST_KEY, id);
  }

  /** Dashboards in the chosen order; ones that were never moved keep their place at the end. */
  sort<T extends { id: string }>(items: readonly T[]): T[] {
    const rank = (item: T) => {
      const index = this.#order.indexOf(item.id);
      return index < 0 ? Infinity : index;
    };
    return [...items].sort((a, b) => {
      const [ra, rb] = [rank(a), rank(b)];
      return ra === rb ? 0 : ra - rb;
    });
  }

  /** Moves a dashboard one tab to the left or right. `items` must be in the shown order. */
  move(items: readonly { id: string }[], id: string, direction: -1 | 1) {
    const order = items.map((i) => i.id);
    const from = order.indexOf(id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    this.#order = order;
    write(ORDER_KEY, order);
  }
}
