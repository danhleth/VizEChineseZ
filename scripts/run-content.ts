// Runs the content pipeline steps in scripts/content/, each in its own tsx process.
//
//   npm run content:build      fetch → words → characters → sentences → audio → credits → validate
//   npm run content:validate   validate only
//
// Owner: content engineer. Adjust the step lists below if the pipeline order changes; package.json
// does not need to change. Fails (exit 1) without running anything if a step file is missing.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

interface Step {
  file: string;
  task: string;
}

const validate: Step = { file: 'validate.ts', task: 'T020' };

const pipelines: Record<string, Step[]> = {
  build: [
    { file: 'fetch-sources.ts', task: 'T013' },
    { file: 'build-words.ts', task: 'T014' },
    { file: 'build-characters.ts', task: 'T017' },
    { file: 'build-sentences.ts', task: 'T018' },
    { file: 'build-audio.ts', task: 'T019' },
    { file: 'build-credits.ts', task: 'T020' },
    validate,
  ],
  validate: [validate],
};

const root = fileURLToPath(new URL('..', import.meta.url));
const stepPath = (step: Step) => `${root}scripts/content/${step.file}`;

const name = process.argv[2] ?? '';
const steps = pipelines[name];
if (!steps) {
  console.error(`Usage: tsx scripts/run-content.ts <${Object.keys(pipelines).join('|')}>`);
  process.exit(2);
}

const missing = steps.filter((step) => !existsSync(stepPath(step)));
if (missing.length > 0) {
  console.error(`content:${name} — not implemented yet. Missing pipeline steps:`);
  for (const step of missing) console.error(`  scripts/content/${step.file}  (task ${step.task})`);
  process.exit(1);
}

const tsx = `${root}node_modules/.bin/tsx`;
for (const step of steps) {
  console.log(`\n▶ content:${name} — ${step.file}`);
  const result = spawnSync(tsx, ['--tsconfig', `${root}tsconfig.node.json`, stepPath(step)], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    console.error(`✖ ${step.file} failed (exit ${result.status ?? result.signal})`);
    process.exit(result.status ?? 1);
  }
}
console.log(`\n✔ content:${name} — all ${steps.length} step(s) passed`);
