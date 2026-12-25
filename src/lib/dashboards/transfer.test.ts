import { describe, expect, it } from 'vitest';
import { type DashboardLayout, parseLayout } from './layout';
import { exportDashboard, exportFileName, importDashboard } from './transfer';

const layout: DashboardLayout = parseLayout(
  JSON.stringify({ widgets: [{ id: 'a', source: { kind: 'hub', hubId: 'h' }, x: 2, w: 5, h: 6 }] })
);

describe('dashboard files', () => {
  it('round-trips everything but the block ids', () => {
    const result = importDashboard(exportDashboard({ name: 'Mine', layout }), 64)!;
    expect(result.name).toBe('Mine');
    expect(result.layout.widgets[0].id).not.toBe('a');
    expect(result.layout.widgets).toMatchObject([{ x: 2, w: 5, h: 6, source: { hubId: 'h' } }]);
  });

  it('rejects anything that is not an export', () => {
    const invalid = [
      '',
      'null',
      '[]',
      '{"name":"x","layout":{}}',
      '{"type":"openshock-dashboard","name":" ","layout":{}}',
      '{"type":"openshock-dashboard","name":"x"}',
    ];
    for (const text of invalid) expect(importDashboard(text, 64)).toBeNull();
  });

  it('shortens names that are too long', () => {
    const text = exportDashboard({ name: 'x'.repeat(100), layout });
    expect(importDashboard(text, 64)?.name).toHaveLength(64);
  });

  it('builds safe file names', () => {
    expect(exportFileName('../My: Board!')).toBe('my-board.openshock.json');
    expect(exportFileName('///')).toBe('dashboard.openshock.json');
  });
});
