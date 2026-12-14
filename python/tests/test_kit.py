import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from oracle import Oracle
from solutions.label_equality import recover


class GarbledGateKitTests(unittest.TestCase):
    def test_solution_recovers_both_hidden_bits(self) -> None:
        for hidden in (0, 1):
            oracle = Oracle(hidden)
            won, record = oracle.judge(recover(oracle))
            self.assertTrue(won)
            self.assertEqual(record["requests"], 2)
            self.assertTrue(record["relationship_matches"])

    def test_shared_fixture_encodes_the_equality_rule(self) -> None:
        fixture = json.loads(
            (ROOT / "fixtures" / "reuse.json").read_text(encoding="utf-8")
        )
        zero_labels = [bytes(row["output_label"]) for row in fixture["hidden_zero"]]
        one_labels = [bytes(row["output_label"]) for row in fixture["hidden_one"]]
        self.assertEqual(zero_labels[0], zero_labels[1])
        self.assertNotEqual(one_labels[0], one_labels[1])

    def test_no_query_control_fails_even_when_its_guess_is_right(self) -> None:
        won, record = Oracle(0).judge(bytes([0]))
        self.assertFalse(won)
        self.assertFalse(record["transcript_complete"])

    def test_invalid_and_duplicate_calls_end_the_game(self) -> None:
        invalid = Oracle(0)
        with self.assertRaises(TypeError):
            invalid.evaluate(2)
        with self.assertRaises(RuntimeError):
            invalid.evaluate(0)

        duplicate = Oracle(0)
        duplicate.evaluate(0)
        with self.assertRaises(RuntimeError):
            duplicate.evaluate(0)

    def test_answer_schema_is_exact(self) -> None:
        with self.assertRaises(TypeError):
            Oracle(0).judge(bytes([0, 1]))
        with self.assertRaises(TypeError):
            Oracle(0).judge([0])  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
