import { ConsoleEntry } from './types';

export interface Draft { text: string; caret: number }

/** Adds pasted text to the line being typed. Every completed line is sent; the rest stays editable. */
export function pasteInto(draft: Draft, selectionEnd: number, pasted: string): { lines: string[]; draft: Draft } {
  const before = draft.text.slice(0, draft.caret);
  const after = draft.text.slice(selectionEnd);
  const parts = pasted.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split('\n');
  if (parts.length === 1) return { lines: [], draft: { text: before + parts[0] + after, caret: before.length + parts[0]!.length } };
  const lines = [before + parts[0], ...parts.slice(1, -1)];
  const rest = parts[parts.length - 1]!;
  return { lines, draft: { text: rest + after, caret: rest.length } };
}

/** Line-editing keys of an IOS console. Returns null when the key is not one of them. */
export function editLine(key: string, { text, caret }: Draft): Draft | null {
  switch (key.toLowerCase()) {
    case 'a': return { text, caret: 0 };
    case 'e': return { text, caret: text.length };
    case 'b': return { text, caret: Math.max(0, caret - 1) };
    case 'f': return { text, caret: Math.min(text.length, caret + 1) };
    case 'u': return { text: text.slice(caret), caret: 0 };
    case 'k': return { text: text.slice(0, caret), caret };
    case 'w': {
      const start = text.slice(0, caret).replace(/\S+\s*$/, '').length;
      return { text: text.slice(0, start) + text.slice(caret), caret: start };
    }
    default: return null;
  }
}

/** Lines a device remembers for the arrow keys: no blanks, no immediate repeats. */
export function recallable(entries: ConsoleEntry[], device: string): string[] {
  const lines: string[] = [];
  for (const entry of entries) {
    if (entry.device !== device || !entry.input.trim() || entry.input.startsWith('^') || entry.input === lines[lines.length - 1]) continue;
    lines.push(entry.input);
  }
  return lines.slice(-100);
}

/** `index` counts back from the newest line; -1 is the unsent draft. */
export function recall(lines: string[], index: number, direction: 'up' | 'down'): { index: number; text: string | null } {
  const next = Math.max(-1, Math.min(lines.length - 1, index + (direction === 'up' ? 1 : -1)));
  return { index: next, text: next === -1 ? null : lines[lines.length - 1 - next]! };
}

/** Entries still on screen: everything after the last "clear screen". */
export function onScreen<T extends ConsoleEntry>(entries: T[], device: string): T[] {
  const mine = entries.filter((entry) => entry.device === device);
  const cleared = mine.map((entry) => entry.clear).lastIndexOf(true);
  return cleared === -1 ? mine : mine.slice(cleared + 1);
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}m ${seconds % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
