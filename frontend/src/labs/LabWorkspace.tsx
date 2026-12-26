import { KeyboardEvent, PointerEvent, ReactNode, useCallback, useRef, useState } from 'react';
import { TopologyCanvas } from './TopologyCanvas';
import { Terminal } from './Terminal';
import { LabContent, LabSession } from './types';
import { LabConsoleState } from './useLabConsole';

type LeftTab = 'guidelines' | 'topology' | 'tasks';
const LEFT_TABS: Array<[LeftTab, string]> = [['guidelines', 'Guidelines'], ['topology', 'Topology'], ['tasks', 'Tasks']];
const clamp = (value: number) => Math.min(72, Math.max(24, value));

/** Moves focus and selection between tabs with the arrow keys. */
function onTabKeys(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')];
  const index = tabs.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next]!.focus();
}

/** Full-window lab: instructions and topology on the left, device consoles always visible on the right. */
export function LabWorkspace({ session, lab, header, mock = false }: { session: LabSession; lab: LabConsoleState; header: ReactNode; mock?: boolean }) {
  const content = session.lab;
  const [left, setLeft] = useState<LeftTab>('tasks');
  const [opened, setOpened] = useState(session.history.length > 0);
  const [device, setDevice] = useState<string | null>(session.history[session.history.length - 1]?.device ?? null);
  const [focusToken, setFocusToken] = useState(0);
  const [split, setSplit] = useState(44);
  const [wide, setWide] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);

  const select = useCallback((id: string) => {
    const target = lab.consoles.find((item) => item.id === id);
    if (!target) {
      const node = content.topology.nodes.find((item) => item.id === id);
      setBlocked(`You do not have console access to ${node?.label.trim() || 'the provider network'}.`);
      return;
    }
    setBlocked(null); setOpened(true); setDevice(id); setFocusToken((value) => value + 1);
  }, [lab.consoles, content.topology.nodes]);

  function drag(event: PointerEvent<HTMLDivElement>) {
    const box = body.current?.getBoundingClientRect();
    if (box && event.currentTarget.hasPointerCapture(event.pointerId)) setSplit(clamp(((event.clientX - box.left) / box.width) * 100));
  }

  const status = lab.queueState === 'retrying' ? 'Reconnecting…' : lab.queueState === 'failed' ? 'Not connected' : null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-ink-950 text-slate-200">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink-700 bg-ink-900 px-3 py-1.5">{header}</header>
      <div ref={body} className="flex min-h-0 flex-1 flex-col md:flex-row" style={{ ['--split' as string]: `${split}%` }}>
        <section aria-label="Lab instructions" className={`min-h-0 flex-col ${wide ? 'hidden' : 'flex h-1/2 md:h-auto md:w-[var(--split)]'}`}>
          <div role="tablist" aria-label="Lab information" className="flex shrink-0 gap-1 border-b border-ink-700 bg-ink-900/60 px-2 pt-1.5" onKeyDown={onTabKeys}>
            {LEFT_TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`left-${id}`} aria-selected={left === id} aria-controls="left-panel" tabIndex={left === id ? 0 : -1} onFocus={() => setLeft(id)} onClick={() => setLeft(id)} className={`rounded-t-lg px-4 py-1.5 text-sm font-semibold ${left === id ? 'bg-ink-700 text-fg' : 'text-slate-400 hover:text-fg'}`}>{label}</button>)}
          </div>
          <div role="tabpanel" id="left-panel" aria-labelledby={`left-${left}`} tabIndex={left === 'topology' ? -1 : 0} className="min-h-0 flex-1 overflow-auto p-3">
            {left === 'guidelines' && <Guidelines session={session} mock={mock} />}
            {left === 'topology' && <TopologyCanvas topology={content.topology} selected={device} onSelect={select} />}
            {left === 'tasks' && <Tasks content={content} />}
          </div>
        </section>
        {!wide && <div
          role="separator" aria-orientation="vertical" aria-label="Resize the panels" aria-valuenow={Math.round(split)} aria-valuemin={24} aria-valuemax={72} tabIndex={0}
          className="hidden w-1.5 shrink-0 cursor-col-resize touch-none bg-ink-700 hover:bg-brand-600 focus-visible:bg-brand-500 focus-visible:outline-none md:block"
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={drag}
          onKeyDown={(event) => { if (event.key === 'ArrowLeft') setSplit((value) => clamp(value - 3)); if (event.key === 'ArrowRight') setSplit((value) => clamp(value + 3)); }}
        />}
        <section aria-label="Device consoles" className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-ink-700 md:border-t-0">
          {!opened
            ? <div className="grid flex-1 place-items-center p-6 text-center"><div><p className="text-sm text-slate-400">{lab.consoles.length} device consoles are available in this lab.</p><button type="button" onClick={() => setOpened(true)} className="mt-4 rounded-lg border border-brand-400/60 bg-brand-500 px-6 py-2.5 font-semibold text-onbrand hover:bg-brand-400">Open Lab</button></div></div>
            : <>
              <div className="flex shrink-0 items-end gap-2 border-b border-ink-700 bg-ink-900/60 px-2 pt-1.5">
                <div role="tablist" aria-label="Devices" className="flex min-w-0 flex-1 flex-wrap gap-1" onKeyDown={onTabKeys}>
                  {lab.consoles.map((item, index) => <button key={item.id} type="button" role="tab" id={`console-tab-${item.id}`} aria-selected={device === item.id} aria-controls={`console-${item.id}`} tabIndex={device === item.id || (!device && index === 0) ? 0 : -1} onClick={() => select(item.id)} title={item.access === 'readonly' ? 'View only' : undefined} className={`rounded-t-lg px-3 py-1.5 text-sm font-semibold ${device === item.id ? 'always-dark bg-console text-brand-300' : 'text-slate-400 hover:text-fg'}`}>{item.label}{item.access === 'readonly' && <span className="ml-1 text-xs text-amber-300" aria-label="view only">◉</span>}</button>)}
                </div>
                <button type="button" onClick={() => setWide((value) => !value)} aria-pressed={wide} className="mb-1 shrink-0 rounded-md border border-ink-600 px-2 py-1 text-xs font-semibold text-slate-300 hover:border-ink-500">{wide ? 'Show instructions' : 'Widen console'}</button>
              </div>
              {(blocked || lab.notice || status) && <div role="status" className="flex shrink-0 items-center gap-3 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-sm text-amber-100"><span className="flex-1">{status ? `${status}${lab.queueState === 'failed' ? '. Your last command is kept and has not been confirmed.' : ''}` : lab.notice ?? blocked}</span>{lab.queueState === 'failed' ? <button type="button" className="font-semibold underline" onClick={lab.retry}>Try again</button> : !status && <button type="button" className="font-semibold underline" onClick={() => { setBlocked(null); lab.dismissNotice(); }}>Dismiss</button>}</div>}
              <div className="always-dark relative min-h-0 flex-1 bg-console">
                {!device && <div className="grid h-full place-items-center p-6 text-center text-sm text-slate-400">Select a console: choose a device tab above or a device in the topology.</div>}
                {lab.consoles.map((item) => <Terminal key={item.id} device={item} lab={lab} active={device === item.id} focusToken={focusToken} onLeave={() => document.getElementById(`console-tab-${item.id}`)?.focus()} />)}
              </div>
            </>}
        </section>
      </div>
    </div>
  );
}

function Guidelines({ session, mock }: { session: LabSession; mock: boolean }) {
  const nodes = session.lab.topology.nodes.filter((node) => node.label.trim());
  const names = (access: string) => nodes.filter((node) => node.access === access).map((node) => node.label).join(', ');
  return (
    <div className="space-y-4 text-sm leading-6 text-slate-300">
      <div><h2 className="font-semibold text-fg">How this lab works</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Read the tasks, study the topology, then configure the devices in their consoles.</li>
          <li>Open a console with its tab or by selecting the device in the topology. Consoles keep their mode and history when you switch.</li>
          <li>The final configuration counts, not the order of your commands.</li>
          <li>Your work is stored after every command. This does not save the device configuration: use the device's own save command when a task asks for it.</li>
          {mock && <li><strong className="text-amber-200">When you press Next, this lab closes permanently</strong> and your current configuration is submitted. Unfinished work can earn partial credit. The exam timer keeps running.</li>}
        </ul></div>
      <div><h2 className="font-semibold text-fg">Device access</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-slate-500">Full access</dt><dd>{names('full') || 'None'}</dd>
          {names('readonly') && <><dt className="text-slate-500">View only ◉</dt><dd>{names('readonly')}</dd></>}
          {names('none') && <><dt className="text-slate-500">No access ✕</dt><dd>{names('none')}</dd></>}
        </dl></div>
      <div><h2 className="font-semibold text-fg">Console keys</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">{[['?', 'Show the possible commands or parameters'], ['Tab', 'Complete a keyword'], ['↑ ↓', 'Recall earlier commands'], ['Ctrl+Z', 'Leave configuration mode'], ['Ctrl+A, Ctrl+E', 'Go to the start or end of the line'], ['Page Up, Page Down', 'Scroll the output'], ['Esc', 'Leave the console and go to the device tabs']].map(([key, text]) => <div key={key} className="contents"><dt className="font-mono text-slate-200">{key}</dt><dd>{text}</dd></div>)}</dl></div>
      <p className="text-xs text-slate-500">The devices are simulated. Commands that the simulator does not support are reported as such.</p>
    </div>
  );
}

function Tasks({ content }: { content: LabContent }) {
  return (
    <div className="space-y-4 text-sm leading-6 text-slate-200">
      {content.intro.map((text) => <p key={text}>{text}</p>)}
      <ol className="space-y-3">{content.tasks.map((task, index) => <li key={task.id} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-ink-700 text-xs font-semibold text-brand-300">{index + 1}</span><div>{task.text}{task.items && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-300">{task.items.map((item) => <li key={item}>{item}</li>)}</ul>}</div></li>)}</ol>
      {content.tables.map((table) => <div key={table.title} className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="mb-1 text-left font-semibold text-fg">{table.title}</caption><thead><tr className="border-b border-ink-600 text-slate-400">{table.headers.map((header) => <th key={header} scope="col" className="px-2 py-1.5 font-medium">{header}</th>)}</tr></thead><tbody>{table.rows.map((row, index) => <tr key={index} className="border-b border-ink-700/70">{row.map((cell, column) => <td key={column} className="px-2 py-1.5">{cell}</td>)}</tr>)}</tbody></table></div>)}
      {[...content.closing, ...content.rules].map((text) => <p key={text} className="text-slate-300">{text}</p>)}
    </div>
  );
}
