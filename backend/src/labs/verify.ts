import { execute, buildState } from './engine/engine';
import { LabState } from './engine/types';
import { gradeLab, LabGrade } from './grade';
import { LabDefinition } from './definition';

export interface Transcript { device: string; commands: string[] }

/** Types a transcript into fresh consoles and returns every reply that was rejected. */
export function play(state: LabState, transcript: Transcript[]): Array<{ device: string; command: string; output: string }> {
  const rejected: Array<{ device: string; command: string; output: string }> = [];
  for (const { device, commands } of transcript) for (const command of commands) {
    const result = execute(state, device, command);
    if (!result.accepted) rejected.push({ device, command, output: result.output });
  }
  return rejected;
}

export interface LabVerification { ok: boolean; problems: string[]; untouched: LabGrade; solved: LabGrade }

/**
 * Readiness proof used by the importer: the reference commands, typed through the real CLI
 * from a fresh start, must earn full credit; an untouched lab must earn nothing.
 */
export function verifyLab(definition: LabDefinition): LabVerification {
  const problems: string[] = [];
  const tasks = new Set([...definition.tasks.map((task) => task.id), 'rules', 'save']);
  const ids = new Set<string>();
  for (const objective of definition.objectives) {
    if (ids.has(objective.id)) problems.push(`duplicate objective ${objective.id}`);
    ids.add(objective.id);
    if (!tasks.has(objective.task)) problems.push(`objective ${objective.id} names unknown task ${objective.task}`);
  }
  for (const task of definition.tasks) if (!definition.objectives.some((objective) => objective.task === task.id)) problems.push(`task ${task.id} has no objective`);
  const placed = new Set(definition.topology.nodes.map((node) => node.id));
  for (const device of definition.network.devices) if (!placed.has(device.id)) problems.push(`${device.id} is missing from the topology`);
  for (const id of placed) if (!definition.network.devices.some((device) => device.id === id)) problems.push(`topology node ${id} is not a device`);

  const untouched = gradeLab(definition, buildState(definition.network));
  if (untouched.fraction !== 0) problems.push(`an untouched lab earns ${untouched.earnedPoints} points`);
  const state = buildState(definition.network);
  if (untouched.objectives.filter((item) => !definition.objectives.find((objective) => objective.id === item.id)!.guard).every((item) => item.checks.every((check) => check.passed))) problems.push('every task already holds at the start');
  for (const item of play(state, definition.solution)) problems.push(`${item.device} rejected "${item.command}": ${item.output.trim()}`);
  const solved = gradeLab(definition, state);
  for (const objective of solved.objectives) if (!objective.passed) problems.push(`solution misses ${objective.id}: ${objective.checks.filter((check) => !check.passed).map((check) => `${check.label} - required ${check.required}, actual ${check.actual}`).join('; ')}`);
  if (!solved.complete) problems.push('the reference solution does not earn full credit');
  return { ok: problems.length === 0, problems, untouched, solved };
}
