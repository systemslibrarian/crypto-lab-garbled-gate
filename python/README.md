# Garbled Gate Challenge: the Python kit

The same game as the Challenge on the Garbled Gate page, on your own computer.
You need Python 3.10 or newer and nothing else.

## Start here

```sh
python3 run_game.py starters/recover.py                    # the starter: it guesses
python3 run_game.py solutions/label_equality.py --trials 20  # the worked attack
python3 -m unittest discover -s tests                      # the kit's own tests
```

Run these commands in this folder. Write your program in a new file, for example
`my_attack.py`, and run `python3 run_game.py my_attack.py`.

## The game

Alice has a secret bit a. She garbles one AND gate with it: every wire gets two
random 16-byte labels, one for the bit 0 and one for the bit 1, and the gate's
rows are encrypted. A garbled gate like this is meant for one evaluation only.
In this game Alice makes a mistake: the same garbled gate, with the same labels,
is evaluated twice, once with Bob's input b = 0 and once with b = 1. Each
evaluation gives the output label for the bit a AND b. You never see a, and
nothing tells you which bit an output label stands for.

Your program plays Bob and must find a.

- Write `def recover(oracle) -> bytes:`.
- `oracle.evaluate(0)` and `oracle.evaluate(1)` each return the 16-byte output label
  (as `bytes`). Call each one once.
- `oracle.info()` is optional and free, once per game. It returns the rules as a dict.
- Return one byte: `bytes([0])` if a = 0, or `bytes([1])` if a = 1.

## How a game is won

You win when your program made both evaluations and the byte it returns is a.
Every game has a new garbled gate, new random labels and a new random a, drawn
with Python's `secrets` module. A program that ignores the labels and guesses
wins with probability 1/2.

These end the game and the whole batch as an error, never as a win or a loss,
even when your program catches the error:

- `evaluate` with anything other than the integer 0 or 1 (`True` is refused);
- `evaluate` with an input that was already used, or a third call to `evaluate`;
- `info` with an argument, or a second call to `info`;
- an answer that is not bytes (a bytearray is fine), or not exactly 1 byte long;
- a game that takes longer than 4 seconds, or a program that raises an error.

The page and this kit use the same words for every result and refusal. They are
in `fixtures/messages.json`, which the page reads too.

Before you run, predict: a AND 0 is 0 for both values of a. What is a AND 1? So,
in which case are the two output labels the same?

## What is in the kit

- `starters/recover.py`: the page's starter. It makes both evaluations, prints
  the labels and guesses. Start from it.
- `solutions/label_equality.py`: the page's worked attack. Try the Challenge
  yourself before you open it.
- `run_game.py`: plays fresh games and counts the wins. As on the page, your
  program runs in a separate Python process. It gets an `oracle` with `info` and
  `evaluate` and nothing else; Alice's bit and the labels stay in the
  `run_game.py` process.
- `oracle.py`: the game itself. On the page, every game garbles a real AND gate
  with the lab's AES-128-GCM code. Python's standard library has no AES, so this
  kit hands out the output labels directly, made the way the lab makes them: the
  label for 0 is 16 random bytes, and the label for 1 is that label XOR a random
  16-byte offset whose last bit is 1. A program sees the same kind of labels here
  as on the page.
- `labkit/helpers.py`: the helpers that the page gives every program
  (`hex`, `xor`, `blocks`, `concat`, `equal`, `complement`, `fill`).
- `fixtures/reuse.json`: one garbled AND gate in the lab's format, computed with
  another tool (Python's `cryptography` package). The page's tests evaluate it
  with the lab's own code, and the kit's tests check the same output labels.
- `tests/test_kit.py`: the kit's tests.
