import fixture from '../../python/fixtures/reuse.json';
import words from '../../python/fixtures/messages.json';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_PUBLIC_LIMIT,
  CHALLENGE_QUERY_LIMIT,
  CHALLENGE_RESULT_BYTES,
  buildReuseInstance,
  createGarbledGateReuseChallenge,
  evaluateRecovery,
  explainRecovery,
  inferAliceBit,
  labelsEqual,
  parseRecoveryAnswer,
  type ChallengeEntropy,
} from './reuse-recovery';
import { evaluateAndGateDemo, garbleAndGateDemo, type AndGateDemo, type GarbledRow } from '../yao';

const entropy = (bit: 0 | 1): ChallengeEntropy => ({ bit: () => bit });
const bytes = (values: readonly number[]): Uint8Array => Uint8Array.from(values);
const hex = (text: string): Uint8Array => Uint8Array.from(text.match(/../g)!.map((pair) => Number.parseInt(pair, 16)));

/** The fixture's garbled AND gate (computed with Python's cryptography package) in the lab's own shape. */
function fixtureGate(corrupt = false): () => Promise<AndGateDemo> {
  const { gate } = fixture;
  const rows = gate.rows.map((row) => ({
    ...row,
    cipherHex: corrupt ? `${row.cipherHex.slice(0, -2)}${row.cipherHex.endsWith('00') ? '01' : '00'}` : row.cipherHex,
  })) as unknown as GarbledRow[];
  const pair = (wire: { zero: string; one: string }) => ({ zero: hex(wire.zero), one: hex(wire.one) });
  return () => Promise.resolve({
    delta: hex(gate.delta),
    wireA: pair(gate.wireA),
    wireB: pair(gate.wireB),
    wireOut: pair(gate.wireOut),
    rows,
  });
}

async function playSolution(game: ReturnType<typeof createGarbledGateReuseChallenge>) {
  const first = await game.oracles.evaluate(0) as Uint8Array;
  const second = await game.oracles.evaluate(1) as Uint8Array;
  return game.finish(game.parseResult(Uint8Array.of(labelsEqual(first, second) ? 0 : 1)));
}

describe('Garbled Gate label-reuse Challenge contract', () => {
  it('pins the result and call limits', () => {
    expect(CHALLENGE_QUERY_LIMIT).toBe(2);
    expect(CHALLENGE_PUBLIC_LIMIT).toBe(1);
    expect(CHALLENGE_RESULT_BYTES).toBe(1);
    expect(words.query_limit).toBe(CHALLENGE_QUERY_LIMIT);
    expect(words.info_limit).toBe(CHALLENGE_PUBLIC_LIMIT);
    expect(words.label_bytes).toBe(16);
  });

  it('discloses only the public rules in info', async () => {
    for (const argument of [undefined, null, []]) {
      const game = createGarbledGateReuseChallenge(entropy(1));
      const info = await game.oracles.info(argument);
      expect(info).toEqual(words.info);
      expect(info).toEqual({
        valid_inputs: [0, 1],
        query_limit: 2,
        distinct_inputs_required: true,
        result_encoding: "return one byte: bytes([0]) if Alice's bit a is 0, or bytes([1]) if a is 1",
      });
    }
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

  it('reproduces the independent fixture gate through the lab evaluator', async () => {
    for (const [hidden, expected] of [[0, fixture.hidden_zero], [1, fixture.hidden_one]] as const) {
      const game = createGarbledGateReuseChallenge(entropy(hidden), fixtureGate());
      for (const { bob_bit, output_label } of expected) {
        expect(Array.from(await game.oracles.evaluate(bob_bit) as Uint8Array)).toEqual(output_label);
      }
    }
    const corrupt = buildReuseInstance(entropy(0), fixtureGate(true));
    await expect(corrupt.evaluate(0)).rejects.toThrow(/did not authenticate/);
  });

  it('keeps oracle answers on the real AES-GCM garbling path', () => {
    const source = readFileSync(new URL('./reuse-recovery.ts', import.meta.url), 'utf8');
    expect(source).toContain('garble: () => Promise<AndGateDemo> = garbleAndGateDemo,\n): ReuseInstance {');
    expect(source).toContain('const demo = garble();');
    expect(source).toContain('evaluateAndGateDemo(await demo, hiddenAliceBit, bobBit, false)');
    expect(source).toContain("if (!result.decryptOk) throw new Error('The real AES-GCM garbled evaluation did not authenticate.');");
    expect(source).not.toContain('const outputLabel = Uint8Array.of(hiddenAliceBit & bobBit)');
  });

  it('accepts equality recovery for both hidden bits and rejects a no-query fixed control', async () => {
    for (const hidden of [0, 1] as const) {
      await expect(playSolution(createGarbledGateReuseChallenge(entropy(hidden)))).resolves.toMatchObject({
        won: true,
        title: words.titles.won,
        detail: words.details.won,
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

  it('lets a guess that ignores the labels win only when it happens to equal the bit', async () => {
    // The solution with its comparison removed: both evaluations, then always 0.
    for (const hidden of [0, 1] as const) {
      const game = createGarbledGateReuseChallenge(entropy(hidden));
      await game.oracles.evaluate(0);
      await game.oracles.evaluate(1);
      const outcome = await game.finish(game.parseResult(Uint8Array.of(0)));
      expect(outcome.won).toBe(hidden === 0);
    }
  });

  it('tells nothing when every evaluation gets a freshly garbled gate (the fix)', async () => {
    // The worked explanation's fix, with the lab's own functions: one new gate per evaluation.
    for (const hidden of [0, 1] as const) {
      for (let round = 0; round < 8; round += 1) {
        const atZero = await evaluateAndGateDemo(await garbleAndGateDemo(), hidden, 0, false);
        const atOne = await evaluateAndGateDemo(await garbleAndGateDemo(), hidden, 1, false);
        expect(atZero.decryptOk && atOne.decryptOk).toBe(true);
        expect(atZero.outputLabelHex).not.toBe(atOne.outputLabelHex);
      }
    }
  });

  it('draws a fresh hidden bit and fresh labels for every game', async () => {
    let calls = 0;
    const counting: ChallengeEntropy = { bit: () => { calls += 1; return 1; } };
    buildReuseInstance(counting);
    buildReuseInstance(counting);
    expect(calls).toBe(2);

    const seen = new Set<number>();
    const firstLabels = new Set<string>();
    for (let game = 0; game < 64; game += 1) {
      const instance = buildReuseInstance();
      seen.add(instance.hiddenAliceBit);
      firstLabels.add(Array.from(await instance.evaluate(0)).join(','));
    }
    // A fixed bit or a reused gate fails this; a fair coin shows one value only with probability 2^-63.
    expect([...seen].sort()).toEqual([0, 1]);
    expect(firstLabels.size).toBe(64);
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
    expect(evaluateRecovery(1, 1, different)).toMatchObject({ won: true });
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

  it('requires exactly two evaluations even when the bit is right', () => {
    // Three logged evaluations (only possible if a repeat slipped through) or one evaluation never win.
    const oneLabel = [{ bobBit: 1 as const, outputLabel: bytes(fixture.hidden_zero[1]!.output_label) }];
    const both = fixture.hidden_one.map(({ bob_bit, output_label }) => ({ bobBit: bob_bit as 0 | 1, outputLabel: bytes(output_label) }));
    expect(evaluateRecovery(1, 1, [both[1]!, ...both])).toMatchObject({
      transcriptComplete: false,
      relationshipMatches: true,
      exact: true,
      won: false,
    });
    expect(evaluateRecovery(0, 0, oneLabel)).toMatchObject({ transcriptComplete: false, exact: true, won: false });
  });

  it('explains the first failed condition in plain words', () => {
    const base = { answerInRange: true, transcriptComplete: true, relationshipMatches: true, exact: true, won: true };
    expect(explainRecovery(base)).toBe(words.details.won);
    expect(explainRecovery({ ...base, won: false, answerInRange: false, transcriptComplete: false })).toBe(words.details.answer_range);
    expect(explainRecovery({ ...base, won: false, transcriptComplete: false, relationshipMatches: false })).toBe(words.details.transcript);
    expect(explainRecovery({ ...base, won: false, relationshipMatches: false, exact: false })).toBe(words.details.relationship);
    expect(explainRecovery({ ...base, won: false, exact: false })).toBe(words.details.exact);
  });

  it('shows the loss words for a wrong bit and for a missing evaluation', async () => {
    const wrong = createGarbledGateReuseChallenge(entropy(1));
    await wrong.oracles.evaluate(0);
    await wrong.oracles.evaluate(1);
    await expect(wrong.finish(wrong.parseResult(Uint8Array.of(0)))).resolves.toMatchObject({
      won: false,
      title: words.titles.lost,
      detail: words.details.relationship,
      record: { requests: 2, distinct_inputs: 2, relationship_matches: false, exact_hidden_bit: false, logged_evaluations: 2 },
    });

    const half = createGarbledGateReuseChallenge(entropy(1));
    await half.oracles.evaluate(1);
    await expect(half.finish(half.parseResult(Uint8Array.of(1)))).resolves.toMatchObject({
      won: false,
      detail: words.details.transcript,
      record: { requests: 1, distinct_inputs: 1, transcript_complete: false, exact_hidden_bit: true, logged_evaluations: 1 },
    });

    const range = createGarbledGateReuseChallenge(entropy(0));
    await range.oracles.evaluate(0);
    await range.oracles.evaluate(1);
    await expect(range.finish(range.parseResult(Uint8Array.of(2)))).resolves.toMatchObject({
      won: false,
      detail: words.details.answer_range,
      record: { answer_in_range: false },
    });
  });

  it('charges malformed and duplicate calls, requires distinct inputs and enforces both budgets', async () => {
    const duplicate = createGarbledGateReuseChallenge(entropy(0));
    await duplicate.oracles.evaluate(0);
    await expect(duplicate.oracles.evaluate(0)).rejects.toThrow(words.errors.duplicate.replace('{bit}', '0'));

    const invalid = createGarbledGateReuseChallenge(entropy(0));
    await expect(invalid.oracles.evaluate(2)).rejects.toThrow(words.errors.evaluate_input);
    await expect(invalid.oracles.evaluate(1)).rejects.toThrow(words.errors.shared_ended);

    for (const bad of [-1, 0.5, true, false, '0', [0], [], null, undefined, Uint8Array.of(0), { b: 0 }]) {
      const game = createGarbledGateReuseChallenge(entropy(0));
      await expect(game.oracles.evaluate(bad)).rejects.toThrow(words.errors.evaluate_input);
    }

    const over = createGarbledGateReuseChallenge(entropy(0));
    await over.oracles.evaluate(0);
    await over.oracles.evaluate(1);
    await expect(over.oracles.evaluate(0)).rejects.toThrow(words.errors.shared_over_budget.replace('{count}', '3'));

    const publicGame = createGarbledGateReuseChallenge(entropy(0));
    await publicGame.oracles.info(undefined);
    await expect(publicGame.oracles.info(null)).rejects.toThrow(words.errors.shared_info_limit);
  });

  it('rejects malformed answers, info arguments and invalid entropy', async () => {
    const wrongArgument = createGarbledGateReuseChallenge(entropy(0));
    await expect(wrongArgument.oracles.info([0])).rejects.toThrow(words.errors.info_argument);
    await expect(createGarbledGateReuseChallenge(entropy(0)).oracles.info(0)).rejects.toThrow(words.errors.info_argument);

    const game = createGarbledGateReuseChallenge(entropy(0));
    expect(() => game.parseResult(new Uint8Array(2))).toThrow(words.errors.answer_length.replace('{count}', '2'));
    expect(() => game.parseResult(new Uint8Array(0))).toThrow(words.errors.answer_length.replace('{count}', '0'));
    for (const bad of [[0], 0, 1, true, '\u0000', null, undefined, { 0: 0 }]) {
      expect(() => game.parseResult(bad)).toThrow(words.errors.answer_type);
    }
    expect(() => buildReuseInstance({ bit: () => 2 as 0 | 1 })).toThrow(/other than 0 or 1/);
  });

  it('copies the answer it parses', () => {
    const raw = Uint8Array.of(1);
    const parsed = parseRecoveryAnswer(raw);
    raw[0] = 0;
    expect(Array.from(parsed)).toEqual([1]);
  });

  it('closes the game after one answer', async () => {
    const game = createGarbledGateReuseChallenge(entropy(0));
    await playSolution(game);
    await expect(game.oracles.evaluate(0)).rejects.toThrow(words.errors.shared_ended);
    await expect(game.finish(Uint8Array.of(0))).rejects.toThrow(words.errors.shared_ended);
  });
});
