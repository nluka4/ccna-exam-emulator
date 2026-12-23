import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { labsApi } from '../api/labs';
import { CommandQueue, PendingCommand, QueueState } from './commandQueue';
import { ConsoleEntry, LabConsole, LabSession } from './types';

export interface LabConsoleState {
  consoles: LabConsole[];
  entries: ConsoleEntry[];
  pending: PendingCommand[];
  queueState: QueueState;
  changed: boolean;
  notice: string | null;
  dismissNotice: () => void;
  send: (device: string, lines: string[]) => void;
  /** Shows context help below the current line without adding it to the stored history. */
  help: (device: string, line: string) => Promise<void>;
  complete: (device: string, line: string) => Promise<string>;
  retry: () => void;
  /** Resolves when the server has acknowledged everything typed so far. */
  settled: () => Promise<void>;
}

const isTransient = (error: unknown) => !(error instanceof ApiRequestError) || error.status === undefined || error.status >= 500;

/** Console state of one lab session. The server's replies are the only source of output. */
export function useLabConsole(session: LabSession, onClosed: () => void): LabConsoleState {
  const [consoles, setConsoles] = useState(session.consoles);
  const [entries, setEntries] = useState(session.history);
  const [pending, setPending] = useState<PendingCommand[]>([]);
  const [queueState, setQueueState] = useState<QueueState>('idle');
  const [changed, setChanged] = useState(session.changed);
  const [notice, setNotice] = useState<string | null>(null);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  const alive = useRef(true);
  const latest = useRef(consoles);
  latest.current = consoles;

  const queue = useMemo(() => {
    const instance: CommandQueue = new CommandQueue({
      revision: session.revision,
      isTransient,
      send: (command) => labsApi.run(session.id, { requestId: command.requestId, revision: command.revision, device: command.device, lines: command.lines }),
      onResult: (_command, result) => {
        if (!alive.current) return;
        setConsoles(result.consoles);
        setChanged(result.changed);
        setEntries((current) => [...current, ...result.entries.filter((entry) => !current.some((known) => known.sequence === entry.sequence))]);
      },
      onChange: (next, state) => { if (alive.current) { setPending(next); setQueueState(state); } },
      onRejected: (error) => {
        const code = error instanceof ApiRequestError ? error.code : '';
        if (code === 'LAB_COMPLETED' || code === 'LAB_LOCKED') { closed.current(); return; }
        setNotice(error instanceof ApiRequestError ? error.message : 'The command could not be sent');
        void labsApi.get(session.id).then((fresh) => {
          if (!alive.current) return;
          if (fresh.status === 'COMPLETED') { closed.current(); return; }
          instance.reset(fresh.revision);
          setConsoles(fresh.consoles); setEntries(fresh.history); setChanged(fresh.changed);
        }).catch(() => closed.current());
      },
    });
    return instance;
  // A reset or a new session remounts the workspace, so only the identity matters here.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const send = useCallback((device: string, lines: string[]) => { setNotice(null); queue.push(device, lines); }, [queue]);
  const help = useCallback(async (device: string, line: string) => {
    try {
      await queue.settled();
      const output = await labsApi.help(session.id, device, line);
      if (!alive.current) return;
      const prompt = latest.current.find((item) => item.id === device)?.prompt ?? '';
      // Local entries follow the last stored one and disappear on reload.
      setEntries((current) => [...current, { sequence: (current[current.length - 1]?.sequence ?? 0) + 0.001, device, prompt, input: `${line}?`, output, clear: false }]);
    } catch { /* The queue already reports connection problems. */ }
  }, [queue, session.id]);
  const complete = useCallback(async (device: string, line: string) => {
    try { await queue.settled(); return await labsApi.complete(session.id, device, line); } catch { return line; }
  }, [queue, session.id]);

  return { consoles, entries, pending, queueState, changed, notice, dismissNotice: () => setNotice(null), send, help, complete, retry: () => queue.retry(), settled: () => queue.settled() };
}
