import path from 'path';
import { exportLabs, loadLabs, readDefinitions } from './loader';
import { verifyLab } from './verify';
import { prisma } from '../config/prisma';

/** npm run labs -- verify|import|export <directory> [--dry-run] */
async function main() {
  const [command, directory, flag] = process.argv.slice(2);
  if (!command || !directory || !['verify', 'import', 'export'].includes(command)) throw new Error('Usage: npm run labs -- verify|import|export <directory> [--dry-run]');
  const target = path.resolve(directory);
  if (command === 'export') { console.log(`Exported ${await exportLabs(target)} lab definition(s) to ${target}`); return; }
  if (command === 'verify') {
    const { definitions, invalid } = readDefinitions(target);
    let failed = invalid.length;
    invalid.forEach((item) => console.log(`INVALID ${item.file}: ${item.problem}`));
    for (const { definition } of definitions) {
      const result = verifyLab(definition);
      if (!result.ok) failed += 1;
      console.log(`${result.ok ? 'ready  ' : 'FAILED '} ${definition.id}  ${result.solved.earnedPoints}/${result.solved.totalPoints} points  ${definition.title}`);
      result.problems.forEach((problem) => console.log(`         ${problem}`));
    }
    if (failed) process.exitCode = 1;
    return;
  }
  const report = await loadLabs(target, { dryRun: flag === '--dry-run' });
  console.log(JSON.stringify({ dryRun: flag === '--dry-run', files: report.files, created: report.created.length, updated: report.updated.length, unchanged: report.unchanged.length, invalid: report.invalid, notReady: report.notReady, withoutQuestion: report.withoutQuestion, questionsWithoutLab: report.questionsWithoutLab }, null, 2));
  if (report.invalid.length || report.notReady.length) process.exitCode = 1;
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
