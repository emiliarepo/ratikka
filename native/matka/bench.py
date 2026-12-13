"""Measure the same recorded poses with three cell residency policies."""
from check import run


def compare(direction, start):
    args = ["--route", f"12-{direction}"]
    for name, options, modes in [
        ("tour", ["--tour", "--frames", 1440], ["stream", "sync"]),
        ("city", ["--step", .125, "--metres", start, "--frames", 720],
         ["stream", "warm", "sync"]),
    ]:
        poses = None
        for mode in modes:
            rows, _ = run(f"{name}-{direction}-{mode}", *args, *options, "--cache", mode)
            current = [r[:3] for r in rows]
            if poses is not None:
                assert poses == current
            poses = current
            if mode == "warm":
                assert not any(row[3] or row[4] for row in rows)
            else:
                assert any(row[3] for row in rows)


if __name__ == "__main__":
    compare(0, 98)
    compare(1, 6800)
