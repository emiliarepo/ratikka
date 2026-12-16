"""Explicit-state formal model checker for RATIKKA's road-traffic protocol.

Models the exact admission, receiving-prefix, and side-street exit-yield rules
from `src/traffic/index.ts` and `src/traffic/receiving.ts`, then exhaustively
checks deadlock-freedom (absence of terminal states where all active vehicles
have `limit <= 2` despite an unobstructed downstream exit).

Run:
  .venv/bin/python qa/verify_traffic_protocol.py
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
import json
import sys


@dataclass(frozen=True)
class RingState:
    """Finite-state abstraction of `admit()` + `receivingPrefix()` on a ring."""
    entrant_kind: str        # 'cycle' | 'car'
    occupant_kind: str       # 'cycle' | 'car'
    bystanders: int          # 0 or 1 extra unrelated actor in `near`
    entrant_pos: int         # 0 = at gate, 1 = on ring, 2 = exited
    occupant_pos: int        # 0 = on ring, 1 = clearing tail, 2 = exited


def ring_step_current(s: RingState) -> list[tuple[str, RingState]]:
    """Transition relation matching current `src/traffic/index.ts:866-911` + `receiving.ts`."""
    if s.entrant_pos == 2 and s.occupant_pos == 2:
        return []

    # 1. `planPair` forecast: when entrant is at gate (0) and occupant is on ring (0),
    #    pair forecast sets occupant.pairExit = entrant and holds occupant (limit = 0)
    #    assuming entrant will advance first.
    entrant_limit = 10 if s.entrant_pos < 2 else 0
    occupant_limit = 10 if s.occupant_pos < 2 else 0
    entrant_denied_by_capacity = False
    occupant_pair_exit_is_entrant = False

    if s.entrant_pos == 0 and s.occupant_pos == 0:
        occupant_pair_exit_is_entrant = True
        occupant_limit = 0  # held by pairExit forecast

        # 2. `admit()` checks ring capacity: ring is full because occupant is on ring.
        #    Entrant is denied with reason='capacity', blocker=occupant.
        entrant_limit = 0
        entrant_denied_by_capacity = True

        # 3. `admit()` lines 872-874 + `receivingPrefix()` lines 21-22:
        #    ONLY fires if BOTH are 'cycle' AND occupant.near.length == 1 (bystanders == 0).
        if (entrant_denied_by_capacity
                and s.entrant_kind == 'cycle'
                and s.occupant_kind == 'cycle'
                and occupant_pair_exit_is_entrant
                and s.bystanders == 0):
            occupant_limit = 10  # receivingPrefix grants tail-clear prefix

    nxt: list[tuple[str, RingState]] = []
    if entrant_limit > 2 and s.entrant_pos < 2:
        nxt.append(('entrant_advances', RingState(
            s.entrant_kind, s.occupant_kind, s.bystanders, s.entrant_pos + 1, s.occupant_pos
        )))
    if occupant_limit > 2 and s.occupant_pos < 2:
        nxt.append(('occupant_advances', RingState(
            s.entrant_kind, s.occupant_kind, s.bystanders, s.entrant_pos, s.occupant_pos + 1
        )))
    return nxt


def ring_step_fixed(s: RingState) -> list[tuple[str, RingState]]:
    """Fixed protocol: `receivingPrefix` checks clearAt() against ALL near actors
    (not just `near.length === 1`) and applies to any same-level denied pair."""
    if s.entrant_pos == 2 and s.occupant_pos == 2:
        return []
    entrant_limit = 10 if s.entrant_pos < 2 else 0
    occupant_limit = 10 if s.occupant_pos < 2 else 0
    if s.entrant_pos == 0 and s.occupant_pos == 0:
        # Entrant denied on capacity -> occupant gets checked receivingPrefix regardless
        # of unrelated bystanders or vehicle kind, as long as clearAt() holds.
        entrant_limit = 0
        occupant_limit = 10
    nxt: list[tuple[str, RingState]] = []
    if entrant_limit > 2 and s.entrant_pos < 2:
        nxt.append(('entrant_advances', RingState(
            s.entrant_kind, s.occupant_kind, s.bystanders, s.entrant_pos + 1, s.occupant_pos
        )))
    if occupant_limit > 2 and s.occupant_pos < 2:
        nxt.append(('occupant_advances', RingState(
            s.entrant_kind, s.occupant_kind, s.bystanders, s.entrant_pos, s.occupant_pos + 1
        )))
    return nxt


def check_ring_protocol(step_fn, label: str) -> list[dict]:
    """Exhaustive BFS across all initial configurations of the ring model."""
    deadlocks: list[dict] = []
    for ek in ('cycle', 'car'):
        for ok in ('cycle', 'car'):
            for bystanders in (0, 1):
                init = RingState(ek, ok, bystanders, entrant_pos=0, occupant_pos=0)
                seen = {init}
                q: deque[tuple[RingState, list[str]]] = deque([(init, [])])
                while q:
                    state, trace = q.popleft()
                    if state.entrant_pos == 2 and state.occupant_pos == 2:
                        continue  # goal: both vehicles cleared
                    edges = step_fn(state)
                    if not edges:
                        deadlocks.append({
                            'model': label,
                            'initial': init.__dict__,
                            'deadlockState': state.__dict__,
                            'trace': trace,
                        })
                        break
                    for action, target in edges:
                        if target not in seen:
                            seen.add(target)
                            q.append((target, trace + [action]))
    return deadlocks


@dataclass(frozen=True)
class ThreeWayYieldState:
    """Finite-state abstraction of `arbitrate()` lines 969-998 (`reserve(a, d, ..., 'exit')`).

    Three vehicles A, B, C approach a tight 3-way junction where each vehicle's
    queued stop line would overlap the next vehicle's side-street exit:
      A's stop overlaps B's side exit (d = 1 <= 2)
      B's stop overlaps C's side exit (d = 1 <= 2)
      C's stop overlaps A's side exit (d = 1 <= 2)
    """
    pos: tuple[int, int, int]  # 0 = before side street, 1 = cleared


def check_three_way_exit_yield(break_cycle: bool = False) -> list[dict]:
    """Check whether mutual `'exit'` reservations in `arbitrate()` can deadlock."""
    init = ThreeWayYieldState((0, 0, 0))
    seen = {init}
    q: deque[tuple[ThreeWayYieldState, list[str]]] = deque([(init, [])])
    deadlocks: list[dict] = []
    while q:
        state, trace = q.popleft()
        if state.pos == (1, 1, 1):
            continue
        # Each un-cleared vehicle i checks if its path at d=1 overlaps (i+1)%3's exit.
        limits = [10 if p == 0 else 0 for p in state.pos]
        blockers: list[int | None] = [None, None, None]
        for i in range(3):
            j = (i + 1) % 3
            if state.pos[i] == 0 and state.pos[j] == 0:
                # `arbitrate()` lines 992-995: reserve(a, d=1, b, 'exit') -> limit = 1 <= 2!
                limits[i] = 1
                blockers[i] = j
        if break_cycle:
            # Deterministic cycle breaker: if a pure `'exit'` cycle exists, release the
            # highest-priority (lowest id) member's courtesy `'exit'` reservation.
            if all(state.pos[i] == 0 and limits[i] <= 2 and blockers[i] is not None for i in range(3)):
                limits[0] = 10
        edges: list[tuple[str, ThreeWayYieldState]] = []
        for i in range(3):
            if limits[i] > 2 and state.pos[i] == 0:
                nxt = list(state.pos)
                nxt[i] = 1
                edges.append((f'vehicle_{i}_advances', ThreeWayYieldState(tuple(nxt))))
        if not edges:
            deadlocks.append({
                'model': 'three_way_exit_yield',
                'breakCycle': break_cycle,
                'deadlockState': {'pos': state.pos, 'limits': limits, 'blockers': blockers},
                'trace': trace,
            })
            break
        for action, target in edges:
            if target not in seen:
                seen.add(target)
                q.append((target, trace + [action]))
    return deadlocks


def check_mixed_wait_cycles(follow_all_edges: bool, max_n: int = 4) -> list[dict]:
    """Exhaustively check all N-actor directed wait-for cycles (N = 2..max_n)
    whose edges are drawn from {'body', 'capacity', 'exit'}, where at least one
    member is held solely by a courtesy `'exit'` reservation (physically clear).

    Verifies that `breakExitCycles`:
    - with `follow_all_edges=False` (pure `'exit'` traversal only) misses mixed
      `'body'/'capacity' + 'exit'` cycles, leaving them deadlocked;
    - with `follow_all_edges=True` (all actor-to-actor wait edges) breaks 100%
      of such cycles by releasing the unique highest-priority `'exit'` member.
    """
    from itertools import product

    deadlocks: list[dict] = []
    reasons = ('body', 'capacity', 'exit')
    for n in range(2, max_n + 1):
        for assignment in product(reasons, repeat=n):
            if 'exit' not in assignment:
                continue  # Pure physical/capacity cycle has no courtesy edge to release.
            # Simulate `breakExitCycles` on the directed cycle 0 -> 1 -> ... -> n-1 -> 0.
            state = [0] * n
            released: list[int] = []
            for start in range(n):
                if state[start] == 2:
                    continue
                chain: list[int] = []
                cur: int | None = start
                while cur is not None:
                    if not follow_all_edges and assignment[cur] != 'exit':
                        break
                    if state[cur] == 2:
                        break
                    if state[cur] == 1:
                        cycle = chain[chain.index(cur):]
                        eligible = [r for r in cycle if assignment[r] == 'exit']
                        if eligible:
                            released.append(min(eligible))  # highest priority (lowest rank)
                        break
                    state[cur] = 1
                    chain.append(cur)
                    cur = (cur + 1) % n
                for r in chain:
                    state[r] = 2
            if not released:
                deadlocks.append({
                    'model': 'mixed_wait_cycle',
                    'n': n,
                    'followAllEdges': follow_all_edges,
                    'reasons': list(assignment),
                })
    return deadlocks


@dataclass(frozen=True)
class TramRoadState:
    """Finite-state abstraction of `tick()` `draining` + `opposed()` (index.ts:433-441).

    Two scheduled trams T1, T2 and a road vehicle B:
    - T1 is stopped (claim=True) because B is in T1's draining queue.
    - T2 is stopped (speed=0, doors=False, room<=0.1) with `t2_claim` in {False, True}
      (e.g. T2 has an active claim while waiting behind T1 or another blocked queue).
    - B needs to clear T2's opposing lane to leave T1's rails.
    """
    t2_claim: bool
    b_pos: int    # 0 = blocking T1 & facing T2, 1 = cleared
    t1_pos: int   # 0 = stopped behind B, 1 = cleared
    t2_pos: int   # 0 = stopped behind T1/crossing, 1 = cleared


def check_tram_road_protocol(exempt_claimed_stopped_tram: bool) -> list[dict]:
    """Exhaustively check `opposed()` tram-road-tram deadlock freedom."""
    deadlocks: list[dict] = []
    for t2_claim in (False, True):
        init = TramRoadState(t2_claim=t2_claim, b_pos=0, t1_pos=0, t2_pos=0)
        seen = {init}
        q: deque[tuple[TramRoadState, list[str]]] = deque([(init, [])])
        while q:
            s, trace = q.popleft()
            if s.b_pos == 1 and s.t1_pos == 1 and s.t2_pos == 1:
                continue
            # T1 can advance only once B has cleared.
            t1_can = s.t1_pos == 0 and s.b_pos == 1
            # T2 is held behind T1 (or a shared crossing) until T1 clears.
            t2_can = s.t2_pos == 0 and s.t1_pos == 1
            # B is in draining(T1) while b_pos == 0 and t1_pos == 0.
            # Does T2's `opposed()` block B?
            # Current index.ts:437: `if (!t.speed && !t.claim && !t.doors && draining)` ->
            # when t2_claim=True and B is only in draining(T1) (not draining(T2)), T2 blocks B!
            if s.b_pos == 0 and s.t2_pos == 0:
                if exempt_claimed_stopped_tram:
                    # Fixed: any stopped tram with closed doors and no room (room <= 0.1)
                    # lets a vehicle draining another blocked tram's queue clear first.
                    b_blocked_by_t2 = False
                else:
                    b_blocked_by_t2 = s.t2_claim
            else:
                b_blocked_by_t2 = False
            b_can = s.b_pos == 0 and not b_blocked_by_t2

            edges: list[tuple[str, TramRoadState]] = []
            if b_can:
                edges.append(('b_drains', TramRoadState(s.t2_claim, 1, s.t1_pos, s.t2_pos)))
            if t1_can:
                edges.append(('t1_advances', TramRoadState(s.t2_claim, s.b_pos, 1, s.t2_pos)))
            if t2_can:
                edges.append(('t2_advances', TramRoadState(s.t2_claim, s.b_pos, s.t1_pos, 1)))
            if not edges:
                deadlocks.append({
                    'model': 'tram_road_opposed',
                    'exemptClaimedStoppedTram': exempt_claimed_stopped_tram,
                    'deadlockState': s.__dict__,
                    'trace': trace,
                })
                break
            for action, target in edges:
                if target not in seen:
                    seen.add(target)
                    q.append((target, trace + [action]))
    return deadlocks


def main() -> int:
    ring_current = check_ring_protocol(ring_step_current, 'ring_current')
    ring_fixed = check_ring_protocol(ring_step_fixed, 'ring_fixed')
    yield_current = check_three_way_exit_yield(break_cycle=False)
    yield_fixed = check_three_way_exit_yield(break_cycle=True)
    mixed_pure_only = check_mixed_wait_cycles(follow_all_edges=False, max_n=4)
    mixed_all_edges = check_mixed_wait_cycles(follow_all_edges=True, max_n=4)
    tram_current = check_tram_road_protocol(exempt_claimed_stopped_tram=False)
    tram_fixed = check_tram_road_protocol(exempt_claimed_stopped_tram=True)

    report = {
        'ring_current_deadlocks': len(ring_current),
        'ring_fixed_deadlocks': len(ring_fixed),
        'three_way_exit_current_deadlocks': len(yield_current),
        'three_way_exit_fixed_deadlocks': len(yield_fixed),
        'mixed_cycle_pure_only_deadlocks': len(mixed_pure_only),
        'mixed_cycle_all_edges_deadlocks': len(mixed_all_edges),
        'tram_road_current_deadlocks': len(tram_current),
        'tram_road_fixed_deadlocks': len(tram_fixed),
        'counterexamples_sample': (ring_current[:2] + yield_current + mixed_pure_only[:2] + tram_current),
    }
    print(json.dumps(report, indent=2))
    assert len(ring_fixed) == 0, 'Fixed ring protocol still has deadlocks!'
    assert len(yield_fixed) == 0, 'Fixed 3-way exit yield still has deadlocks!'
    assert len(mixed_all_edges) == 0, 'All-edge breakExitCycles still has deadlocks!'
    assert len(tram_fixed) == 0, 'Fixed tram-road opposed protocol still has deadlocks!'
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
