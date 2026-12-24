# crypto-lab-garbled-gate

## What It Is

Garbled Gate visualizes the components of Yao-style garbled-circuit protocols: random wire labels, encrypted truth-table rows, evaluator input transfer, local circuit evaluation, and output decoding. The canonical motivating application is Yao's Millionaire's Problem: compare values without revealing the values themselves. This repository is a teaching composition, not a production MPC library or a proved instantiation of the formal schemes it cites.

## When to Use It

- Study two-party computation of boolean functions in the semi-honest model
- Private set intersection, private comparison, secure auctions
- As the Boolean component in mixed-protocol MPC (ABY-style)
- Study why local garbled-circuit evaluation has round complexity independent of circuit depth after setup
- Not practical for very large circuits (millions of gates) without significant optimization and hardware acceleration
- This lab claims no security theorem for its custom composition and does not implement a malicious-security compiler
- This lab implements two-party Yao garbling. For three or more parties, alternatives include secret-sharing protocols such as SPDZ and multiparty garbling such as BMR.
- Do NOT use this as a production MPC library — it is a teaching demo that documents where it simplifies for clarity.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-garbled-gate](https://systemslibrarian.github.io/crypto-lab-garbled-gate/)**

Six interactive exhibits, built to be *watched*, not just read:

1. **The Millionaire's Problem** — the motivating scenario, with a one-click private comparison and a self-check.
2. **Anatomy of one garbled gate** — a visual AND gate with colour-coded 128-bit wire-label chips and four *padlock* rows. Step garble → pick inputs → evaluate → reveal, and watch **point-and-permute** open exactly one row. A "Why only one row?" view trial-decrypts all four so you see three GCM rejections and one success.
3. **Oblivious Transfer** — an honest Chou–Orlandi-style DH trace in the raw ed25519 group; one box opens and the other stays sealed. The implementation notes document the raw-group caveat and the corrected paper's withdrawn UC-security claim.
4. **The full protocol, gate by gate** — a layered SVG comparator circuit you step through gate by gate (buttons or ←/→ arrow keys), with per-gate narration of *how* each gate opens, a **God-view** toggle that reveals the secret bit on every wire (the view Bob never has), and a live meter of garbled bytes / OTs / Free-XOR savings.
5. **Security & cost** — semi-honest model, Free XOR / row reduction / Half Gates, a comparison against secret-sharing MPC and FHE, and a **live label-reuse attack** scoped to this lab's one-time encoding.
6. **In production** — PSI, secure ML inference, sealed-bid auctions, threshold signatures, plus the MPC family tree.

The lab executes real cryptographic operations in the browser (WebCrypto AES-128-GCM, `@noble/curves` ed25519, and the Free-XOR global-offset invariant), but real primitives do not by themselves make this composition production-secure. An **Honest implementation notes** section documents the teaching simplifications.

The final **Challenge** lets students write the label-reuse attack themselves in Python, in the page. Every game garbles a new, real AES-GCM AND gate, wrongly evaluates it twice with the same labels, and asks the program to find Alice's secret bit from the two output labels. A take-home Python kit plays the same game on the student's own computer.

## What Can Go Wrong

- **Reusing this one-time garbled encoding.** The live attack shows that evaluating its AND gate under both evaluator labels leaks the garbler's input. This does not claim that specialized reusable-garbling constructions are impossible.
- **Semi-honest assumption broken.** A malicious garbler can garble the wrong function or feed inconsistent labels; defending against this needs cut-and-choose or authenticated garbling, with real overhead.
- **Weak or broken Oblivious Transfer.** OT is what should stop the evaluator from learning both input labels. This lab's raw ed25519-group trace omits the prime-order handling a production instantiation needs, and the corrected Chou–Orlandi ePrint withdraws the proceedings version's UC-security claim.
- **Selective-failure attacks.** If the garbler can make evaluation succeed or fail depending on the evaluator's private input, the abort itself leaks a bit — a known pitfall that careful protocol design must close.
- **Insufficient wire-label entropy / encryption misuse.** Predictable labels or reused AES keys/nonces in the gate encryption can let an evaluator decrypt rows it should not, collapsing the security of point-and-permute.

## Real-World Usage

- **Private set intersection and contact discovery** use secure two-party computation so parties learn only the intersection, not each other's full sets.
- **Sealed-bid and secure auctions** compute the winner/price without revealing losing bids.
- **Privacy-preserving machine-learning inference** lets a client and a model owner jointly evaluate a model without exposing inputs or weights.
- Production systems require a reviewed protocol, concrete security model, hardened implementation, and deployment-specific leakage analysis; this lab supplies none of those assurances.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original secure-computation paper.** Andrew C. Yao, “Protocols for Secure Computations,” IEEE FOCS, 1982, pp. 160–164. [doi:10.1109/sfcs.1982.38](https://doi.org/10.1109/sfcs.1982.38). Poses the question this lab starts from, how several parties can compute a function of their private inputs without giving those inputs away, and answers it with one-way functions; Exhibit 1’s millionaire comparison is the two-party case.
- **Millionaire’s problem.** Yehuda Lindell and Benny Pinkas, “A Proof of Yao’s Protocol for Secure Two-Party Computation,” IACR ePrint 2004/175. [Official source (no DOI)](https://eprint.iacr.org/2004/175). Millionaire’s problem: The proof states the semi-honest protocol and security claim that the lab illustrates without claiming to instantiate.
- **Millionaire’s problem, One garbled gate, Challenge.** Mihir Bellare, Viet Tung Hoang and Phillip Rogaway, “Foundations of Garbled Circuits,” ACM CCS, 2012, pp. 784–796. [doi:10.1145/2382196.2382279](https://doi.org/10.1145/2382196.2382279). Millionaire’s problem: The formal garbling syntax separates garbling, encoding, evaluation and decoding instead of treating “Yao” as one monolithic algorithm. One garbled gate: Use the formal privacy, obliviousness and authenticity notions to distinguish a teaching construction from a proved garbling scheme. Challenge: The challenge is an intentional violation of this lab’s one-time encoding contract, not a general attack on fresh garbling.
- **One garbled gate, Security and cost, Challenge.** Vladimir Kolesnikov and Thomas Schneider, “Improved Garbled Circuit: Free XOR Gates and Applications,” ICALP, 2008. [doi:10.1007/978-3-540-70583-3_40](https://doi.org/10.1007/978-3-540-70583-3_40). One garbled gate: The global offset and opposite select-bit invariant explain the labels and zero-cost XOR gates shown here. Security and cost: The construction is proved in the semi-honest random-oracle setting and depends on a shared offset, which is why cross-run correlations must be scoped carefully. Challenge: The same two output labels persist across the two misused evaluations, so equality exposes whether AND(a,0) and AND(a,1) are the same logical value.
- **Oblivious transfer.** Tung Chou and Claudio Orlandi, “The Simplest Protocol for Oblivious Transfer,” IACR ePrint 2015/267, corrected version. [Official source (no DOI)](https://eprint.iacr.org/2015/267). Oblivious transfer: The corrected ePrint gives the DH-style OT used by the lab and explicitly withdraws the proceedings version’s UC-security claim.
- **Small-subgroup attacks on Diffie–Hellman protocols.** Cas Cremers and Dennis Jackson, “Prime, Order Please! Revisiting Small Subgroup and Invalid Curve Attacks on Protocols using Diffie-Hellman,” IEEE CSF, 2019. [doi:10.1109/csf.2019.00013](https://doi.org/10.1109/csf.2019.00013). Explains the gap between proofs that assume a prime-order Diffie–Hellman group and implementations that use groups not of prime order, and models the small-subgroup attacks that live in that gap: the reason Exhibit 3’s OT, run in the raw ed25519 group with cofactor 8, claims no security reduction.
- **Security and cost.** Samee Zahur, Mike Rosulek and David Evans, “Two Halves Make a Whole: Reducing Data Transfer in Garbled Circuits Using Half Gates,” EUROCRYPT, 2015, pp. 220–250. [doi:10.1007/978-3-662-46803-6_8](https://doi.org/10.1007/978-3-662-46803-6_8). Security and cost: Half Gates reduce an AND gate to two ciphertexts while remaining compatible with Free XOR; the lab compares this cost but does not implement it.
- **The single-use limit of garbled circuits.** Shafi Goldwasser, Yael Tauman Kalai, Raluca Ada Popa, Vinod Vaikuntanathan and Nickolai Zeldovich, “Reusable Garbled Circuits and Succinct Functional Encryption,” ACM STOC, 2013, pp. 555–564. [doi:10.1145/2488608.2488678](https://doi.org/10.1145/2488608.2488678). Starts from the limitation that the label-reuse attack of Exhibit 5 and the Challenge exploit, that every garbled-circuit construction known at the time offered no security once used on more than one input, and builds reusable garbled circuits from an LWE-based functional encryption scheme.

<!-- END GENERATED FURTHER READING -->

## Challenge: recover Alice's bit from a reused garbled gate

The Challenge panel at the end of the page runs a student's Python program in a separate worker, once per game.

- **What the program receives.** An `oracle` with two methods. `oracle.evaluate(0)` and `oracle.evaluate(1)` evaluate the same garbled AND gate with Bob's input b = 0 and b = 1 and return the 16-byte output label for a AND b, where a is Alice's secret bit. Each input may be used once. `oracle.info()` (free, once) returns the rules as a dict.
- **What it returns.** `def recover(oracle) -> bytes:` returns one byte, `bytes([0])` or `bytes([1])`.
- **How a game is won.** The program made both evaluations and returned a. Every game draws a new random a and garbles a new gate with new labels (crypto randomness), using the lab's own `garbleAndGateDemo` and `evaluateAndGateDemo`. A repeated or third evaluation, any input other than 0 or 1, a second `info()` call, an answer that is not one byte, an error or a game longer than 4 seconds stops the batch and never counts as a win.
- **Predicted results.** The worked attack compares the two labels: a AND 0 = 0, and a AND 1 = a, so the labels are equal exactly when a = 0. It wins every game. A program that ignores the labels and guesses wins with probability 1/2; a program that does not make both evaluations never wins.
- **The kit.** `python/` (downloadable from the panel as `garbled-gate-python-kit.zip`) has the starter, the worked attack, `run_game.py` and its own tests. The student's program runs in a separate Python process that sees only `info` and `evaluate`. The page and the kit read their words from `python/fixtures/messages.json`; `python/fixtures/reuse.json` is one garbled AND gate computed with Python's `cryptography` package, which both test suites reproduce.

## Build & Verify

```bash
npm test                          # 43 unit tests (Vitest); one of them runs the kit's 24 Python tests when python3 is installed
npm run build                     # reading check, type check and production build
npm run test:e2e                  # 24 browser tests (Playwright, Chromium); test:challenge runs the Challenge and reading specs
npm run test:python               # the kit's 24 tests alone
npm run test:challenge-mutations  # 22 deliberate mistakes in the Challenge game, each caught by its own unit test
```

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-garbled-gate
cd crypto-lab-garbled-gate
npm install
npm run dev
```

Challenge-specific checks:

```bash
npm test
npm run test:python
npm run test:challenge
npm run test:challenge-mutations
```

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [OT Gate](https://systemslibrarian.github.io/crypto-lab-ot-gate/)
- [PSI Gate](https://systemslibrarian.github.io/crypto-lab-psi-gate/)
- [Shamir Gate](https://systemslibrarian.github.io/crypto-lab-shamir-gate/)
- [GG20 Wallet](https://systemslibrarian.github.io/crypto-lab-gg20-wallet/)
- [FROST Threshold](https://systemslibrarian.github.io/crypto-lab-frost-threshold/)

<!-- END GENERATED RELATED DEMOS -->

### How the related labs connect to this one

- [crypto-lab-ot-gate](https://systemslibrarian.github.io/crypto-lab-ot-gate/) — Chou-Orlandi Oblivious Transfer, the primitive that exchanges input labels here.
- [crypto-lab-gg20-wallet](https://systemslibrarian.github.io/crypto-lab-gg20-wallet/) — threshold ECDSA, MPC applied to signing.
- [crypto-lab-frost-threshold](https://systemslibrarian.github.io/crypto-lab-frost-threshold/) — threshold Schnorr signing, another MPC protocol.
- [crypto-lab-shamir-gate](https://systemslibrarian.github.io/crypto-lab-shamir-gate/) — secret sharing, the alternative MPC foundation compared in Exhibit 5.
- [crypto-lab-psi-gate](https://systemslibrarian.github.io/crypto-lab-psi-gate/) — private set intersection, a headline garbled-circuit application.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
