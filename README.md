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

The final **Challenge** runs student-written Python in the shared isolated runner. Each trial creates one fresh, real AES-GCM garbled AND gate, deliberately evaluates it twice with the same labels, and asks the program to recover Alice's bit from output-label equality. The downloadable Python kit mirrors the interface and fail-closed checker.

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

## Primary reading

- Yehuda Lindell and Benny Pinkas, [A Proof of Yao’s Protocol for Secure Two-Party Computation](https://eprint.iacr.org/2004/175), IACR ePrint 2004/175.
- Mihir Bellare, Viet Tung Hoang and Phillip Rogaway, [Foundations of Garbled Circuits](https://doi.org/10.1145/2382196.2382279), CCS 2012.
- Vladimir Kolesnikov and Thomas Schneider, [Improved Garbled Circuit: Free XOR Gates and Applications](https://doi.org/10.1007/978-3-540-70583-3_40), ICALP 2008.
- Samee Zahur, Mike Rosulek and David Evans, [Two Halves Make a Whole](https://doi.org/10.1007/978-3-662-46803-6_8), EUROCRYPT 2015.
- Tung Chou and Claudio Orlandi, [The Simplest Protocol for Oblivious Transfer](https://eprint.iacr.org/2015/267), corrected ePrint 2015/267.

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

- [crypto-lab-ot-gate](https://systemslibrarian.github.io/crypto-lab-ot-gate/) — Chou-Orlandi Oblivious Transfer, the primitive that exchanges input labels here.
- [crypto-lab-gg20-wallet](https://systemslibrarian.github.io/crypto-lab-gg20-wallet/) — threshold ECDSA, MPC applied to signing.
- [crypto-lab-frost-threshold](https://systemslibrarian.github.io/crypto-lab-frost-threshold/) — threshold Schnorr signing, another MPC protocol.
- [crypto-lab-shamir-gate](https://systemslibrarian.github.io/crypto-lab-shamir-gate/) — secret sharing, the alternative MPC foundation compared in Exhibit 5.
- [crypto-lab-psi-gate](https://systemslibrarian.github.io/crypto-lab-psi-gate/) — private set intersection, a headline garbled-circuit application.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
