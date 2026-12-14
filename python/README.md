# Garbled Gate label-reuse recovery kit

Implement `recover(oracle) -> bytes`. Call `oracle.info()` at most once,
evaluate the reused gate with both distinct Bob inputs, and return Alice's
recovered bit as exactly one byte (`00` or `01`).

The browser challenge evaluates one fresh, real WebCrypto AES-128-GCM garbled
AND gate twice with the same labels. This downloadable standard-library model
mirrors its interface, budgets, equality relation, and checker; it is not a
production garbling implementation.

Run the starter, worked solution, and tests from this directory:

```sh
python3 run_game.py starters/recover.py --trials 10
python3 run_game.py solutions/label_equality.py --trials 10
python3 -m unittest discover -s tests
```
