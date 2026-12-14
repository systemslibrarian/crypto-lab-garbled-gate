import {
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';

/** Relevant primary sources were reviewed before these notes were written.
 * DOI metadata and the Chou-Orlandi correction notice were rechecked on
 * 14 December 2026. */
export const READING_DATA = {
  papers: {
    lp04: {
      url: 'https://eprint.iacr.org/2004/175',
      cite: 'Yehuda Lindell and Benny Pinkas, “A Proof of Yao’s Protocol for Secure Two-Party Computation,” IACR ePrint 2004/175',
      short: 'Lindell and Pinkas (2004)',
      library: 'EP2004-0175',
      checkedUtc: '2026-12-14',
    },
    bhr12: {
      doi: '10.1145/2382196.2382279',
      cite: 'Mihir Bellare, Viet Tung Hoang and Phillip Rogaway, “Foundations of Garbled Circuits,” ACM CCS, 2012, pp. 784–796',
      short: 'Bellare, Hoang and Rogaway (2012)',
      library: 'CL293',
      checkedUtc: '2026-12-14',
    },
    freexor: {
      doi: '10.1007/978-3-540-70583-3_40',
      cite: 'Vladimir Kolesnikov and Thomas Schneider, “Improved Garbled Circuit: Free XOR Gates and Applications,” ICALP, 2008',
      short: 'Kolesnikov and Schneider (2008)',
      library: 'CL28383',
      checkedUtc: '2026-12-14',
    },
    halfgates: {
      doi: '10.1007/978-3-662-46803-6_8',
      cite: 'Samee Zahur, Mike Rosulek and David Evans, “Two Halves Make a Whole: Reducing Data Transfer in Garbled Circuits Using Half Gates,” EUROCRYPT, 2015, pp. 220–250',
      short: 'Zahur, Rosulek and Evans (2015)',
      library: 'CL507',
      checkedUtc: '2026-12-14',
    },
    co15: {
      url: 'https://eprint.iacr.org/2015/267',
      cite: 'Tung Chou and Claudio Orlandi, “The Simplest Protocol for Oblivious Transfer,” IACR ePrint 2015/267, corrected version',
      short: 'Chou and Orlandi (2015, corrected)',
      library: 'EP2015-0267',
      checkedUtc: '2026-12-14',
    },
  },
  exhibits: {
    ex1: [
      { paper: 'lp04', why: 'The proof states the semi-honest protocol and security claim that the lab illustrates without claiming to instantiate.' },
      { paper: 'bhr12', why: 'The formal garbling syntax separates garbling, encoding, evaluation and decoding instead of treating “Yao” as one monolithic algorithm.' },
    ],
    ex2: [
      { paper: 'bhr12', why: 'Use the formal privacy, obliviousness and authenticity notions to distinguish a teaching construction from a proved garbling scheme.' },
      { paper: 'freexor', why: 'The global offset and opposite select-bit invariant explain the labels and zero-cost XOR gates shown here.' },
    ],
    ex3: [
      { paper: 'co15', why: 'The corrected ePrint gives the DH-style OT used by the lab and explicitly withdraws the proceedings version’s UC-security claim.' },
    ],
    ex5: [
      { paper: 'halfgates', why: 'Half Gates reduce an AND gate to two ciphertexts while remaining compatible with Free XOR; the lab compares this cost but does not implement it.' },
      { paper: 'freexor', why: 'The construction is proved in the semi-honest random-oracle setting and depends on a shared offset, which is why cross-run correlations must be scoped carefully.' },
    ],
    challenge: [
      { paper: 'bhr12', why: 'The challenge is an intentional violation of this lab’s one-time encoding contract, not a general attack on fresh garbling.' },
      { paper: 'freexor', why: 'The same two output labels persist across the two misused evaluations, so equality exposes whether AND(a,0) and AND(a,1) are the same logical value.' },
    ],
  },
  labels: {
    ex1: 'Millionaire’s problem',
    ex2: 'One garbled gate',
    ex3: 'Oblivious transfer',
    ex5: 'Security and cost',
    challenge: 'Challenge',
  },
} as const satisfies ReadingData;

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA, {
    exhibitOrder: ['ex1', 'ex2', 'ex3', 'ex5', 'challenge'],
  });
}
