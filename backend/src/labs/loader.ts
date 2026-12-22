import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { labRepository } from '../repositories/labRepository';
import { LabDefinition, labDefinitionSchema } from './definition';
import { verifyLab } from './verify';

export interface LoadReport {
  files: number;
  created: string[];
  updated: string[];
  unchanged: string[];
  invalid: Array<{ file: string; problem: string }>;
  notReady: Array<{ id: string; problems: string[] }>;
  withoutQuestion: string[];
  questionsWithoutLab: string[];
}

export function readDefinitions(directory: string): { definitions: Array<{ file: string; definition: LabDefinition }>; invalid: LoadReport['invalid'] } {
  const definitions: Array<{ file: string; definition: LabDefinition }> = [];
  const invalid: LoadReport['invalid'] = [];
  for (const file of fs.readdirSync(directory).filter((name) => name.endsWith('.json')).sort()) {
    try {
      const parsed = labDefinitionSchema.safeParse(JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')));
      if (parsed.success) definitions.push({ file, definition: parsed.data });
      else invalid.push({ file, problem: parsed.error.issues.slice(0, 3).map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ') });
    } catch (error) {
      invalid.push({ file, problem: error instanceof Error ? error.message : String(error) });
    }
  }
  return { definitions, invalid };
}

/**
 * Loads private definitions and attaches them to the imported LAB questions by external ID.
 * Question rows are only read. Unchanged files are skipped, so repeating a load is harmless.
 */
export async function loadLabs(directory: string, options: { dryRun: boolean }): Promise<LoadReport> {
  const { definitions, invalid } = readDefinitions(directory);
  const questions = new Map((await labRepository.findLabQuestions()).map((question) => [question.externalId, question.id]));
  const existing = new Map((await labRepository.findDefinitions()).map((lab) => [lab.externalId, lab]));
  const report: LoadReport = { files: definitions.length + invalid.length, created: [], updated: [], unchanged: [], invalid, notReady: [], withoutQuestion: [], questionsWithoutLab: [] };
  for (const { definition } of definitions) {
    const questionId = questions.get(definition.id) ?? null;
    if (!questionId) report.withoutQuestion.push(definition.id);
    const content = JSON.stringify(definition);
    const contentHash = createHash('sha256').update(content).digest('hex');
    const verification = verifyLab(definition);
    const reason = !definition.reviewed ? definition.unavailableReason ?? 'The scenario has not been reviewed yet' : !verification.ok ? 'The reference solution does not verify' : null;
    if (!verification.ok) report.notReady.push({ id: definition.id, problems: verification.problems });
    const stored = existing.get(definition.id);
    if (stored && stored.contentHash === contentHash && stored.questionId === questionId && stored.unavailableReason === reason) { report.unchanged.push(definition.id); continue; }
    (stored ? report.updated : report.created).push(definition.id);
    if (options.dryRun) continue;
    await labRepository.upsertDefinition(definition.id, { questionId, version: definition.version, title: definition.title, domain: definition.domain, tags: definition.tags, content: definition, contentHash, verifiedAt: verification.ok ? new Date() : null, unavailableReason: reason });
  }
  const covered = new Set([...existing.keys(), ...definitions.map((item) => item.definition.id)]);
  report.questionsWithoutLab = [...questions.keys()].filter((id): id is string => id !== null && !covered.has(id));
  return report;
}

export async function exportLabs(directory: string): Promise<number> {
  fs.mkdirSync(directory, { recursive: true });
  const labs = await labRepository.findDefinitions();
  for (const lab of labs) fs.writeFileSync(path.join(directory, `${lab.externalId}.json`), JSON.stringify(lab.content, null, 1));
  return labs.length;
}
