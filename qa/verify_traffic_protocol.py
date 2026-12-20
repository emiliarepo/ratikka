"""Check bounded traffic progress under fixed dependencies and clear downstream paths.

One step is one enabled actor clearing a stage, not a simulation tick.
Run with Python 3.11+ from the repository root.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from itertools import product
import json


@dataclass(frozen=True)
class Wait:
    reason: str
    independent_limit: int
    exit: int = 0


def winner(cycle: tuple[Wait, ...], *, exit_only=False) -> int | None:
    """breakExitCycles on a single closed chain, in movement priority order."""
    if exit_only and any(w.reason != 'exit' for w in cycle):
        return None
    return next((i for i, w in enumerate(cycle)
                 if w.reason == 'exit' and w.independent_limit > max(2, w.exit)), None)


def cycles(max_n=4):
    # Each actor waits on its successor. Request order sets priority, not actor ID.
    waits = (Wait('body', 1), Wait('capacity', 0), Wait('exit', 10),
             Wait('exit', 2), Wait('exit', 4, 4), Wait('exit', 5, 4))
    for n in range(2, max_n + 1):
        yield from product(waits, repeat=n)


def check_mixed_wait_cycles(*, exit_only=False) -> list[dict]:
    failures = []
    for cycle in cycles():
        eligible = [i for i, w in enumerate(cycle)
                    if w.reason == 'exit' and w.independent_limit > 2 and w.independent_limit > w.exit]
        released = winner(cycle, exit_only=exit_only)
        if released != (eligible[0] if eligible else None):
            failures.append({'cycle': [asdict(w) for w in cycle], 'released': released})
    return failures


def stalled_schedule(blockers: dict[str, str | None], bound: int) -> dict | None:
    """Search every order of enabled moves. A move removes one dependency."""
    pending = [(set(blockers), [])]
    while pending:
        waiting, trace = pending.pop()
        if not waiting:
            continue
        enabled = [move for move in blockers if move in waiting and blockers[move] not in waiting]
        if not enabled or len(trace) >= bound:
            return {'waiting': sorted(waiting), 'trace': trace,
                    'failure': 'bound' if enabled else 'deadlock'}
        for move in enabled:
            pending.append((waiting - {move}, trace + [move]))
    return None


def check_ring_protocol(*, break_cycles=True, bound=4) -> list[dict]:
    """planPair holds the occupant. admit denies the entrant at the gate.

    Assume the occupant has a clear sampled prefix, no crossing and no other
    constraint. A bystander is in near but outside both paths. After tail
    clearance, either vehicle can advance until both have left.
    """
    failures = []
    for entrant, occupant, bystanders in product(('cycle', 'car'), ('cycle', 'car'), (0, 1)):
        prefix = entrant == occupant == 'cycle' and not bystanders
        # The denied entrant has a capacity edge. The pair forecast is an
        # exit edge even for cars, which never receive a cyclist prefix.
        released = prefix or (break_cycles and winner((Wait('capacity', 0), Wait('exit', 10))) == 1)
        failure = stalled_schedule({
            'tail_clear': None if released else 'enter',
            'enter': 'tail_clear',
            'entrant_exit': 'enter',
            'occupant_exit': 'tail_clear',
        }, bound)
        if failure:
            failures.append({'entrant': entrant, 'occupant': occupant, 'bystanders': bystanders, **failure})
    return failures


def check_three_way_exit_yield(*, break_cycle=True, bound=3) -> list[dict]:
    """Each stopped approach yields to its successor until that successor clears."""
    blockers: dict[str, str | None] = {'A': 'B', 'B': 'C', 'C': 'A'}
    if break_cycle:
        released = winner((Wait('exit', 10),) * 3)
        if released is not None:
            blockers[tuple(blockers)[released]] = None
    failure = stalled_schedule(blockers, bound)
    return [failure] if failure else []


def check_tram_road_protocol(*, exempt_claimed_stopped_tram=True, bound=3) -> list[dict]:
    """opposed: B drains T1, T2 waits for T1, both trams stopped with doors shut."""
    failures = []
    for claim in (False, True):
        room = .1
        exempt = not claim or (exempt_claimed_stopped_tram and room <= .1)
        failure = stalled_schedule({'B': None if exempt else 'T2', 'T1': 'B', 'T2': 'T1'}, bound)
        if failure:
            failures.append({'t2_claim': claim, **failure})
    return failures


@dataclass(frozen=True)
class Turn:
    first: int = 2
    limit: int = 10
    opposed: bool = True
    stopped: bool = True
    shared: bool = True
    rail_overlap: bool = True
    crossing: bool = False
    exit: int = 0

    def reservation(self) -> int | None:
        if self.crossing or self.exit or self.limit <= 2:
            return None
        if self.opposed and self.stopped and self.shared and self.rail_overlap and 0 < self.first <= self.limit:
            return self.first
        return None


def check_shared_turn(*, protect=True, bound=3) -> list[dict]:
    """The approach can occupy the turn if its grant reaches the first conflict."""
    failures = []
    for first in range(1, 9):
        turn = Turn(first)
        limit = (turn.reservation() if protect else None) or turn.limit
        grant = max(0, limit - 2)
        if grant >= first:
            failures.append({'first': first, 'grant': grant, 'failure': 'turn obstructed'})
            continue
        failure = stalled_schedule({'tram': None, 'turn': 'tram', 'approach': 'turn'}, bound)
        if failure:
            failures.append({'first': first, **failure})
    return failures


def main() -> int:
    current = {
        'shared_turn': check_shared_turn(),
        'ring': check_ring_protocol(),
        'three_way': check_three_way_exit_yield(),
        'cycle_release': check_mixed_wait_cycles(),
        'tram_road': check_tram_road_protocol(),
    }
    mutations = {
        'unprotected_turn': check_shared_turn(protect=False),
        'ring_without_cycle_breaker': check_ring_protocol(break_cycles=False),
        'three_way_without_cycle_breaker': check_three_way_exit_yield(break_cycle=False),
        'exit_only_traversal': check_mixed_wait_cycles(exit_only=True),
        'claimed_stalled_tram_blocks': check_tram_road_protocol(exempt_claimed_stopped_tram=False),
    }
    decisions = [winner(cycle) for cycle in cycles()]
    report = {
        'cycles_checked': len(decisions),
        'cycles_with_no_eligible_exit': decisions.count(None),
        'current_failures': current,
        'mutation_witnesses': {
            name: {'count': len(rows), 'first': rows[0] if rows else None}
            for name, rows in mutations.items()
        },
    }
    print(json.dumps(report, indent=2))
    return int(any(current.values()) or not all(mutations.values()))


if __name__ == '__main__':
    raise SystemExit(main())
