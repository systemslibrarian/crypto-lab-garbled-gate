def recover(oracle) -> bytes:
    # Each call returns a 16-byte output
    # label. Use each input once.
    label_b0 = oracle.evaluate(0)  # b = 0
    label_b1 = oracle.evaluate(1)  # b = 1
    print("b = 0:", label_b0.hex())
    print("b = 1:", label_b1.hex())

    # TODO: use the two labels to find
    # Alice's secret bit a.
    a = 0  # a guess: right half the time

    return bytes([a])  # bytes([0]) or bytes([1])
