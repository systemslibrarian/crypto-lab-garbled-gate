import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentExerciseCard,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import starter from '../python/starters/recover.py?raw';
import solution from '../python/solutions/label_equality.py?raw';
import {
  CHALLENGE_QUERY_LIMIT,
  createGarbledGateReuseChallenge,
} from './challenge/reuse-recovery';
import reading from './reading.json';

/** The Challenge card points at two Further reading entries (src/reading.json, by
 * Master Catalog id) and says what to look for in each. */
const CHALLENGE_READING = [
  {
    catalogId: 'CL293',
    short: 'Bellare, Hoang and Rogaway (2012)',
    why: 'The challenge is an intentional violation of this lab’s one-time encoding contract, not a general attack on fresh garbling.',
  },
  {
    catalogId: 'CL28383',
    short: 'Kolesnikov and Schneider (2008)',
    why: 'The same two output labels persist across the two misused evaluations, so equality exposes whether AND(a,0) and AND(a,1) are the same logical value.',
  },
] as const;

function withChallengeReading(card: StudentExerciseCard): StudentExerciseCard {
  const entries = CHALLENGE_READING.map((pointer) => {
    const entry = reading.find((record) => record.catalogId === pointer.catalogId);
    if (!entry) throw new Error(`Further reading has no entry ${pointer.catalogId}`);
    return { ...pointer, entry };
  });
  return {
    ...card,
    notes: [...(card.notes ?? []), ...entries.map(({ entry, why }) => `Read: ${entry.citation} ${why}`)],
    links: [
      ...(card.links ?? []),
      ...entries.map(({ entry, short }) => ({
        href: entry.doi ? `https://doi.org/${entry.doi}` : entry.officialSource!,
        label: `${short}, ${entry.doi ? 'via its DOI' : 'official source (no DOI)'}`,
      })),
    ],
  };
}

export const PYTHON_STARTER = starter;
export const PYTHON_LABEL_EQUALITY = solution;

const exercise: StudentExercise<Uint8Array> = {
  id: 'garbled-gate-label-reuse',
  label: 'Recover Alice’s hidden input',
  description:
    'Exploit one incorrectly reused garbled AND gate by comparing the opaque output labels from Bob inputs 0 and 1.',
  inputHint: 'Return exactly one byte: 00 for Alice bit 0 or 01 for Alice bit 1.',
  apiHint:
    'def recover(oracle) may call info() once and evaluate(b) twice with distinct integer inputs b=0 and b=1. Each evaluation returns one opaque 16-byte output label.',
  metric: {
    kind: 'recovery',
    explanation:
      'Recovery success is the fraction of fresh garbled gates for which both distinct evaluations were issued and the returned byte equals both Alice’s hidden bit and the output-label equality relation. A blind fixed bit is correct with probability 1/2.',
  },
  card: withChallengeReading({
    construction:
      'A fresh AES-128-GCM garbled AND gate with fresh 128-bit wire labels and a uniformly random hidden Alice input.',
    game:
      'Evaluate that same gate for Bob inputs 0 and 1, compare the two opaque output labels, and recover Alice’s bit.',
    budget:
      `${CHALLENGE_QUERY_LIMIT} counted evaluations and one free info call. Inputs must be distinct; malformed and duplicate calls consume their documented call before failure.`,
    predict:
      'The two labels match exactly when Alice’s bit is 0 and differ when it is 1. A no-query answer fails because the transcript is incomplete.',
  }),
  starter: 'async function attack(_oracle) { return Uint8Array.of(0); }',
  python: {
    starter,
    apiHint: 'def recover(oracle) -> bytes returns exactly one byte whose value is 0 or 1.',
  },
  worked: {
    source: 'async function attack(_oracle) { return Uint8Array.of(0); }',
    pythonSource: solution,
    title: 'Compare the two reused output labels',
    prediction: 'Exact recovery on every fresh trial.',
    explanation:
      'AND(a,0)=0 while AND(a,1)=a. The same output-wire encoding is reused, so equal labels mean a=0 and unequal labels mean a=1. This demonstrates a misuse of this one-time teaching construction; fresh single-use garbling is not broken.',
  },
  createGame: () => createGarbledGateReuseChallenge(),
};

export function mountGarbledGateChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [exercise],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover Alice’s fresh hidden bit by detecting output-label equality after one garbled gate is wrongly reused.',
    intro:
      'A one-time garbled gate should receive one evaluator input. This game intentionally violates that contract: your program receives both evaluations of the same fresh gate and measures exactly what the cross-run correlation reveals.',
    rules:
      'Each trial samples a fresh Alice bit and fresh garbling. Call info() at most once, then evaluate() exactly twice with distinct inputs 0 and 1. Return exactly one byte valued 0 or 1. The checker requires the complete transcript, the equality inference, and the hidden bit to agree; malformed calls, wrong types, exceptions and timeouts fail closed.',
    runtimeHint:
      'Every trial receives a fresh Python namespace and fresh AES-GCM garbling. Python runs in an isolated worker with an external deadline; a timeout terminates it and a later Run starts clean.',
    traceHint:
      'The transcript contains only the public contract, Bob’s two inputs, and the two opaque 16-byte output labels. It never prints Alice’s bit before scoring.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Predict the AND output for Bob input 0 without decoding any label.',
        'Evaluate the same gate for Bob inputs 0 and 1.',
        'Turn equality of the returned labels into Alice’s bit.',
        'Explain why this is a reuse failure rather than a break of fresh single-use garbling.',
      ],
      handIn:
        'Submit your Python program, completed run identifier and successes, plus one sentence proving why the equality test recovers Alice’s bit.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: {
      href: 'garbled-gate-python-kit.zip',
      label: 'Download the Python kit',
    },
    exportFilename: 'garbled-gate-label-reuse.json',
  });
}
