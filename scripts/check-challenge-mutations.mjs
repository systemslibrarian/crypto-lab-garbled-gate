/** Tier A Challenge mutations. Every mutant must alter the production build
 * and fail its named owning assertion in an isolated repository copy. */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(join(tmpdir(), 'garbled-gate-challenge-mutations-'));
const sourceFile = 'src/challenge/reuse-recovery.ts';
const testFile = 'src/challenge/reuse-recovery.test.ts';
const original = readFileSync(join(root, sourceFile), 'utf8');

const contractOwner = 'pins the result and call limits';
const pathOwner = 'keeps oracle answers on the real AES-GCM garbling path';
const recoveryOwner = 'accepts equality recovery for both hidden bits and rejects a no-query fixed control';
const winOwner = 'checks every win condition fail closed';
const budgetOwner = 'charges malformed and duplicate calls, requires distinct inputs and enforces both budgets';
const schemaOwner = 'rejects malformed answers, info arguments and invalid entropy';

const mutations = [
  ['query budget enlarged', 'export const CHALLENGE_QUERY_LIMIT = 2;', 'export const CHALLENGE_QUERY_LIMIT = 3;', contractOwner],
  ['public budget enlarged', 'export const CHALLENGE_PUBLIC_LIMIT = 1;', 'export const CHALLENGE_PUBLIC_LIMIT = 2;', contractOwner],
  ['result length enlarged', 'export const CHALLENGE_RESULT_BYTES = 1;', 'export const CHALLENGE_RESULT_BYTES = 2;', contractOwner],
  [
    'label equality inference inverted',
    'return labelsEqual(atZero.outputLabel, atOne.outputLabel) ? 0 : 1;',
    'return labelsEqual(atZero.outputLabel, atOne.outputLabel) ? 1 : 0;',
    recoveryOwner,
  ],
  [
    'distinct-input inference removed from transcript completion',
    'const transcriptComplete = inferred !== null && issued.length === CHALLENGE_QUERY_LIMIT;',
    'const transcriptComplete = issued.length === CHALLENGE_QUERY_LIMIT;',
    winOwner,
  ],
  [
    'relationship predicate removed from win',
    'won: answerInRange && transcriptComplete && relationshipMatches && exact,',
    'won: answerInRange && transcriptComplete && exact,',
    winOwner,
  ],
  [
    'hidden-bit predicate removed from win',
    'won: answerInRange && transcriptComplete && relationshipMatches && exact,',
    'won: answerInRange && transcriptComplete && relationshipMatches,',
    winOwner,
  ],
  [
    'real garbling replaced by a plaintext shortcut',
    "const result = await evaluateAndGateDemo(await demo, hiddenAliceBit, bobBit, false);\n      if (!result.decryptOk) throw new Error('The real AES-GCM garbled evaluation did not authenticate.');\n      const outputLabel = hexToBytes(result.outputLabelHex);",
    "void demo;\n      const outputLabel = Uint8Array.of(hiddenAliceBit & bobBit);",
    pathOwner,
  ],
  [
    'duplicate input accepted',
    'if (issued.some((entry) => entry.bobBit === bobBit)) {',
    'if (false && issued.some((entry) => entry.bobBit === bobBit)) {',
    budgetOwner,
  ],
  [
    'invalid Bob bit accepted',
    "if (typeof raw !== 'number' || !Number.isInteger(raw) || (raw !== 0 && raw !== 1)) {\n    throw new TypeError('oracle.evaluate(b) requires the integer 0 or 1.');\n  }\n  return raw;",
    "if (typeof raw !== 'number' || !Number.isInteger(raw) || (raw !== 0 && raw !== 1 && raw !== 2)) {\n    throw new TypeError('oracle.evaluate(b) requires the integer 0 or 1.');\n  }\n  return raw as 0 | 1;",
    budgetOwner,
  ],
  [
    'empty answer accepted',
    "readBytes(raw, 'recover(oracle) result', { exact: CHALLENGE_RESULT_BYTES })",
    "readBytes(raw, 'recover(oracle) result', { min: 0, max: CHALLENGE_RESULT_BYTES })",
    schemaOwner,
  ],
  [
    'nonempty info argument accepted',
    "if (!noArgument) throw new TypeError('Call oracle.info() with no argument.');",
    "if (false && !noArgument) throw new TypeError('Call oracle.info() with no argument.');",
    schemaOwner,
  ],
];

function run(command, args) {
  return spawnSync(command, args, {
    cwd: temporary,
    encoding: 'utf8',
    timeout: 600_000,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function requirePass(command, args, label) {
  const result = run(command, args);
  if (result.error || result.status !== 0) {
    throw new Error(`${label}\n${result.stdout}\n${result.stderr}`);
  }
  return result;
}

function artifactHash() {
  const dist = join(temporary, 'dist');
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory).sort()) {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(dist);
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(relative(dist, file));
    hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}

const build = () => {
  requirePass('npm', ['run', 'build'], 'production build failed');
  return artifactHash();
};
const test = () => run('npx', ['vitest', 'run', testFile]);
const restore = () => writeFileSync(join(temporary, sourceFile), original);
const skipped = new Set([
  '.git', 'node_modules', 'dist', 'coverage', 'test-results', 'playwright-report',
  'mutation-logs', '__pycache__',
]);
const evidence = {
  recordedAt: new Date().toISOString(),
  source: sourceFile,
  expectedMutationCount: mutations.length,
  baselinePassed: false,
  baselineArtifactSha256: '',
  sourceSha256: createHash('sha256').update(original).digest('hex'),
  mutations: [],
  restored: false,
  restoredArtifactSha256: '',
  allKilled: false,
};

try {
  cpSync(root, temporary, {
    recursive: true,
    filter: (path) => !relative(root, path).split(/[\\/]/).some((part) => skipped.has(part)),
  });
  symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), 'dir');

  const baselineTest = test();
  if (baselineTest.status !== 0) {
    throw new Error(`baseline focused test failed\n${baselineTest.stdout}\n${baselineTest.stderr}`);
  }
  evidence.baselinePassed = true;
  evidence.baselineArtifactSha256 = build();

  for (const [name, before, after, owner] of mutations) {
    restore();
    const current = readFileSync(join(temporary, sourceFile), 'utf8');
    if (current.split(before).length !== 2) {
      throw new Error(`${name}: mutation anchor must occur exactly once`);
    }
    writeFileSync(join(temporary, sourceFile), current.replace(before, after));
    const mutantArtifactSha256 = build();
    if (mutantArtifactSha256 === evidence.baselineArtifactSha256) {
      throw new Error(`${name}: production artifact did not change`);
    }
    const result = test();
    const output = result.stdout + result.stderr;
    if (result.status === 0 || !output.includes(owner) || !/AssertionError|expected|Error:/.test(output)) {
      throw new Error(`${name}: named owner did not kill the mutant\n${output}`);
    }
    evidence.mutations.push({ name, owner, mutantArtifactSha256, killed: true });
    console.log(`KILLED: ${name} (${owner}).`);
  }

  restore();
  const restoredTest = test();
  evidence.restoredArtifactSha256 = build();
  evidence.restored = restoredTest.status === 0
    && evidence.restoredArtifactSha256 === evidence.baselineArtifactSha256
    && readFileSync(join(temporary, sourceFile), 'utf8') === original
    && readFileSync(join(root, sourceFile), 'utf8') === original;
  if (!evidence.restored) {
    throw new Error('restoration did not return the exact source, artifact and passing test');
  }
  evidence.allKilled = evidence.mutations.length === mutations.length;
  writeFileSync(
    join(root, 'mutation-evidence-challenge.json'),
    `${JSON.stringify(evidence, null, 2)}\n`,
  );
  console.log(`All ${mutations.length} Challenge mutations were killed; exact artifact and focused tests restored.`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
