import { choices, CliError, Command, Ctx, Grammar, match } from './cli/grammar';
import { configGrammar, emptyConfig, generateRsa, newInterface } from './cli/config';
import { authenticate, clearOspf, execGrammar, promptsFor, save } from './cli/exec';
import { HOST_COMMANDS, runHost } from './cli/host';
import { showGrammar } from './cli/show';
import { canonicalInterface } from './interfaces';
import { computeNet, Net, settleOspf } from './l3';
import { Config, DeviceAccess, DeviceKind, DeviceState, HostCfg, isIos, LabState, Mode } from './types';

/** Scenario input: devices with plain IOS text, plus cabling. Loaded through the same parser students use. */
export interface DeviceSpec {
  id: string;
  kind: DeviceKind;
  access: DeviceAccess;
  /** Physical ports, ranges allowed ("FastEthernet0/1-12"). */
  ports?: string[];
  config?: string[];
  /** true (default): startup equals the initial running configuration. */
  startupSaved?: boolean;
  mac?: string;
  islCapable?: boolean;
  rsaDefault?: number;
  host?: HostCfg;
}
export interface NetworkSpec { devices: DeviceSpec[]; links: Array<[string, string]> }
/** `hint` explains a command typed in the wrong mode. It is not IOS output, so callers decide whether to show it. */
export interface ExecResult { output: string; prompt: string; accepted: boolean; clear?: boolean; hint?: string }

const EXEC_MODES = new Set<Mode>(['user', 'exec']);
const PROMPTS: Partial<Record<Mode, string>> = { user: '>', exec: '#', config: '(config)#', vlan: '(config-vlan)#', line: '(config-line)#', router: '(config-router)#', dhcp: '(dhcp-config)#' };
const merged = new Grammar();
merged.commands.push(...execGrammar.commands, ...showGrammar.commands);

export function promptOf(device: DeviceState): string {
  if (!isIos(device)) return `${device.config.hostname}>`;
  const { session, config } = device;
  if (session.pending) {
    switch (session.pending.kind) {
      case 'enable': case 'console-password': case 'remote-login': return session.pending.kind === 'remote-login' && !session.pending.data[1] ? 'Username: ' : 'Password: ';
      case 'console-user': return 'Username: ';
      case 'rsa-modulus': return `How many bits in the modulus [${device.platform.rsaDefault}]: `;
      case 'rsa-replace': return '% Do you really want to replace them? [yes/no]: ';
      case 'rsa-zeroize': return 'Do you really want to remove these keys? [yes/no]: ';
      case 'copy-run-start': return 'Destination filename [startup-config]? ';
      case 'configure': return 'Configuring from terminal, memory, or network [terminal]? ';
      case 'clear-ospf': return 'Reset ALL OSPF processes? [no]: ';
      default: return ': ';
    }
  }
  if (session.mode === 'loggedout') return '';
  const suffix = session.mode === 'if' ? (session.range ? '(config-if-range)#' : '(config-if)#') : session.mode === 'acl' ? `(config-${config.acls[session.context[0]!]?.kind === 'extended' ? 'ext' : 'std'}-nacl)#` : PROMPTS[session.mode]!;
  return `${config.hostname}${suffix}`;
}

export const isSecretPrompt = (device: DeviceState) => ['enable', 'console-password'].includes(device.session.pending?.kind ?? '') || (device.session.pending?.kind === 'remote-login' && Boolean(device.session.pending.data[1]));

function commandsFor(device: DeviceState, mode: Mode): Command[] {
  return EXEC_MODES.has(mode) ? merged.for(mode, device.kind) : configGrammar.for(mode, device.kind);
}
const NAVIGATION = ['do', 'end', 'exit', 'no'];

function context(state: LabState, device: DeviceState, loading: boolean): Ctx {
  let net: Net | null = null;
  return { state, device, args: {}, no: false, out: [], loading, net: () => (net ??= computeNet(state)) };
}

/** `offset` is where `line` starts inside the typed text, for example after "do ". */
const caret = (device: DeviceState, line: string, tokens: string[], index: number, offset = 0) => {
  let position = 0;
  for (let token = 0; token <= index && token < tokens.length; token += 1) { position = line.indexOf(tokens[token]!, position); if (token < index) position += tokens[token]!.length; }
  return `${' '.repeat(promptOf(device).length + offset + Math.max(0, position))}^\n% Invalid input detected at '^' marker.`;
};

function filterOutput(lines: string[], pipe: string): string[] {
  const parsed = /^(\S+)\s+(.+)$/.exec(pipe.trim());
  const verb = parsed && ['include', 'exclude', 'begin', 'section'].filter((word) => word.startsWith(parsed[1]!.toLowerCase()));
  if (!parsed || verb?.length !== 1) throw new CliError("% Invalid input detected at '^' marker.");
  let pattern: RegExp;
  try { pattern = new RegExp(parsed[2]!.slice(0, 80).replace(/[()[\]{}*+?\\]/g, '\\$&')); } catch { throw new CliError('% Invalid regular expression'); }
  const all = lines.flatMap((line) => line.split('\n'));
  if (verb[0] === 'include') return all.filter((line) => pattern.test(line));
  if (verb[0] === 'exclude') return all.filter((line) => !pattern.test(line));
  if (verb[0] === 'begin') { const start = all.findIndex((line) => pattern.test(line)); return start < 0 ? [] : all.slice(start); }
  const kept: string[] = [];
  let inside = false;
  for (const line of all) { if (!line.startsWith(' ')) inside = pattern.test(line); if (inside) kept.push(line); }
  return kept;
}

/** Runs one parsed command line in the given mode; returns null when the mode does not know it. */
function attempt(ctx: Ctx, mode: Mode, line: string, column = 0): { done: true } | { error: string; index: number } {
  const [body = '', ...pipes] = line.split(/\s\|\s/);
  const tokens = body.trim().split(/\s+/);
  const commands = commandsFor(ctx.device, mode);
  const negated = !EXEC_MODES.has(mode) && tokens[0]!.toLowerCase() === 'no';
  let result = match(commands, tokens);
  let offset = 0;
  if (negated && result.kind !== 'ok') {
    const positive = match(commands.filter((command) => command.no), tokens.slice(1));
    // Report whichever reading got further, so the caret points at the real mistake.
    if (positive.kind !== 'invalid' || (result.kind === 'invalid' && positive.index + 1 >= result.index)) { result = positive; offset = 1; ctx.no = true; }
  }
  if (result.kind === 'ambiguous') return { error: `% Ambiguous command:  "${line.trim()}"`, index: 99 };
  if (result.kind === 'incomplete') return { error: '% Incomplete command.', index: 98 };
  if (result.kind !== 'ok') return { error: caret(ctx.device, line, tokens, result.index + offset, column), index: result.index + offset };
  if (pipes.length > 0 && !/^sh/i.test(tokens[0]!)) return { error: "% Invalid input detected at '^' marker.", index: 0 };
  ctx.args = result.args;
  result.command.run(ctx);
  if (pipes.length > 0) ctx.out = filterOutput(ctx.out, pipes.join(' | '));
  return { done: true };
}

function runConfig(ctx: Ctx, line: string): void {
  const mode = ctx.device.session.mode;
  const word = line.trim().toLowerCase();
  const first = word.split(/\s+/)[0]!;
  if (word === 'end' || word === '\u001a' || word === '^z') { ctx.device.session = { mode: 'exec', context: [] }; if (!ctx.loading) ctx.out.push('%SYS-5-CONFIG_I: Configured from console by console'); return; }
  if (word === 'exit' || (word.length > 1 && 'exit'.startsWith(word))) {
    ctx.device.session = mode === 'config' ? { mode: 'exec', context: [] } : { mode: 'config', context: [] };
    if (mode === 'config' && !ctx.loading) ctx.out.push('%SYS-5-CONFIG_I: Configured from console by console');
    return;
  }
  if (first === 'do') {
    const rest = line.trim().slice(2).trim();
    if (!rest) throw new CliError('% Incomplete command.');
    if (/^conf/i.test(rest)) throw new CliError("% Invalid input detected at '^' marker.");
    const outcome = attempt(ctx, 'exec', rest, line.length - line.trimStart().length + line.trim().length - rest.length);
    if ('error' in outcome) throw new CliError(outcome.error);
    return;
  }
  const outcome = attempt(ctx, mode, line);
  if (!('error' in outcome)) return;
  // IOS accepts global commands from any sub-mode and leaves the sub-mode when it does.
  if (mode !== 'config') {
    const previous = ctx.device.session;
    ctx.device.session = { mode: 'config', context: [] };
    ctx.no = false;
    let global: ReturnType<typeof attempt>;
    try { global = attempt(ctx, 'config', line); } catch (error) { ctx.device.session = previous; throw error; }
    if (!('error' in global)) return;
    ctx.device.session = previous;
    if (global.index > outcome.index) throw new CliError(global.error.startsWith(' ') ? caret(ctx.device, line, line.trim().split(/\s+/), global.index) : global.error);
  }
  throw new CliError(outcome.error);
}

function startConsole(ctx: Ctx): void {
  const prompt = promptsFor(ctx.device, 'con 0');
  ctx.device.session = { mode: 'user', context: [] };
  if (prompt === 'none') return;
  ctx.out.push('', 'User Access Verification', '');
  ctx.device.session.pending = prompt === 'username' ? { kind: 'console-user', data: [] } : { kind: 'console-password', data: [''] };
}

function answer(ctx: Ctx, line: string): void {
  const { device } = ctx;
  const pending = device.session.pending!;
  delete device.session.pending;
  const text = line.trim();
  const yes = /^y(es)?$/i.test(text);
  switch (pending.kind) {
    case 'enable': {
      if (text === (device.config.enableSecret ?? device.config.enablePassword)) { device.session = { mode: 'exec', context: [] }; return; }
      const tries = Number(pending.data[0]) + 1;
      if (tries < 3) device.session.pending = { kind: 'enable', data: [String(tries)] };
      else ctx.out.push('% Bad secrets');
      return;
    }
    case 'console-user': device.session.pending = { kind: 'console-password', data: [text] }; return;
    case 'console-password':
      if (authenticate(device, 'con 0', pending.data[0]!, text)) return;
      ctx.out.push('% Authentication failed', '');
      startConsole(ctx);
      return;
    case 'remote-login': {
      if (!pending.data[1]) { device.session.pending = { kind: 'remote-login', data: [pending.data[0]!, text] }; return; }
      const remote = ctx.state.devices[pending.data[0]!]!;
      ctx.out.push(authenticate(remote, 'vty 0', pending.data[1], text) ? `Logged in to ${remote.config.hostname}. Session closed: use its own console tab to configure it.` : '% Authentication failed');
      return;
    }
    case 'rsa-modulus':
      if (text && !/^\d+$/.test(text)) throw new CliError('% A decimal number between 360 and 4096.');
      generateRsa(ctx, text ? Number(text) : device.platform.rsaDefault);
      return;
    case 'rsa-replace':
      if (!yes) return;
      ctx.out.push(`The name for the keys will be: ${pending.data[0]}`);
      device.session.pending = { kind: 'rsa-modulus', data: [] };
      return;
    case 'rsa-zeroize': if (yes) delete device.runtime.rsaModulus; return;
    case 'copy-run-start':
      if (text && text.toLowerCase() !== 'startup-config') throw new CliError('% Only startup-config is available as a destination in this lab.');
      save(ctx);
      return;
    case 'configure':
      if (text && !'terminal'.startsWith(text.toLowerCase())) throw new CliError('?Must be "terminal", "memory" or "network"');
      device.session = { mode: 'config', context: [] };
      ctx.out.push('Enter configuration commands, one per line.  End with CNTL/Z.');
      return;
    case 'clear-ospf': if (yes) clearOspf(ctx, pending.data); return;
    default:
  }
}

const fingerprint = (device: DeviceState) => JSON.stringify([device.config, device.runtime.rsaModulus ?? 0]);

/** The command exists, but in another mode: says how to get there. Real IOS only reports invalid input. */
function wrongModeHint(device: DeviceState, line: string): string | undefined {
  const { mode } = device.session;
  const text = line.trim();
  const tokens = (text.split(/\s\|\s/)[0] ?? '').trim().split(/\s+/);
  const known = (other: Mode) => match(commandsFor(device, other), tokens).kind === 'ok';
  if (!EXEC_MODES.has(mode)) {
    if (tokens[0]!.toLowerCase() === 'do' || !known('exec')) return undefined;
    return /^conf/i.test(text) ? 'You are already in configuration mode.' : `This is a privileged EXEC command. Type "do ${text}" here, or leave configuration mode with "end" first.`;
  }
  if (mode === 'user' && known('exec')) return 'This command needs privileged EXEC mode. Type "enable" first.';
  if (tokens[0]!.toLowerCase() === 'do') return 'You are already in EXEC mode. Type the command without "do".';
  const configurable = known('config') || (tokens[0]!.toLowerCase() === 'no' && match(commandsFor(device, 'config').filter((command) => command.no), tokens.slice(1)).kind === 'ok');
  if (configurable) return `This is a configuration command. Type "${mode === 'user' ? 'enable" and then "' : ''}configure terminal" first.`;
  return undefined;
}

/** Executes one console line. The whole state is restored if a command fails part-way. */
export function execute(state: LabState, deviceId: string, line: string): ExecResult {
  const device = state.devices[deviceId];
  if (!device || device.access === 'none') return { output: '% You do not have access to this device.', prompt: '', accepted: false };
  const text = line.replace(/[\u0000-\u0019\u001b-\u001f\u007f]/g, '').slice(0, 500);
  if (!isIos(device)) {
    if (!text.trim()) return { output: '', prompt: promptOf(device), accepted: true };
    if (/^(cls|clear)$/i.test(text.trim())) return { output: '', prompt: promptOf(device), accepted: true, clear: true };
    let net: Net | null = null;
    return { output: runHost(state, device, () => (net ??= computeNet(state)), text).join('\n'), prompt: promptOf(device), accepted: true };
  }
  const ctx = context(state, device, false);
  const before = fingerprint(device);
  const backup = structuredClone({ config: device.config, startup: device.startup, runtime: device.runtime });
  let accepted = true;
  let hint: string | undefined;
  const asked = Boolean(device.session.pending) || device.session.mode === 'loggedout';
  try {
    if (device.session.pending) answer(ctx, text);
    else if (device.session.mode === 'loggedout') startConsole(ctx);
    else if (text.trim() && !text.trim().startsWith('!')) {
      if (EXEC_MODES.has(device.session.mode)) {
        if (text.trim() !== '\u001a') { const outcome = attempt(ctx, device.session.mode, text); if ('error' in outcome) throw new CliError(outcome.error); }
      } else runConfig(ctx, text);
    }
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    Object.assign(device, backup);
    ctx.out.push(error.message);
    accepted = false;
    if (!asked && error.message.includes('Invalid input')) hint = wrongModeHint(device, text);
  }
  if (fingerprint(device) !== before) state.changed = true;
  settleOspf(state);
  device.runtime.log = [...device.runtime.log, ...ctx.out.filter((item) => /^%[A-Z]+-\d-/.test(item))].slice(-40);
  return { output: ctx.out.join('\n'), prompt: promptOf(device), accepted, ...(hint ? { hint } : {}) };
}

/** Text shown for "?" typed at the end of `line`. */
export function help(state: LabState, deviceId: string, line: string): string {
  const device = state.devices[deviceId];
  if (!device || device.access === 'none') return '';
  if (!isIos(device)) return HOST_COMMANDS.map(([name, text]) => `  ${name.padEnd(18)}${text}`).join('\n');
  if (device.session.pending || device.session.mode === 'loggedout') return '';
  const found = options(device, line);
  if (!found) return "% Unrecognized command";
  if (found.partial && found.words.every((item) => /^[a-z]/i.test(item.word)) && found.words.length > 0 && found.partial !== '') return found.words.map((item) => item.word).join('  ');
  return found.words.map((item) => `  ${item.word.padEnd(24)}${item.help}`).join('\n');
}

function options(device: DeviceState, line: string): { words: Array<{ word: string; help: string }>; partial: string } | null {
  const trimmed = line.replace(/^\s+/, '');
  const partial = /\s$/.test(trimmed) || trimmed === '' ? '' : trimmed.split(/\s+/).pop()!;
  let tokens = trimmed.slice(0, trimmed.length - partial.length).trim().split(/\s+/).filter(Boolean);
  let mode = device.session.mode;
  const configuring = !EXEC_MODES.has(mode);
  if (configuring && tokens[0]?.toLowerCase() === 'do') { tokens = tokens.slice(1); mode = 'exec'; }
  const collect = (from: Mode) => {
    const commands = commandsFor(device, from);
    const direct = choices(commands, tokens, partial) ?? [];
    if (configuring && tokens[0]?.toLowerCase() === 'no') direct.push(...(choices(commands.filter((command) => command.no), tokens.slice(1), partial) ?? []));
    return direct;
  };
  const words = collect(mode);
  if (configuring && mode !== 'config' && mode !== 'exec' && (tokens.length > 0 || partial)) words.push(...collect('config'));
  if (tokens.length === 0 && configuring && mode !== 'exec') words.push(...NAVIGATION.filter((word) => word.startsWith(partial.toLowerCase())).map((word) => ({ word, help: ({ do: 'Run exec commands in config mode', end: 'Exit from configure mode', exit: 'Exit from current mode', no: 'Negate a command or set its defaults' })[word]! })));
  const unique = [...new Map(words.map((item) => [item.word, item])).values()].sort((a, b) => (a.word === '<cr>' ? 1 : b.word === '<cr>' ? -1 : a.word < b.word ? -1 : 1));
  return unique.length > 0 ? { words: unique, partial } : null;
}

/** Tab completion: the completed line, or the same line when the last word is not unique. */
export function complete(state: LabState, deviceId: string, line: string): string {
  const device = state.devices[deviceId];
  if (!device || !isIos(device) || device.session.pending || !line.trim() || /\s$/.test(line)) return line;
  const found = options(device, line);
  const words = (found?.words ?? []).filter((item) => /^[a-z]/i.test(item.word) && !/^(WORD|LINE)$/.test(item.word));
  if (!found || words.length !== 1) return line;
  return `${line.slice(0, line.length - found.partial.length)}${words[0]!.word}${/^[A-Z]/.test(words[0]!.word) ? '' : ' '}`;
}

function expandPorts(ports: string[]): string[] {
  return ports.flatMap((text) => {
    const range = /^(.*?)(\d+)-(\d+)$/.exec(text);
    const names = range ? Array.from({ length: Number(range[3]) - Number(range[2]) + 1 }, (_, index) => `${range[1]}${Number(range[2]) + index}`) : [text];
    return names.map((name) => canonicalInterface(name) ?? name);
  });
}

/** Applies configuration text exactly as if it had been typed in configuration mode. */
export function loadConfig(state: LabState, device: DeviceState, lines: string[]): void {
  device.session = { mode: 'config', context: [] };
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('!')) continue;
    const ctx = context(state, device, true);
    try { runConfig(ctx, line); } catch (error) { throw new Error(`${device.id}: "${line.trim()}" was rejected: ${error instanceof Error ? error.message.trim() : String(error)}`); }
  }
  device.session = { mode: 'user', context: [] };
}

export function buildState(spec: NetworkSpec): LabState {
  const state: LabState = { devices: {}, links: [], changed: false };
  spec.devices.forEach((item, index) => {
    const config: Config = emptyConfig(item.id);
    if (item.kind === 'host' || item.kind === 'server' || item.kind === 'cloud') Object.assign(config, { lines: {}, vlans: {} });
    else for (const port of expandPorts(item.ports ?? [])) config.interfaces[port] = { ...newInterface(), ...(item.kind === 'router' ? { shutdown: true as const } : {}) };
    state.devices[item.id] = {
      id: item.id, kind: item.kind, access: item.access, mac: item.mac ?? `0c1a.${(0x1000 + index * 0x100).toString(16)}.0000`,
      platform: { rsaDefault: item.rsaDefault ?? 1024, islCapable: item.islCapable ?? false }, config, startup: null, ...(item.host ? { host: item.host } : {}),
      runtime: { ospfRid: {}, ospfRole: {}, errDisabled: {}, secureMacs: {}, violations: {}, dhcpBindings: [], natTranslations: [], log: [] }, session: { mode: 'user', context: [] },
    };
  });
  state.links = spec.links.map(([a, b]) => {
    const end = (text: string) => { const [device = '', port = ''] = text.split(':'); if (!state.devices[device]) throw new Error(`Link names unknown device ${device}`); const name = canonicalInterface(port) ?? port; if (isIos(state.devices[device]!) && !state.devices[device]!.config.interfaces[name]) throw new Error(`${device} has no port ${name}`); return { device, port: name }; };
    return { a: end(a), b: end(b) };
  });
  for (const item of spec.devices) if (item.config) loadConfig(state, state.devices[item.id]!, item.config);
  settleOspf(state);
  for (const item of spec.devices) {
    const device = state.devices[item.id]!;
    if (isIos(device)) device.startup = item.startupSaved === false ? null : structuredClone(device.config);
    device.runtime.log = [];
  }
  state.changed = false;
  return state;
}

export const cloneState = (state: LabState): LabState => structuredClone(state);
