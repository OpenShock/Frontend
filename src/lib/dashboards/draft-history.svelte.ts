import { type DashboardLayout, layoutsEqual } from './layout';

const MAX_STEPS = 100;

/** The layout being edited, with undo and redo. */
export class DraftHistory {
  #current = $state.raw<DashboardLayout>()!;
  #past = $state.raw<DashboardLayout[]>([]);
  #future = $state.raw<DashboardLayout[]>([]);

  #jumps = $state(0);
  #lastMerge: string | undefined;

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

  /** Counts undos and redos, for whoever keeps a copy of what they are editing. */
  get jumps() {
    return this.#jumps;
  }

  /**
   * Records a change. Changes that leave the layout as it was don't become a step, and neither do
   * consecutive ones with the same `merge` key, so typing a title is undone at once.
   */
  set(next: DashboardLayout, merge?: string) {
    if (layoutsEqual(next, this.#current)) return;
    if (!merge || merge !== this.#lastMerge) {
      this.#past = [...this.#past, this.#current].slice(-MAX_STEPS);
    }
    this.#lastMerge = merge;
    this.#future = [];
    this.#current = next;
  }

  #jump() {
    this.#jumps++;
    this.#lastMerge = undefined;
  }

  undo() {
    const previous = this.#past.at(-1);
    if (!previous) return;
    this.#jump();
    this.#past = this.#past.slice(0, -1);
    this.#future = [this.#current, ...this.#future];
    this.#current = previous;
  }

  redo() {
    const [next, ...rest] = this.#future;
    if (!next) return;
    this.#jump();
    this.#past = [...this.#past, this.#current];
    this.#future = rest;
    this.#current = next;
  }
}
