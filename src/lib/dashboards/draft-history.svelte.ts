import { type DashboardLayout, layoutsEqual } from './layout';

const MAX_STEPS = 100;

/** The layout being edited, with undo and redo. */
export class DraftHistory {
  #current = $state.raw<DashboardLayout>()!;
  #past = $state.raw<DashboardLayout[]>([]);
  #future = $state.raw<DashboardLayout[]>([]);

  constructor(initial: DashboardLayout) {
    this.#current = initial;
  }

  get current() {
    return this.#current;
  }
  get canUndo() {
    return this.#past.length > 0;
  }
  get canRedo() {
    return this.#future.length > 0;
  }

  /** Records a change. Changes that leave the layout as it was don't become a step. */
  set(next: DashboardLayout) {
    if (layoutsEqual(next, this.#current)) return;
    this.#past = [...this.#past, this.#current].slice(-MAX_STEPS);
    this.#future = [];
    this.#current = next;
  }

  undo() {
    const previous = this.#past.at(-1);
    if (!previous) return;
    this.#past = this.#past.slice(0, -1);
    this.#future = [this.#current, ...this.#future];
    this.#current = previous;
  }

  redo() {
    const [next, ...rest] = this.#future;
    if (!next) return;
    this.#past = [...this.#past, this.#current];
    this.#future = rest;
    this.#current = next;
  }
}
