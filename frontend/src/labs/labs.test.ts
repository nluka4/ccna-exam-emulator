import { describe, expect, it, vi } from 'vitest';
import { CommandQueue, PendingCommand, QueueState } from './commandQueue';
import { editLine, onScreen, pasteInto, recall, recallable } from './terminalLogic';
import { drawLinks, fitView, zoomView } from './topologyGeometry';
import { CommandResult, ConsoleEntry, LabTopology } from './types';

const entry = (sequence: number, device: string, input: string, clear = false): ConsoleEntry => ({ sequence, device, prompt: '#', input, output: '', clear });
class Offline extends Error {}

function queue(send: (command: PendingCommand & { revision: number }) => Promise<CommandResult>) {
  const seen: { states: QueueState[]; rejected: unknown[]; results: string[] } = { states: [], rejected: [], results: [] };
  let id = 0;
  const instance = new CommandQueue({ revision: 0, send, isTransient: (error) => error instanceof Offline, retryDelays: [1, 1], newId: () => `r${(id += 1)}`, onResult: (command) => seen.results.push(command.lines.join()), onChange: (_pending, state) => seen.states.push(state), onRejected: (error) => seen.rejected.push(error) });
  return { instance, seen };
}
const ok = (revision: number): CommandResult => ({ revision, entries: [], consoles: [], changed: false });

describe('command queue', () => {
  it('sends one request at a time in typing order with the latest revision', async () => {
    const calls: Array<[string, number]> = [];
    let active = 0;
    const { instance } = queue(async (command) => { active += 1; expect(active).toBe(1); calls.push([command.lines.join(), command.revision]); await new Promise((resolve) => setTimeout(resolve, 2)); active -= 1; return ok(command.revision + 1); });
    instance.push('A', ['one']); instance.push('B', ['two']); instance.push('A', ['three']);
    await instance.settled();
    expect(calls).toEqual([['one', 0], ['two', 1], ['three', 2]]);
  });

  it('repeats a lost request with the same ID and keeps input after giving up', async () => {
    const ids: string[] = [];
    let online = false;
    const { instance, seen } = queue(async (command) => { ids.push(command.requestId); if (!online) throw new Offline(); return ok(command.revision + 1); });
    instance.push('A', ['one']);
    await expect(instance.settled()).rejects.toBeInstanceOf(Offline);
    expect(new Set(ids).size).toBe(1);
    expect(seen.states).toContain('retrying');
    expect(seen.states[seen.states.length - 1]).toBe('failed');
    online = true;
    await instance.settled();
    expect(seen.results).toEqual(['one']);
    expect(new Set(ids).size).toBe(1);
  });

  it('drops later input when the server refuses a command', async () => {
    const send = vi.fn(async () => { throw new Error('stale'); });
    const { instance, seen } = queue(send);
    instance.push('A', ['one']); instance.push('A', ['two']);
    await expect(instance.settled()).rejects.toThrow('stale');
    expect(send).toHaveBeenCalledTimes(1);
    expect(seen.rejected).toHaveLength(1);
    instance.reset(7);
    expect(instance.revision).toBe(7);
    await instance.settled();
  });

  it('splits long pastes without reordering', async () => {
    const sizes: number[] = [];
    const { instance } = queue(async (command) => { sizes.push(command.lines.length); return ok(command.revision + 1); });
    instance.push('A', Array.from({ length: 130 }, (_, index) => `${index}`));
    await instance.settled();
    expect(sizes).toEqual([60, 60, 10]);
  });
});

describe('terminal editing', () => {
  it('sends complete pasted lines and keeps the last partial one', () => {
    expect(pasteInto({ text: 'sh', caret: 2 }, 2, 'ow vlan\r\nconf t\nint fa')).toEqual({ lines: ['show vlan', 'conf t'], draft: { text: 'int fa', caret: 6 } });
    expect(pasteInto({ text: 'ab', caret: 1 }, 1, 'X')).toEqual({ lines: [], draft: { text: 'aXb', caret: 2 } });
  });
  it('supports the usual control keys', () => {
    expect(editLine('a', { text: 'show', caret: 2 })).toEqual({ text: 'show', caret: 0 });
    expect(editLine('u', { text: 'show', caret: 4 })).toEqual({ text: '', caret: 0 });
    expect(editLine('w', { text: 'show ip route', caret: 13 })).toEqual({ text: 'show ip ', caret: 8 });
    expect(editLine('q', { text: 'x', caret: 0 })).toBeNull();
  });
  it('keeps history and scrollback per device', () => {
    const entries = [entry(1, 'A', 'en'), entry(2, 'B', 'ipconfig'), entry(3, 'A', 'conf t'), entry(4, 'A', 'conf t'), entry(5, 'A', '')];
    const lines = recallable(entries, 'A');
    expect(lines).toEqual(['en', 'conf t']);
    expect(recall(lines, -1, 'up')).toEqual({ index: 0, text: 'conf t' });
    expect(recall(lines, 1, 'up')).toEqual({ index: 1, text: 'en' });
    expect(recall(lines, 0, 'down')).toEqual({ index: -1, text: null });
    expect(onScreen([entry(1, 'A', 'x'), entry(2, 'A', 'cls', true), entry(3, 'A', 'y')], 'A').map((item) => item.input)).toEqual(['y']);
  });
});

describe('topology drawing', () => {
  const node = (id: string, x: number, y: number) => ({ id, x, y, label: id, note: null, icon: 'switch' as const, access: 'full' as const });
  const topology: LabTopology = { width: 800, height: 480, areas: [], decorations: [], nodes: [node('A', 100, 100), node('B', 400, 100)], links: [{ a: 'A', b: 'B', aPort: 'FastEthernet0/1', bPort: 'FastEthernet0/1' }, { a: 'B', b: 'A', aPort: 'FastEthernet0/2', bPort: 'FastEthernet0/2' }] };
  it('separates parallel links whichever end comes first', () => {
    const drawn = drawLinks(topology);
    expect(new Set(drawn.map((link) => link.path.replace(/^M\S+ (\S+)L.*/, '$1'))).size).toBe(2);
    expect(drawn[0]!.aLabel!.text).toBe('Fa0/1');
  });
  it('fits everything and keeps the zoom centre still', () => {
    const fitted = fitView(topology);
    expect(fitted.x).toBeLessThan(100);
    expect(fitted.x + fitted.width).toBeGreaterThan(400);
    const zoomed = zoomView(fitted, fitted, 0.5, { x: fitted.x, y: fitted.y });
    expect(zoomed).toMatchObject({ x: fitted.x, y: fitted.y, width: fitted.width / 2 });
    expect(zoomView(fitted, fitted, 100).width).toBe(fitted.width * 4);
  });
});
