import { CommandResult } from './types';

export interface PendingCommand { requestId: string; device: string; lines: string[] }
export type QueueState = 'idle' | 'sending' | 'retrying' | 'failed';

interface Options {
  revision: number;
  send: (command: PendingCommand & { revision: number }) => Promise<CommandResult>;
  /** True when the request may not have reached the server and is safe to repeat. */
  isTransient: (error: unknown) => boolean;
  onResult: (command: PendingCommand, result: CommandResult) => void;
  onChange: (pending: PendingCommand[], state: QueueState) => void;
  /** The server refused the command: stale tab, closed lab, or invalid input. */
  onRejected: (error: unknown) => void;
  retryDelays?: number[];
  newId?: () => string;
}

const LINES_PER_REQUEST = 60;

/**
 * Sends console input strictly in order, one request at a time. A repeated request keeps its
 * ID, so the server applies it once even when only the reply was lost.
 */
export class CommandQueue {
  private pending: PendingCommand[] = [];
  private waiters: Array<{ resolve: () => void; reject: (error: unknown) => void }> = [];
  private running = false;
  private state: QueueState = 'idle';
  private generation = 0;
  revision: number;

  constructor(private readonly options: Options) {
    this.revision = options.revision;
  }

  push(device: string, lines: string[]): void {
    const id = this.options.newId ?? (() => crypto.randomUUID());
    for (let index = 0; index < lines.length; index += LINES_PER_REQUEST) this.pending.push({ requestId: id(), device, lines: lines.slice(index, index + LINES_PER_REQUEST) });
    this.notify();
    void this.drain();
  }

  /** Continues after a connection failure. */
  retry(): void { void this.drain(); }

  /** Drops unsent input and adopts a freshly loaded revision. */
  reset(revision: number): void {
    this.generation += 1;
    this.pending = [];
    this.revision = revision;
    this.running = false;
    this.setState('idle');
    this.settle();
  }

  /** Resolves once every command typed so far has been acknowledged. */
  settled(): Promise<void> {
    if (this.pending.length === 0) return Promise.resolve();
    if (this.state === 'failed') void this.drain();
    return new Promise((resolve, reject) => { this.waiters.push({ resolve, reject }); });
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const generation = this.generation;
    while (this.pending.length > 0) {
      const command = this.pending[0]!;
      try {
        this.setState('sending');
        const result = await this.sendWithRetry(command, generation);
        if (generation !== this.generation) return;
        this.revision = result.revision;
        this.pending = this.pending.slice(1);
        this.options.onResult(command, result);
        this.notify();
      } catch (error) {
        if (generation !== this.generation) return;
        this.running = false;
        if (this.options.isTransient(error)) this.setState('failed');
        else { this.pending = []; this.setState('idle'); this.options.onRejected(error); }
        this.settle(error);
        return;
      }
    }
    this.running = false;
    this.setState('idle');
    this.settle();
  }

  private async sendWithRetry(command: PendingCommand, generation: number): Promise<CommandResult> {
    const delays = this.options.retryDelays ?? [400, 1200, 3000];
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.options.send({ ...command, revision: this.revision });
      } catch (error) {
        if (generation !== this.generation || attempt >= delays.length || !this.options.isTransient(error)) throw error;
        this.setState('retrying');
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }

  private setState(state: QueueState): void {
    this.state = state;
    this.notify();
  }
  private notify(): void { this.options.onChange([...this.pending], this.state); }
  private settle(error?: unknown): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const waiter of waiters) if (error === undefined) waiter.resolve(); else waiter.reject(error);
  }
}
