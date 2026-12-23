"""Tests of the take-home kit: the same game, rules, refusals and results as the page.

Run them from the python folder with:  python3 -m unittest discover -s tests
"""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import oracle  # noqa: E402
import run_game  # noqa: E402
from oracle import EXERCISES, Game, GameError, create_game, judge  # noqa: E402

WORDS = json.loads((ROOT / "fixtures" / "messages.json").read_text(encoding="utf-8"))
FIXTURE = json.loads((ROOT / "fixtures" / "reuse.json").read_text(encoding="utf-8"))
SOLUTION = (ROOT / "solutions" / "label_equality.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "recover.py").read_text(encoding="utf-8")
ERRORS = WORDS["errors"]
DETAILS = WORDS["details"]


def fixture_game(alice_bit):
    gate = FIXTURE["gate"]
    return Game(alice_bit, out_zero=bytes.fromhex(gate["wireOut"]["zero"]), delta=bytes.fromhex(gate["delta"]))


def solve(game):
    """The worked attack, played directly on a game object."""
    at_zero = game.evaluate(0)
    at_one = game.evaluate(1)
    return game.finish(bytes([0 if at_zero == at_one else 1]))


def program(body):
    return "def recover(oracle) -> bytes:\n" + "".join(f"    {line}\n" for line in body.splitlines())


def play(source, game, time_limit=run_game.TIME_LIMIT):
    with run_game.Runner(source, time_limit) as runner:
        return runner.play(game)


def stopped(source, game, time_limit=run_game.TIME_LIMIT):
    try:
        play(source, game, time_limit)
    except run_game.GameStopped as stop:
        return str(stop)
    raise AssertionError("the game should have stopped")


class Contract(unittest.TestCase):
    def test_constants_match_the_page(self):
        self.assertEqual(EXERCISES, ("garbled-gate-label-reuse",))
        self.assertEqual((oracle.QUERY_LIMIT, oracle.INFO_LIMIT, oracle.LABEL_BYTES), (2, 1, 16))
        self.assertEqual(run_game.TIME_LIMIT, 4.0)

    def test_info_is_the_public_rules_only(self):
        for argument in (None, [], ()):
            info = create_game(alice_bit=1).info(argument)
            self.assertEqual(info, WORDS["info"])
            self.assertEqual(sorted(info), ["distinct_inputs_required", "query_limit", "result_encoding", "valid_inputs"])

    def test_fixture_gate_gives_the_fixture_labels(self):
        for bit, expected in ((0, FIXTURE["hidden_zero"]), (1, FIXTURE["hidden_one"])):
            game = fixture_game(bit)
            for row in expected:
                self.assertEqual(game.evaluate(row["bob_bit"]), bytes(row["output_label"]))
        self.assertEqual(bytes(FIXTURE["hidden_zero"][0]["output_label"]), bytes(FIXTURE["hidden_zero"][1]["output_label"]))
        self.assertNotEqual(bytes(FIXTURE["hidden_one"][0]["output_label"]), bytes(FIXTURE["hidden_one"][1]["output_label"]))

    def test_labels_have_the_page_shape(self):
        # The lab's labels for 0 and 1 differ by an offset whose last bit is 1.
        for _ in range(32):
            game = create_game(alice_bit=1)
            zero, one = game.evaluate(0), game.evaluate(1)
            self.assertEqual(len(zero), 16)
            self.assertEqual((zero[-1] ^ one[-1]) & 1, 1)

    def test_fresh_bit_and_labels_for_every_game(self):
        bits, labels = set(), set()
        for _ in range(64):
            game = create_game()
            bits.add(game._alice_bit)
            labels.add(game.evaluate(0))
        # A fair coin shows one value in 64 games only with probability 2^-63.
        self.assertEqual(bits, {0, 1})
        self.assertEqual(len(labels), 64)


class WinRule(unittest.TestCase):
    def test_solution_recovers_both_hidden_bits(self):
        for bit in (0, 1):
            outcome = solve(create_game(alice_bit=bit))
            self.assertTrue(outcome.won)
            self.assertEqual(outcome.title, WORDS["titles"]["won"])
            self.assertEqual(outcome.detail, DETAILS["won"])
            self.assertEqual(outcome.record["requests"], 2)
            self.assertTrue(outcome.record["relationship_matches"])

    def test_no_query_control_fails_even_when_its_guess_is_right(self):
        outcome = create_game(alice_bit=0).finish(bytes([0]))
        self.assertFalse(outcome.won)
        self.assertEqual(outcome.detail, DETAILS["transcript"])
        self.assertFalse(outcome.record["transcript_complete"])

    def test_guess_that_ignores_the_labels_wins_only_by_luck(self):
        for bit in (0, 1):
            game = create_game(alice_bit=bit)
            game.evaluate(0)
            game.evaluate(1)
            self.assertEqual(game.finish(bytes([0])).won, bit == 0)

    def test_each_condition_on_its_own(self):
        same = [(row["bob_bit"], bytes(row["output_label"])) for row in FIXTURE["hidden_zero"]]
        different = [(row["bob_bit"], bytes(row["output_label"])) for row in FIXTURE["hidden_one"]]
        self.assertTrue(judge(0, 0, same).won)
        self.assertTrue(judge(1, 1, different).won)
        out_of_range = judge(2, 0, same)
        self.assertEqual((out_of_range.won, out_of_range.record["answer_in_range"], out_of_range.detail), (False, False, DETAILS["answer_range"]))
        one_call = judge(0, 0, same[:1])
        self.assertEqual((one_call.won, one_call.record["transcript_complete"], one_call.detail), (False, False, DETAILS["transcript"]))
        three_calls = judge(1, 1, [different[1], *different])
        self.assertEqual((three_calls.won, three_calls.record["transcript_complete"], three_calls.record["exact_hidden_bit"]), (False, False, True))
        wrong = judge(1, 0, same)
        self.assertEqual((wrong.won, wrong.record["relationship_matches"], wrong.detail), (False, False, DETAILS["relationship"]))
        inconsistent = judge(0, 1, same)
        self.assertEqual((inconsistent.won, inconsistent.record["relationship_matches"], inconsistent.detail), (False, True, DETAILS["exact"]))
        right_bit_wrong_relation = judge(0, 0, different)
        self.assertEqual((right_bit_wrong_relation.won, right_bit_wrong_relation.record["relationship_matches"]), (False, False))

    def test_record_counts_the_evaluations(self):
        game = create_game(alice_bit=1)
        game.evaluate(1)
        record = game.finish(bytes([1])).record
        self.assertEqual(record, {
            "requests": 1, "request_limit": 2, "distinct_inputs": 1, "answer_in_range": True,
            "transcript_complete": False, "relationship_matches": False, "exact_hidden_bit": True, "logged_evaluations": 1,
        })


class Refusals(unittest.TestCase):
    def assertRefused(self, call, message):
        with self.assertRaises(GameError) as caught:
            call()
        self.assertEqual(str(caught.exception), message)

    def test_evaluate_needs_the_integer_0_or_1(self):
        for bad in (2, -1, 0.5, True, False, "0", [0], [], None, b"\x00", {"b": 0}):
            game = create_game(alice_bit=0)
            self.assertRefused(lambda: game.evaluate(bad), ERRORS["evaluate_input"])
        # The page receives a JavaScript number, so 0.0 and 1.0 are the integers 0 and 1 there.
        game = create_game(alice_bit=1)
        self.assertNotEqual(game.evaluate(0.0), game.evaluate(1.0))

    def test_duplicate_over_budget_and_ended(self):
        game = create_game(alice_bit=0)
        game.evaluate(0)
        self.assertRefused(lambda: game.evaluate(0), ERRORS["duplicate"].replace("{bit}", "0"))
        self.assertRefused(lambda: game.evaluate(1), ERRORS["shared_ended"])

        over = create_game(alice_bit=0)
        over.evaluate(0)
        over.evaluate(1)
        self.assertRefused(lambda: over.evaluate(1), ERRORS["shared_over_budget"].replace("{count}", "3"))

        broken = create_game(alice_bit=0)
        self.assertRefused(lambda: broken.evaluate(7), ERRORS["evaluate_input"])
        self.assertRefused(lambda: broken.finish(bytes([0])), ERRORS["shared_ended"])

    def test_info_limit_and_argument(self):
        game = create_game(alice_bit=0)
        game.info()
        self.assertRefused(game.info, ERRORS["shared_info_limit"])
        for bad in (0, [0], "x", b""):
            fresh = create_game(alice_bit=0)
            self.assertRefused(lambda: fresh.info(bad), ERRORS["info_argument"])

    def test_answer_type_and_length(self):
        for bad in (0, 1, [0], "0", None, True, {"a": 0}):
            game = create_game(alice_bit=0)
            self.assertRefused(lambda: game.finish(bad), ERRORS["answer_type"])
        for size in (0, 2):
            game = create_game(alice_bit=0)
            self.assertRefused(lambda: game.finish(bytes(size)), ERRORS["answer_length"].replace("{count}", str(size)))

    def test_byte_like_answers_are_judged_by_their_content(self):
        class Sneaky(bytes):
            def __getitem__(self, index):
                return 0

        for answer in (bytearray([1]), memoryview(bytes([1])), Sneaky(bytes([1]))):
            game = create_game(alice_bit=0)
            game.evaluate(0)
            game.evaluate(1)
            self.assertFalse(game.finish(answer).won)

    def test_game_closes_after_its_answer(self):
        game = create_game(alice_bit=0)
        solve(game)
        self.assertRefused(lambda: game.evaluate(0), ERRORS["shared_ended"])


class Runner(unittest.TestCase):
    """The separate-process runner: the page's isolation, conversions and limits."""

    def test_solution_wins_and_starter_guesses(self):
        for bit in (0, 1):
            self.assertTrue(play(SOLUTION, create_game(alice_bit=bit)).won)
        self.assertEqual([play(STARTER, create_game(alice_bit=bit)).won for bit in (0, 1)], [True, False])

    def test_program_sees_only_info_and_evaluate(self):
        source = program("print(dir(oracle))\noracle.evaluate(0)\noracle.evaluate(1)\nreturn bytes([oracle._alice_bit])")
        self.assertIn("The oracle has no method '_alice_bit'", stopped(source, create_game(alice_bit=1)))
        source = program("oracle.evaluate = None\nreturn bytes([0])")
        self.assertIn("The oracle is read-only.", stopped(source, create_game(alice_bit=1)))

    def test_game_is_not_in_the_program_process(self):
        source = program(
            "import gc, sys\n"
            "oracle.evaluate(0)\noracle.evaluate(1)\n"
            "games = [o for o in gc.get_objects() if type(o).__name__ in ('Game', 'Runner')\n"
            "         or (isinstance(o, dict) and isinstance(o.get('_alice_bit'), int) and isinstance(o.get('_labels'), tuple))]\n"
            "frames, f = [], sys._getframe()\n"
            "while f:\n"
            "    frames += [v for v in f.f_locals.values() if type(v).__name__ == 'Game']\n"
            "    f = f.f_back\n"
            "return bytes([2 if games or frames else 0])"
        )
        for bit in (0, 1):
            outcome = play(source, create_game(alice_bit=bit))
            self.assertTrue(outcome.record["answer_in_range"])
        # The same search finds a game made in its own process: it would see one if it were there.
        scope = {}
        exec(source.replace("def recover(oracle)", "def search(oracle)"), scope)
        local = create_game(alice_bit=0)

        class Direct:
            evaluate = staticmethod(lambda bit: bytes(16))

        self.assertEqual(scope["search"](Direct()), bytes([2]))
        del local

    def test_first_broken_rule_ends_the_batch_even_when_caught(self):
        source = program("try:\n    oracle.evaluate(2)\nexcept Exception:\n    pass\na = oracle.evaluate(0)\nb = oracle.evaluate(1)\nreturn bytes([int(a != b)])")
        self.assertEqual(stopped(source, create_game(alice_bit=1)), ERRORS["evaluate_input"])
        source = program("oracle.info()\ntry:\n    oracle.info()\nexcept Exception:\n    pass\nreturn bytes([0])")
        self.assertEqual(stopped(source, create_game(alice_bit=0)), ERRORS["shared_info_limit"])
        # An error raised in the program's own process (a number too large to send) counts too.
        source = program("try:\n    oracle.evaluate(2**60)\nexcept Exception:\n    pass\na = oracle.evaluate(0)\nb = oracle.evaluate(1)\nreturn bytes([int(a != b)])")
        self.assertIn("too large to send", stopped(source, create_game(alice_bit=1)))

    def test_conversions_match_the_page(self):
        floats = program("a = oracle.evaluate(0.0)\nb = oracle.evaluate(1.0)\nreturn bytearray([int(a != b)])")
        self.assertTrue(play(floats, create_game(alice_bit=1)).won)
        sneaky = (
            "class Any:\n    def __eq__(self, other): return True\n    def __hash__(self): return 0\n"
            "class Sneaky(bytes):\n    def __getitem__(self, i): return Any()\n"
            + program("oracle.evaluate(0)\noracle.evaluate(1)\nreturn Sneaky(bytes([0]))")
        )
        self.assertFalse(play(sneaky, create_game(alice_bit=1)).won)
        self.assertEqual(stopped(program("return 1"), create_game(alice_bit=1)), ERRORS["answer_type"])
        self.assertEqual(stopped(program("return bytes([0, 1])"), create_game(alice_bit=1)), ERRORS["answer_length"].replace("{count}", "2"))
        self.assertEqual(stopped(program("oracle.evaluate(True)\nreturn bytes([0])"), create_game(alice_bit=1)), ERRORS["evaluate_input"])
        self.assertEqual(stopped(program("oracle.evaluate()\nreturn bytes([0])"), create_game(alice_bit=1)), ERRORS["evaluate_input"])
        self.assertIn("too large to send", stopped(program("oracle.evaluate(2**60)\nreturn bytes([0])"), create_game(alice_bit=1)))
        self.assertIn("without returning anything", stopped(program("oracle.evaluate(0)"), create_game(alice_bit=1)))

    def test_async_program_must_await(self):
        source = "async def recover(oracle) -> bytes:\n    a = await oracle.evaluate(0)\n    b = await oracle.evaluate(1)\n    return bytes([int(a != b)])\n"
        self.assertTrue(play(source, create_game(alice_bit=1)).won)
        lazy = "async def recover(oracle) -> bytes:\n    oracle.evaluate(0)\n    return bytes([0])\n"
        self.assertIn("Await every oracle call", stopped(lazy, create_game(alice_bit=1)))

    def test_time_limit(self):
        self.assertIn("took longer than 0.5 seconds", stopped(program("import time\ntime.sleep(3)\nreturn bytes([0])"), create_game(alice_bit=0), 0.5))

    def test_run_game_as_a_command(self):
        def run(*arguments):
            return subprocess.run([sys.executable, str(ROOT / "run_game.py"), *arguments], cwd=ROOT, capture_output=True, text=True, timeout=120)

        done = run("solutions/label_equality.py", "--trials", "10")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("10/10 wins", done.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text(program("oracle.info()\noracle.info()\nreturn bytes([0])"), encoding="utf-8")
            failed = run(str(cheat), "--trials", "5")
        self.assertEqual(failed.returncode, 1)
        self.assertIn(ERRORS["shared_info_limit"], failed.stdout)
        self.assertIn("0 games were completed", failed.stdout)


if __name__ == "__main__":
    unittest.main()
