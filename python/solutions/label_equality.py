def recover(oracle) -> bytes:
    # b = 0: a AND 0 = 0 for any a,
    # so this is the label for 0.
    label_b0 = oracle.evaluate(0)

    # b = 1: a AND 1 = a,
    # so this is the label for a.
    label_b1 = oracle.evaluate(1)

    # Same label: a AND 1 = 0, so a = 0.
    # Different label: a = 1.
    a = 0 if label_b0 == label_b1 else 1
    return bytes([a])
