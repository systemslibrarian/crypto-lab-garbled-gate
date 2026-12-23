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
 * Master Catalog id) and says what to look for in each. Each note claims only what
 * the source's abstract says (checked through OpenAlex and the IACR ePrint page). */
const CHALLENGE_READING = [
  {
    catalogId: 'CL528',
    short: 'Goldwasser et al. (2013)',
    why: 'Its abstract says that every garbled-circuit construction known at the time “offers no security if used on multiple inputs”. This game shows that on one AND gate.',
  },
  {
    catalogId: 'CL293',
    short: 'Bellare, Hoang and Rogaway (2012)',
    why: 'It turns garbled circuits into a “garbling scheme” with formal security notions such as privacy. This lab’s gate is a teaching version and is not one of the schemes proved there.',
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

export const reuseExercise: StudentExercise<Uint8Array> = {
  id: 'garbled-gate-label-reuse',
  label: 'Recover Alice’s secret bit',
  description:
    'Alice garbled one AND gate with her secret bit a. By mistake, she lets Bob evaluate the same garbled gate twice: once with his input b = 0 and once with b = 1. Use the two output labels to find a.',
  inputHint: 'Return one byte: bytes([0]) if a = 0, or bytes([1]) if a = 1.',
  apiHint:
    'oracle.evaluate(0) and oracle.evaluate(1) each return a 16-byte output label; call each one once. oracle.info() is optional (once) and returns the rules as a dict.',
  metric: {
    kind: 'recovery',
    explanation:
      'Success rate: the share of games in which your program made both evaluations and returned Alice’s bit a. Every game has a new garbled gate, new labels and a new random a. A program that ignores the labels and guesses wins with probability 1/2.',
  },
  card: withChallengeReading({
    construction:
      'One AND gate, garbled with this lab’s real AES-128-GCM code, as in Exhibit 2. Every game makes new random 16-byte wire labels and a new random secret bit a for Alice.',
    game:
      'Alice’s input label for a stays the same, and the gate is wrongly evaluated two times: with Bob’s input b = 0 and with b = 1. Each time you get the output label for the bit a AND b. You never see a, and nothing tells you which bit an output label stands for.',
    budget:
      `${CHALLENGE_QUERY_LIMIT} calls to oracle.evaluate: one with 0 and one with 1. A repeated input, any other input or a third call ends the game as an error. oracle.info() is free, once per game.`,
    predict:
      'a AND 0 is 0 for both values of a. What is a AND 1? So, in which case are the two output labels the same?',
  }),
  starter: 'async function attack(_oracle) { return Uint8Array.of(0); }',
  python: {
    starter,
    apiHint: 'recover(oracle) calls oracle.evaluate(0) and oracle.evaluate(1) once each (16-byte labels) and returns bytes([0]) or bytes([1]).',
  },
  worked: {
    source: 'async function attack(_oracle) { return Uint8Array.of(0); }',
    pythonSource: solution,
    title: 'Compare the two output labels',
    prediction: 'Wins every game.',
    explanation:
      'With b = 0 the gate computes a AND 0 = 0, so you always get the output label for 0. With b = 1 it computes a AND 1 = a. If a = 0, that is the label for 0 again, and the two labels are equal. If a = 1, it is the label for 1, a different 16-byte value. So equal labels mean a = 0, and different labels mean a = 1. No key and no cipher is broken: the leak comes only from evaluating one garbled gate on two inputs. The fix is to garble a new gate, with new labels, for every evaluation. Then the two output labels are unrelated random values, and comparing them tells Bob nothing about a.',
  },
  createGame: () => createGarbledGateReuseChallenge(),
};

export function mountGarbledGateChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [reuseExercise],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Find Alice’s secret bit a from one garbled AND gate that Bob is wrongly allowed to evaluate twice.',
    intro:
      'A garbled gate like the ones in this lab is meant for one evaluation only. In this game, Alice garbles one AND gate with her secret bit a and then makes a mistake: she lets Bob evaluate the same gate twice, once with his input 0 and once with his input 1. Each evaluation gives Bob an output label, 16 random-looking bytes that hide the output bit. Exhibit 5 showed this mistake; here your program plays Bob and must find a.',
    rules:
      'Every game has a new garbled gate, new random labels and a new random bit a. Your program must call oracle.evaluate(0) and oracle.evaluate(1), once each, and may call oracle.info() once. It must return one byte, bytes([0]) or bytes([1]). You win when both evaluations were made and your byte is a. A wrong input, a repeated or third evaluation, an error or a game longer than 4 seconds stops the batch, and it never counts as a win.',
    runtimeHint:
      'Every game runs your program again from the start, with a new gate and a new bit a. Python runs in a separate worker on this page; a game that takes longer than 4 seconds is stopped, and the next Run starts clean.',
    traceHint:
      'Your calls in the last game and the 16-byte labels they returned. Alice’s bit a is not shown.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Write the truth table of a AND b. Which output does b = 0 give when a = 0, and when a = 1?',
        'Run the starter. Look at the two labels it prints in a few games.',
        'Write the rule that turns the two labels into a, and run 20 games.',
        'Explain why a new garbled gate for every evaluation stops this attack.',
      ],
      handIn:
        'Your program, your wins out of 20 games, and two or three sentences that explain why your rule always finds a.',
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
