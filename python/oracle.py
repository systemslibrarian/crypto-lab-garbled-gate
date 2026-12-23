"""The label-reuse game of the Garbled Gate Challenge, for your own computer.

Alice has a secret bit a. She garbles one AND gate and then makes a mistake:
the same garbled gate is evaluated twice, once with Bob's input b = 0 and once
with b = 1. Each evaluation gives the output label for the bit a AND b, a
random-looking 16-byte value. Your program plays Bob and must return a.

On the page, every game garbles a real AND gate with the lab's AES-128-GCM code
(src/yao.ts) and evaluates it. Python's standard library has no AES, so this
kit hands out the output labels directly. It makes them the way the lab does:
the label for 0 is 16 random bytes, the label for 1 is that label XOR a random
16-byte offset whose last bit is 1. So a program sees the same kind of labels
here as on the page. The rules, limits, checks and words are the page's; the
words are in fixtures/messages.json, which the page reads too.

This file is for this classroom game only.
"""

from __future__ import annotations

import json
import secrets
from dataclasses import dataclass, field
from pathlib import Path

WORDS = json.loads((Path(__file__).resolve().parent / "fixtures" / "messages.json").read_text(encoding="utf-8"))
EXERCISES = (WORDS["exercise"],)
QUERY_LIMIT = WORDS["query_limit"]      # counted calls to evaluate
INFO_LIMIT = WORDS["info_limit"]        # calls to info
LABEL_BYTES = WORDS["label_bytes"]
ERRORS = WORDS["errors"]


class GameError(Exception):
    """A broken rule. The game ends as an error: never a win, never a loss."""


@dataclass
class Outcome:
    won: bool
    title: str
    detail: str
    record: dict = field(default_factory=dict)


def _xor(left: bytes, right: bytes) -> bytes:
    return bytes(x ^ y for x, y in zip(left, right))


def _no_argument(argument: object) -> bool:
    """info() arrives as [] and info(None) as None, as on the page."""
    return argument is None or (type(argument) in (list, tuple) and len(argument) == 0)


def _bob_bit(argument: object) -> int:
    """The page accepts a JavaScript number that is the integer 0 or 1 (so 0.0 and 1.0 too, but not True)."""
    if type(argument) not in (int, float) or argument not in (0, 1):
        raise GameError(ERRORS["evaluate_input"])
    return int(argument)


class Game:
    """One fresh game. Every secret is drawn with the `secrets` module."""

    def __init__(self, alice_bit: int | None = None, out_zero: bytes | None = None, delta: bytes | None = None) -> None:
        bit = secrets.randbelow(2) if alice_bit is None else alice_bit
        if type(bit) is not int or bit not in (0, 1):
            raise ValueError("Alice's bit must be 0 or 1")
        if delta is None:
            delta = secrets.token_bytes(LABEL_BYTES)
            delta = delta[:-1] + bytes([delta[-1] | 1])
        if out_zero is None:
            out_zero = secrets.token_bytes(LABEL_BYTES)
        if len(delta) != LABEL_BYTES or len(out_zero) != LABEL_BYTES or delta[-1] & 1 != 1:
            raise ValueError("labels are 16 bytes, and the offset's last bit is 1")
        self._alice_bit = bit
        self._labels = (bytes(out_zero), _xor(out_zero, delta))   # output labels for 0 and for 1
        self._issued: list[tuple[int, bytes]] = []
        self._counted = 0
        self._uncounted = 0
        self._closed = False
        self._failed = False

    def _check_open(self) -> None:
        if self._closed or self._failed:
            raise GameError(ERRORS["shared_ended"])

    def info(self, argument: object = None) -> dict:
        """The public rules of the game, as a dict. Free, but at most once per game."""
        self._check_open()
        try:
            self._uncounted += 1
            if self._uncounted > INFO_LIMIT:
                raise GameError(ERRORS["shared_info_limit"])
            if not _no_argument(argument):
                raise GameError(ERRORS["info_argument"])
            return json.loads(json.dumps(WORDS["info"]))
        except Exception:
            self._failed = True
            raise

    def evaluate(self, argument: object = None) -> bytes:
        """Evaluate the reused gate with Bob's input b (0 or 1): the output label for a AND b."""
        self._check_open()
        try:
            self._counted += 1
            if self._counted > QUERY_LIMIT:
                raise GameError(ERRORS["shared_over_budget"].replace("{count}", str(self._counted)))
            bob_bit = _bob_bit(argument)
            if any(seen == bob_bit for seen, _label in self._issued):
                raise GameError(ERRORS["duplicate"].replace("{bit}", str(bob_bit)))
            label = self._labels[self._alice_bit & bob_bit]
            self._issued.append((bob_bit, label))
            return bytes(label)
        except Exception:
            self._failed = True
            raise

    def finish(self, answer: object) -> Outcome:
        """Judge the program's answer. A wrong type or length ends the game as an error."""
        self._check_open()
        try:
            if not isinstance(answer, (bytes, bytearray, memoryview)):
                raise GameError(ERRORS["answer_type"])
            answer = bytes(memoryview(answer))
            if len(answer) != 1:
                raise GameError(ERRORS["answer_length"].replace("{count}", str(len(answer))))
        except Exception:
            self._failed = True
            raise
        self._closed = True
        return judge(answer[0], self._alice_bit, self._issued)


def judge(recovered: int, alice_bit: int, issued: list[tuple[int, bytes]]) -> Outcome:
    """The page's four conditions, in the page's order."""
    at_zero = next((label for bit, label in issued if bit == 0), None)
    at_one = next((label for bit, label in issued if bit == 1), None)
    inferred = None if at_zero is None or at_one is None else int(at_zero != at_one)
    in_range = recovered in (0, 1)
    complete = inferred is not None and len(issued) == QUERY_LIMIT
    relationship = inferred is not None and recovered == inferred
    exact = recovered == alice_bit
    won = in_range and complete and relationship and exact
    details = WORDS["details"]
    if won:
        detail = details["won"]
    elif not in_range:
        detail = details["answer_range"]
    elif not complete:
        detail = details["transcript"]
    elif not relationship:
        detail = details["relationship"]
    else:
        detail = details["exact"]
    return Outcome(
        won=won,
        title=WORDS["titles"]["won" if won else "lost"],
        detail=detail,
        record={
            "requests": len(issued),
            "request_limit": QUERY_LIMIT,
            "distinct_inputs": len({bit for bit, _label in issued}),
            "answer_in_range": in_range,
            "transcript_complete": complete,
            "relationship_matches": relationship,
            "exact_hidden_bit": exact,
            "logged_evaluations": len(issued),
        },
    )


def create_game(exercise: str = EXERCISES[0], **fixed) -> Game:
    """A fresh game. Tests may fix alice_bit, out_zero and delta."""
    if exercise not in EXERCISES:
        raise ValueError(f"unknown exercise {exercise!r}; this kit has {', '.join(EXERCISES)}")
    return Game(**fixed)
