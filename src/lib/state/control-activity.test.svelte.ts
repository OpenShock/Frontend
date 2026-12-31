import type { LogEntryWithHub } from '#lib/api/index.js';
import type { ControlLog } from '#lib/signalr/models/ControlLog.js';
import { ControlType } from '#lib/signalr/models/ControlType.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlActivity } from './control-activity.svelte';

const sender = (name: string, customName: string | null = null) => ({
  connectionId: 'c',
  additionalItems: {},
  id: name,
  name,
  image: '',
  customName,
});
const command = (over: Partial<ControlLog> = {}): ControlLog => ({
  shocker: { id: 's1', name: 'Left' },
  type: ControlType.Shock,
  intensity: 40,
  duration: 1000,
  executedAt: '2026-01-01T12:00:00Z',
  ...over,
});
const logged = (type: LogEntryWithHub['type'], by: string, createdOn: string): LogEntryWithHub => ({
  id: by,
  hubId: 'h',
  hubName: 'Hub',
  shockerId: 's1',
  shockerName: 'Left',
  createdOn: Temporal.Instant.from(createdOn),
  type,
  controlledBy: { id: by, name: by, image: '', customName: null },
  intensity: 10,
  duration: 500,
  liveControl: false,
});

let activity: ControlActivity;
beforeEach(() => {
  vi.useFakeTimers();
  activity = new ControlActivity();
});
afterEach(() => {
  activity.destroy();
  vi.useRealTimers();
});

describe('ControlActivity', () => {
  it('lists a command until its duration is over', () => {
    activity.handle(sender('Alex', 'Guest'), command());
    expect(activity.active).toMatchObject([{ by: { name: 'Guest' }, intensity: 40 }]);
    vi.advanceTimersByTime(1000);
    expect(activity.active).toEqual([]);
    expect(activity.lastShock?.by.name).toBe('Guest');
  });

  it('restarts the timer when a shocker gets a new command', () => {
    activity.handle(sender('Alex'), command());
    vi.advanceTimersByTime(800);
    activity.handle(sender('Sam'), command({ type: ControlType.Vibrate }));
    vi.advanceTimersByTime(800);
    expect(activity.active).toMatchObject([{ by: { name: 'Sam' } }]);
    expect(activity.lastShock?.by.name).toBe('Alex');
  });

  it('ends only the stopped shocker', () => {
    activity.handle(sender('Alex'), command());
    activity.handle(sender('Alex'), command({ shocker: { id: 's2', name: 'Right' } }));
    activity.handle(sender('Alex'), command({ type: ControlType.Stop }));
    expect(activity.active.map((a) => a.shockerId)).toEqual(['s2']);
  });

  it('counts a finished live burst as the last shock, not as running', () => {
    activity.handle(sender('Alex'), command({ liveControl: true }));
    expect(activity.active).toEqual([]);
    expect(activity.lastShock?.by.name).toBe('Alex');
  });

  describe('live control', () => {
    const live = (startedAt: string, intensity = 20) => [
      { shocker: { id: 's1', name: 'Left' }, type: ControlType.Shock, intensity, startedAt },
    ];
    const FIRST = '2026-01-01T12:00:00Z';
    const SECOND = '2026-01-01T12:00:05Z';

    it('runs while updates keep coming, then times out', () => {
      activity.handleLive(sender('Alex'), live(FIRST, 20));
      vi.advanceTimersByTime(2000);
      activity.handleLive(sender('Alex'), live(FIRST, 35));
      vi.advanceTimersByTime(2000);
      expect(activity.active).toMatchObject([{ intensity: 35, duration: null }]);
      vi.advanceTimersByTime(1000);
      expect(activity.active).toEqual([]);
    });

    it('ends with its log, and ignores a late update for the same burst', () => {
      activity.handleLive(sender('Alex'), live(FIRST));
      activity.handle(sender('Alex'), command({ liveControl: true, executedAt: FIRST }));
      activity.handleLive(sender('Alex'), live(FIRST));
      expect(activity.active).toEqual([]);
      expect(activity.lastShock?.by.name).toBe('Alex');
    });

    it('keeps a newer burst when the log of the previous one arrives late', () => {
      activity.handleLive(sender('Sam'), live(SECOND));
      activity.handle(sender('Alex'), command({ liveControl: true, executedAt: FIRST }));
      expect(activity.active).toMatchObject([{ by: { name: 'Sam' } }]);
    });

    it('stays ended when the log of an older burst arrives late', () => {
      activity.handle(sender('Sam'), command({ liveControl: true, executedAt: SECOND }));
      activity.handle(sender('Alex'), command({ liveControl: true, executedAt: FIRST }));
      activity.handleLive(sender('Sam'), live(SECOND));
      expect(activity.active).toEqual([]);
    });

    it('ignores a late update of an older burst', () => {
      activity.handleLive(sender('Sam'), live(SECOND));
      activity.handleLive(sender('Alex'), live(FIRST));
      expect(activity.active).toMatchObject([{ by: { name: 'Sam' } }]);
    });

    it('ends an older command it replaced, even if it was too short to be announced', () => {
      activity.handle(sender('Sam'), command({ duration: 5000, executedAt: FIRST }));
      activity.handle(sender('Alex'), command({ liveControl: true, executedAt: SECOND }));
      expect(activity.active).toEqual([]);
    });

    it('survives a stop command', () => {
      activity.handleLive(sender('Alex'), live(FIRST));
      activity.handle(sender('Sam'), command({ type: ControlType.Stop }));
      expect(activity.active).toHaveLength(1);
    });
  });

  it('seeds the newest shock and skips other types', () => {
    activity.seed([
      logged('Vibrate', 'Sam', '2026-01-01T12:02:00Z'),
      logged('Shock', 'Alex', '2026-01-01T12:01:00Z'),
      logged('Shock', 'Kim', '2026-01-01T12:00:00Z'),
    ]);
    expect(activity.lastShock?.by.name).toBe('Alex');
  });

  describe('commands from the history', () => {
    beforeEach(() => vi.setSystemTime('2026-01-01T12:00:00.300Z'));

    it('picks up a running command for its remaining time', () => {
      activity.seed([logged('Vibrate', 'Sam', '2026-01-01T12:00:00Z')]);
      expect(activity.active).toMatchObject([{ by: { name: 'Sam' } }]);
      vi.advanceTimersByTime(200);
      expect(activity.active).toEqual([]);
    });

    it('skips commands that are over, stopped or were live control', () => {
      activity.seed([logged('Vibrate', 'Sam', '2026-01-01T11:59:59Z')]);
      activity.seed([
        logged('Stop', 'Sam', '2026-01-01T12:00:00.200Z'),
        logged('Vibrate', 'Sam', '2026-01-01T12:00:00Z'),
      ]);
      activity.seed([{ ...logged('Shock', 'Sam', '2026-01-01T12:00:00.250Z'), liveControl: true }]);
      expect(activity.active).toEqual([]);
    });

    it("doesn't bring back a command that live control replaced", () => {
      activity.seed([
        { ...logged('Shock', 'Alex', '2026-01-01T12:00:00.100Z'), liveControl: true },
        logged('Vibrate', 'Sam', '2026-01-01T12:00:00Z'),
      ]);
      expect(activity.active).toEqual([]);
    });

    it('keeps live control that started while the history loaded', () => {
      const shocker = { id: 's1', name: 'Left' };
      const startedAt = '2026-01-01T12:00:00.200Z';
      activity.handleLive(sender('Alex'), [
        { shocker, type: ControlType.Shock, intensity: 20, startedAt },
      ]);
      activity.seed([logged('Vibrate', 'Sam', '2026-01-01T12:00:00Z')]);
      expect(activity.active).toMatchObject([{ by: { name: 'Alex' }, duration: null }]);
    });

    it("doesn't bring back a command when live control ended while the history loaded", () => {
      activity.handle(
        sender('Alex'),
        command({ liveControl: true, executedAt: '2026-01-01T12:00:00.200Z' })
      );
      activity.seed([logged('Vibrate', 'Sam', '2026-01-01T12:00:00Z')]);
      expect(activity.active).toEqual([]);
    });

    it('still picks up a command newer than the last live control', () => {
      activity.handle(
        sender('Alex'),
        command({ liveControl: true, executedAt: '2026-01-01T12:00:00Z' })
      );
      activity.seed([logged('Vibrate', 'Sam', '2026-01-01T12:00:00.100Z')]);
      expect(activity.active).toMatchObject([{ by: { name: 'Sam' } }]);
    });

    it("doesn't bring back a command that was stopped while the history loaded", () => {
      activity.handle(
        sender('Alex'),
        command({ type: ControlType.Stop, executedAt: '2026-01-01T12:00:00.200Z' })
      );
      activity.seed([logged('Vibrate', 'Sam', '2026-01-01T12:00:00Z')]);
      expect(activity.active).toEqual([]);
    });
  });

  it('keeps a live shock that is newer than the history', () => {
    activity.handle(sender('Alex'), command());
    activity.seed([logged('Shock', 'Kim', '2026-01-01T11:00:00Z')]);
    expect(activity.lastShock?.by.name).toBe('Alex');
  });
});
