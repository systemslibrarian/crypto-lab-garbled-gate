"""Standard-library model of the Garbled Gate label-reuse contract.

The browser is the cryptographic implementation: each answer evaluates one
real WebCrypto AES-GCM garbled AND gate. This kit mirrors its interface,
budgets, equality relation, and checker for local development; it is not a
production garbling implementation.
"""

from __future__ import annotations

import secrets

QUERY_LIMIT = 2
INFO_LIMIT = 1
LABEL_BYTES = 16


class Oracle:
    """One fresh misuse game. Construct a new instance for every trial."""

    def __init__(self, alice_bit: int | None = None) -> None:
        hidden = secrets.randbelow(2) if alice_bit is None else alice_bit
        if isinstance(hidden, bool) or hidden not in (0, 1):
            raise ValueError("Alice's hidden bit must be 0 or 1")
        self._alice_bit = hidden
        self._zero_label = secrets.token_bytes(LABEL_BYTES)
        self._one_label = secrets.token_bytes(LABEL_BYTES)
        while self._one_label == self._zero_label:
            self._one_label = secrets.token_bytes(LABEL_BYTES)
        self._info_calls = 0
        self._query_calls = 0
        self._ended = False
        self._issued: list[tuple[int, bytes]] = []

    def _ensure_live(self) -> None:
        if self._ended:
            raise RuntimeError("This game has ended after an oracle error")

    def info(self) -> dict[str, object]:
        self._ensure_live()
        self._info_calls += 1
        if self._info_calls > INFO_LIMIT:
            self._ended = True
            raise RuntimeError("This game allows info at most once")
        return {
            "valid_inputs": [0, 1],
            "query_limit": QUERY_LIMIT,
            "distinct_inputs_required": True,
            "result_encoding": "return exactly one byte: 0x00 or 0x01",
        }

    def evaluate(self, bob_bit: object) -> bytes:
        self._ensure_live()
        self._query_calls += 1
        if self._query_calls > QUERY_LIMIT:
            self._ended = True
            raise RuntimeError(f"Over budget: this game allows {QUERY_LIMIT} evaluations")
        if isinstance(bob_bit, bool) or not isinstance(bob_bit, int) or bob_bit not in (0, 1):
            self._ended = True
            raise TypeError("oracle.evaluate(b) requires the integer 0 or 1")
        if any(seen == bob_bit for seen, _label in self._issued):
            self._ended = True
            raise RuntimeError(f"oracle.evaluate({bob_bit}) is a duplicate")
        output_bit = self._alice_bit & bob_bit
        label = self._one_label if output_bit else self._zero_label
        self._issued.append((bob_bit, label))
        return label

    def judge(self, answer: bytes) -> tuple[bool, dict[str, int | bool]]:
        if not isinstance(answer, bytes) or len(answer) != 1:
            raise TypeError("recover must return exactly one byte")
        recovered = answer[0]
        at_zero = next((label for bit, label in self._issued if bit == 0), None)
        at_one = next((label for bit, label in self._issued if bit == 1), None)
        inferred = None if at_zero is None or at_one is None else int(at_zero != at_one)
        in_range = recovered in (0, 1)
        complete = inferred is not None and len(self._issued) == QUERY_LIMIT
        relationship = inferred is not None and recovered == inferred
        exact = recovered == self._alice_bit
        return in_range and complete and relationship and exact, {
            "requests": len(self._issued),
            "request_limit": QUERY_LIMIT,
            "answer_in_range": in_range,
            "transcript_complete": complete,
            "relationship_matches": relationship,
            "exact_hidden_bit": exact,
        }
