import fixture from '../../python/fixtures/reuse.json';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_PUBLIC_LIMIT,
  CHALLENGE_QUERY_LIMIT,
  CHALLENGE_RESULT_BYTES,
  buildReuseInstance,
  createGarbledGateReuseChallenge,
  evaluateRecovery,
  inferAliceBit,
  labelsEqual,
  type ChallengeEntropy,
} from './reuse-recovery';

const entropy = (bit: 0 | 1): ChallengeEntropy => ({ bit: () => bit });
const bytes = (values: readonly number[]): Uint8Array => Uint8Array.from(values);

describe('Garbled Gate label-reuse Challenge contract', () => {
  it('pins the result and call limits', () => {
    expect(CHALLENGE_QUERY_LIMIT).toBe(2);
    expect(CHALLENGE_PUBLIC_LIMIT).toBe(1);
    expect(CHALLENGE_RESULT_BYTES).toBe(1);
  });

  it('runs both oracle answers through one real garbled AND gate', async () => {
    for (const hidden of [0, 1] as const) {
      const instance = buildReuseInstance(entropy(hidden));
      const atZero = await instance.evaluate(0);
      const atOne = await instance.evaluate(1);
      expect(atZero).toHaveLength(16);
      expect(atOne).toHaveLength(16);
      expect(labelsEqual(atZero, atOne)).toBe(hidden === 0);
      expect(inferAliceBit(instance.issued)).toBe(hidden);
    }
  });

  it('keeps oracle answers on the real AES-GCM garbling path', () => {
    const source = readFileSync(new URL('./reuse-recovery.ts', import.meta.url), 'utf8');
    expect(source).toContain('const demo = garbleAndGateDemo();');
    expect(source).toContain('evaluateAndGateDemo(await demo, hiddenAliceBit, bobBit, false)');
    expect(source).toContain("if (!result.decryptOk) throw new Error('The real AES-GCM garbled evaluation did not authenticate.');");
    expect(source).not.toContain('const outputLabel = Uint8Array.of(hiddenAliceBit & bobBit)');
  });

  it('accepts equality recovery for both hidden bits and rejects a no-query fixed control', async () => {
    for (const hidden of [0, 1] as const) {
      const game = createGarbledGateReuseChallenge(entropy(hidden));
      const first = await game.oracles.evaluate(0) as Uint8Array;
      const second = await game.oracles.evaluate(1) as Uint8Array;
      const recovered = labelsEqual(first, second) ? 0 : 1;
      await expect(game.finish(game.parseResult(Uint8Array.of(recovered)))).resolves.toMatchObject({
        won: true,
        record: {
          requests: 2,
          distinct_inputs: 2,
          transcript_complete: true,
          relationship_matches: true,
          exact_hidden_bit: true,
        },
      });
    }

    const control = createGarbledGateReuseChallenge(entropy(0));
    await expect(control.finish(control.parseResult(Uint8Array.of(0))))
      .resolves.toMatchObject({ won: false, record: { transcript_complete: false } });
  });

  it('checks every win condition fail closed', () => {
    const same = fixture.hidden_zero.map(({ bob_bit, output_label }) => ({
      bobBit: bob_bit as 0 | 1,
      outputLabel: bytes(output_label),
    }));
    const different = fixture.hidden_one.map(({ bob_bit, output_label }) => ({
      bobBit: bob_bit as 0 | 1,
      outputLabel: bytes(output_label),
    }));
    expect(evaluateRecovery(0, 0, same)).toEqual({
      answerInRange: true,
      transcriptComplete: true,
      relationshipMatches: true,
      exact: true,
      won: true,
    });
    expect(evaluateRecovery(2, 0, same)).toMatchObject({ answerInRange: false, won: false });
    expect(evaluateRecovery(0, 0, same.slice(0, 1))).toMatchObject({ transcriptComplete: false, won: false });
    expect(evaluateRecovery(0, 0, [same[0]!, same[0]!])).toMatchObject({
      transcriptComplete: false,
      relationshipMatches: false,
      won: false,
    });
    expect(evaluateRecovery(1, 0, same)).toMatchObject({ relationshipMatches: false, exact: false, won: false });
    expect(evaluateRecovery(0, 1, same)).toMatchObject({ relationshipMatches: true, exact: false, won: false });
    expect(evaluateRecovery(0, 0, different)).toMatchObject({ relationshipMatches: false, exact: true, won: false });
    expect(evaluateRecovery(0, 1, different)).toMatchObject({ relationshipMatches: false, exact: false, won: false });
  });

  it('charges malformed and duplicate calls, requires distinct inputs and enforces both budgets', async () => {
    const duplicate = createGarbledGateReuseChallenge(entropy(0));
    await duplicate.oracles.evaluate(0);
    await expect(duplicate.oracles.evaluate(0)).rejects.toThrow(/duplicate/);

    const invalid = createGarbledGateReuseChallenge(entropy(0));
    await expect(invalid.oracles.evaluate(2)).rejects.toThrow(/integer 0 or 1/);
    await expect(invalid.oracles.evaluate(1)).rejects.toThrow(/ended/);

    const over = createGarbledGateReuseChallenge(entropy(0));
    await over.oracles.evaluate(0);
    await over.oracles.evaluate(1);
    await expect(over.oracles.evaluate(0)).rejects.toThrow(/Over budget.*2 oracle calls/s);

    const publicGame = createGarbledGateReuseChallenge(entropy(0));
    await publicGame.oracles.info(undefined);
    await expect(publicGame.oracles.info(null)).rejects.toThrow(/at most 1/);
  });

  it('rejects malformed answers, info arguments and invalid entropy', async () => {
    const wrongArgument = createGarbledGateReuseChallenge(entropy(0));
    await expect(wrongArgument.oracles.info([0])).rejects.toThrow(/no argument/);

    const game = createGarbledGateReuseChallenge(entropy(0));
    expect(() => game.parseResult(new Uint8Array(2))).toThrow(/exactly 1 byte/);
    expect(() => game.parseResult([0])).toThrow(/must return bytes/);
    expect(() => buildReuseInstance({ bit: () => 2 as 0 | 1 })).toThrow(/other than 0 or 1/);
  });
});
