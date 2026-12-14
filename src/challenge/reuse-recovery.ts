/**
 * Student Challenge: recover Alice's hidden input after a one-time garbled
 * AND gate is incorrectly evaluated twice with the same wire labels.
 *
 * Both oracle answers come from the lab's real WebCrypto AES-128-GCM garbling
 * and evaluation path. The oracle never returns the retained hidden bit.
 */
import {
  createBudgetedGame,
  readBytes,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { evaluateAndGateDemo, garbleAndGateDemo, randomBit } from '../yao';

export const CHALLENGE_QUERY_LIMIT = 2;
export const CHALLENGE_PUBLIC_LIMIT = 1;
export const CHALLENGE_RESULT_BYTES = 1;

export interface ChallengeEntropy {
  bit(): 0 | 1;
}

export interface ReuseInfo {
  readonly valid_inputs: readonly [0, 1];
  readonly query_limit: number;
  readonly distinct_inputs_required: boolean;
  readonly result_encoding: string;
}

export interface ReuseInstance {
  readonly hiddenAliceBit: 0 | 1;
  readonly info: ReuseInfo;
  readonly issued: readonly { readonly bobBit: 0 | 1; readonly outputLabel: Uint8Array }[];
  readonly evaluate: (raw: unknown) => Promise<Uint8Array>;
}

const webEntropy: ChallengeEntropy = { bit: randomBit };

function parseBobBit(raw: unknown): 0 | 1 {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || (raw !== 0 && raw !== 1)) {
    throw new TypeError('oracle.evaluate(b) requires the integer 0 or 1.');
  }
  return raw;
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]{32}$/i.test(hex)) throw new Error('The garbled evaluator returned a malformed label.');
  return Uint8Array.from({ length: 16 }, (_, index) => Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16));
}

export function labelsEqual(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

export function inferAliceBit(
  issued: readonly { readonly bobBit: 0 | 1; readonly outputLabel: Uint8Array }[],
): 0 | 1 | null {
  const atZero = issued.find(({ bobBit }) => bobBit === 0);
  const atOne = issued.find(({ bobBit }) => bobBit === 1);
  if (!atZero || !atOne) return null;
  // AND(a, 0) = 0 and AND(a, 1) = a. The labels therefore match exactly
  // when a=0 and differ when a=1.
  return labelsEqual(atZero.outputLabel, atOne.outputLabel) ? 0 : 1;
}

export interface ReuseEvaluation {
  readonly answerInRange: boolean;
  readonly transcriptComplete: boolean;
  readonly relationshipMatches: boolean;
  readonly exact: boolean;
  readonly won: boolean;
}

export function evaluateRecovery(
  answer: number,
  hiddenAliceBit: 0 | 1,
  issued: readonly { readonly bobBit: 0 | 1; readonly outputLabel: Uint8Array }[],
): ReuseEvaluation {
  const inferred = inferAliceBit(issued);
  const answerInRange = answer === 0 || answer === 1;
  const transcriptComplete = inferred !== null && issued.length === CHALLENGE_QUERY_LIMIT;
  const relationshipMatches = inferred !== null && answer === inferred;
  const exact = answer === hiddenAliceBit;
  return {
    answerInRange,
    transcriptComplete,
    relationshipMatches,
    exact,
    won: answerInRange && transcriptComplete && relationshipMatches && exact,
  };
}

export function buildReuseInstance(entropy: ChallengeEntropy = webEntropy): ReuseInstance {
  const hiddenAliceBit = entropy.bit();
  if (hiddenAliceBit !== 0 && hiddenAliceBit !== 1) {
    throw new Error('Challenge entropy returned a value other than 0 or 1.');
  }
  const demo = garbleAndGateDemo();
  const issued: { bobBit: 0 | 1; outputLabel: Uint8Array }[] = [];

  return {
    hiddenAliceBit,
    info: {
      valid_inputs: [0, 1],
      query_limit: CHALLENGE_QUERY_LIMIT,
      distinct_inputs_required: true,
      result_encoding: 'return exactly one byte: 0x00 for Alice bit 0 or 0x01 for Alice bit 1',
    },
    async evaluate(raw: unknown): Promise<Uint8Array> {
      const bobBit = parseBobBit(raw);
      if (issued.some((entry) => entry.bobBit === bobBit)) {
        throw new Error(`oracle.evaluate(${bobBit}) is a duplicate; inputs must be distinct.`);
      }
      const result = await evaluateAndGateDemo(await demo, hiddenAliceBit, bobBit, false);
      if (!result.decryptOk) throw new Error('The real AES-GCM garbled evaluation did not authenticate.');
      const outputLabel = hexToBytes(result.outputLabelHex);
      issued.push({ bobBit, outputLabel });
      return new Uint8Array(outputLabel);
    },
    issued,
  };
}

export function createGarbledGateReuseChallenge(
  entropy: ChallengeEntropy = webEntropy,
): StudentGame<Uint8Array> {
  const instance = buildReuseInstance(entropy);
  return createBudgetedGame<Uint8Array>({
    budget: CHALLENGE_QUERY_LIMIT,
    publicLimit: CHALLENGE_PUBLIC_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          const noArgument = argument === null
            || argument === undefined
            || (Array.isArray(argument) && argument.length === 0);
          if (!noArgument) throw new TypeError('Call oracle.info() with no argument.');
          return instance.info as unknown as WireValue;
        },
      },
      evaluate: {
        counted: true,
        run: (argument: unknown) => instance.evaluate(argument),
      },
    },
    parseResult(raw: unknown): Uint8Array {
      if (!(raw instanceof Uint8Array)) {
        throw new TypeError('recover(oracle) must return bytes containing one recovered bit.');
      }
      return readBytes(raw, 'recover(oracle) result', { exact: CHALLENGE_RESULT_BYTES });
    },
    judge(answer, log): KitJudgement {
      const recovered = answer[0]!;
      const result = evaluateRecovery(recovered, instance.hiddenAliceBit, instance.issued);
      return {
        won: result.won,
        title: result.won ? 'Reused-label secret recovered' : 'Recovery rejected',
        detail: result.won
          ? 'The two real garbled evaluations reveal whether their opaque output labels match, which exactly recovers Alice’s hidden AND-gate input.'
          : !result.answerInRange
            ? 'Return exactly one byte whose value is 0 or 1.'
            : !result.transcriptComplete
              ? 'Evaluate both distinct Bob inputs, 0 and 1, before returning a bit.'
              : !result.relationshipMatches
                ? 'The returned bit does not match the equality relationship between the two output labels.'
                : 'The returned bit does not equal Alice’s fresh hidden input.',
        record: {
          requests: instance.issued.length,
          request_limit: CHALLENGE_QUERY_LIMIT,
          distinct_inputs: new Set(instance.issued.map(({ bobBit }) => bobBit)).size,
          answer_in_range: result.answerInRange,
          transcript_complete: result.transcriptComplete,
          relationship_matches: result.relationshipMatches,
          exact_hidden_bit: result.exact,
          logged_evaluations: log.filter((entry) => entry.method === 'evaluate').length,
        },
      };
    },
  });
}
