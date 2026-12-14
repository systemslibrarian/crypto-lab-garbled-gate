def recover(oracle) -> bytes:
    oracle.info()
    output_when_bob_is_zero = oracle.evaluate(0)
    output_when_bob_is_one = oracle.evaluate(1)
    alice_bit = int(output_when_bob_is_zero != output_when_bob_is_one)
    return bytes([alice_bit])
