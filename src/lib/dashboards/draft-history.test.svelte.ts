import { describe, expect, it } from 'vitest';
import { DraftHistory } from './draft-history.svelte';
import { appendWidget, emptyLayout, parseLayout } from './layout';

const block = parseLayout(JSON.stringify({ widgets: [{ source: { kind: 'own' } }] })).widgets[0];
const step = (h: DraftHistory, id: string) => h.set(appendWidget(h.current, { ...block, id }));
const count = (h: DraftHistory) => h.current.widgets.length;

describe('DraftHistory', () => {
  it('undoes and redoes changes', () => {
    const history = new DraftHistory(emptyLayout());
    expect(history.canUndo).toBe(false);
    step(history, 'a');
    step(history, 'b');
    history.undo();
    expect([count(history), history.canUndo, history.canRedo]).toEqual([1, true, true]);
    history.undo();
    history.undo();
    expect(count(history)).toBe(0);
    history.redo();
    history.redo();
    expect([count(history), history.canRedo]).toEqual([2, false]);
  });

  it('merges consecutive changes with the same key into one step', () => {
    const history = new DraftHistory(appendWidget(emptyLayout(), { ...block, id: 'a' }));
    const title = (text: string, key?: string) =>
      history.set({ ...history.current, widgets: [{ ...block, id: 'a', title: text }] }, key);
    const shown = () => history.current.widgets[0].title;
    title('N', 'a:title');
    title('New', 'a:title');
    title('Other', 'a:other');
    history.undo();
    expect(shown()).toBe('New');
    // An undo ends the merging, so the restored state can be returned to.
    title('Newer', 'a:title');
    history.undo();
    expect(shown()).toBe('New');
    history.undo();
    expect([shown(), history.canUndo, history.jumps]).toEqual([null, false, 3]);
  });

  it('drops the redo steps on a new change, and ignores changes without effect', () => {
    const history = new DraftHistory(emptyLayout());
    step(history, 'a');
    history.set({ ...history.current });
    history.undo();
    expect(history.canUndo).toBe(false);
    step(history, 'b');
    expect(history.canRedo).toBe(false);
  });
});
