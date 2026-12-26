import { ClipboardEvent, KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { editLine, onScreen, pasteInto, recall, recallable } from './terminalLogic';
import { LabConsole } from './types';
import { LabConsoleState } from './useLabConsole';

/** One device console. It stays mounted while hidden, so drafts, history and scroll position survive tab changes. */
export function Terminal({ device, lab, active, focusToken, onLeave }: { device: LabConsole; lab: LabConsoleState; active: boolean; focusToken: number; onLeave: () => void }) {
  const [text, setText] = useState('');
  const [position, setPosition] = useState(-1);
  const [working, setWorking] = useState(false);
  const stash = useRef('');
  const caret = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const entries = onScreen(lab.entries, device.id);
  const waiting = lab.pending.filter((command) => command.device === device.id).flatMap((command) => command.lines);

  useEffect(() => { if (active) input.current?.focus(); }, [active, focusToken]);
  useLayoutEffect(() => {
    if (caret.current !== null) { input.current?.setSelectionRange(caret.current, caret.current); caret.current = null; }
  }, [text]);
  useLayoutEffect(() => { const box = screen.current; if (box && pinned.current) box.scrollTop = box.scrollHeight; }, [entries.length, waiting.length, text, active]);

  function put(next: string, at = next.length) { caret.current = at; setText(next); }
  function send(lines: string[]) { pinned.current = true; setPosition(-1); lab.send(device.id, lines); }

  async function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const at = field.selectionStart ?? text.length;
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === 'z') { event.preventDefault(); setText(''); send(['\u001a']); return; }
      if (key === 'c' && field.selectionStart === field.selectionEnd && !window.getSelection()?.toString()) { event.preventDefault(); setText(''); setPosition(-1); return; }
      const edited = editLine(key, { text, caret: at });
      if (edited) { event.preventDefault(); put(edited.text, edited.caret); }
      return;
    }
    if (event.key === 'Enter') { event.preventDefault(); send([text]); setText(''); return; }
    if (event.key === 'Escape') { event.preventDefault(); onLeave(); return; }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (device.secret) return;
      if (position === -1) stash.current = text;
      const next = recall(recallable(lab.entries, device.id), position, event.key === 'ArrowUp' ? 'up' : 'down');
      setPosition(next.index); put(next.text ?? stash.current);
      return;
    }
    if (event.key === 'PageUp' || event.key === 'PageDown') { event.preventDefault(); const box = screen.current; if (box) box.scrollTop += (event.key === 'PageUp' ? -1 : 1) * box.clientHeight * 0.85; return; }
    if (event.key === 'Tab' && !event.shiftKey && !device.secret && text.trim()) {
      event.preventDefault();
      if (working) return;
      setWorking(true);
      const line = text.slice(0, at);
      const completed = await lab.complete(device.id, line);
      setWorking(false);
      if (completed !== line) put(completed + text.slice(at), completed.length);
      return;
    }
    if (event.key === '?' && !device.secret) {
      event.preventDefault();
      if (working) return;
      setWorking(true); pinned.current = true;
      await lab.help(device.id, text.slice(0, at));
      setWorking(false);
    }
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text');
    if (!/[\r\n]/.test(pasted)) return;
    event.preventDefault();
    const field = event.currentTarget;
    const result = pasteInto({ text, caret: field.selectionStart ?? text.length }, field.selectionEnd ?? text.length, pasted);
    if (result.lines.length > 0) send(result.lines);
    put(result.draft.text, result.draft.caret);
  }

  return (
    <div
      ref={screen} role="tabpanel" id={`console-${device.id}`} aria-labelledby={`console-tab-${device.id}`}
      className={`always-dark absolute inset-0 overflow-auto bg-console px-3 py-2 font-mono text-[13px] leading-[1.45] text-slate-200 ${active ? '' : 'invisible'}`}
      onScroll={(event) => { const box = event.currentTarget; pinned.current = box.scrollHeight - box.scrollTop - box.clientHeight < 24; }}
      onMouseUp={() => { if (!window.getSelection()?.toString()) input.current?.focus({ preventScroll: true }); }}
    >
      {entries.length === 0 && <p className="mb-2 text-slate-500">{device.label} console is ready.{device.access === 'readonly' ? ' You can view this device but not change it.' : ''} Type ? for help.</p>}
      <div role="log" aria-live="polite" aria-relevant="additions">
        {entries.map((entry) => <div key={`${entry.sequence}`}><div className="whitespace-pre-wrap break-all"><span className="text-brand-300">{entry.prompt}</span>{entry.input}</div>{entry.output && <pre className="whitespace-pre font-mono">{entry.output}</pre>}</div>)}
      </div>
      {waiting.map((line, index) => <div key={index} className="whitespace-pre-wrap break-all text-slate-500">{device.secret ? '' : line === '\u001a' ? '^Z' : line || '\u00a0'}</div>)}
      <div className="flex items-baseline">
        <label htmlFor={`input-${device.id}`} className="shrink-0 whitespace-pre text-brand-300">{waiting.length > 0 ? '' : device.prompt}<span className="sr-only"> {device.label} command line</span></label>
        <input
          id={`input-${device.id}`} ref={input} value={text} type={device.secret ? 'password' : 'text'} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={500}
          className={`min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-[13px] text-slate-100 caret-brand-400 outline-none focus-visible:outline-none ${device.secret ? 'text-transparent' : ''}`}
          onChange={(event) => { setText(event.target.value); setPosition(-1); }} onKeyDown={(event) => void onKeyDown(event)} onPaste={onPaste}
        />
      </div>
    </div>
  );
}
