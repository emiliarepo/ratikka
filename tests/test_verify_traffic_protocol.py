from qa.verify_traffic_protocol import (
    check_mixed_wait_cycles,
    check_ring_protocol,
    check_three_way_exit_yield,
    check_tram_road_protocol,
    ring_step_current,
    ring_step_fixed,
)


def test_formal_model_finds_current_deadlocks_and_verifies_fixes():
    # Current protocol deadlocks when a bystander enters `near` or non-cycle pair hits ring capacity.
    ring_deadlocks = check_ring_protocol(ring_step_current, 'ring_current')
    assert len(ring_deadlocks) == 7
    assert any(
        d['initial']['entrant_kind'] == 'cycle'
        and d['initial']['occupant_kind'] == 'cycle'
        and d['initial']['bystanders'] == 1
        for d in ring_deadlocks
    )

    # Fixed protocol (checking clearAt against all near actors + all vehicle kinds) is deadlock-free.
    assert check_ring_protocol(ring_step_fixed, 'ring_fixed') == []

    # 3-way mutual `'exit'` side-street courtesy yield deadlocks without a cycle breaker.
    yield_deadlocks = check_three_way_exit_yield(break_cycle=False)
    assert len(yield_deadlocks) == 1
    assert yield_deadlocks[0]['deadlockState']['blockers'] == [1, 2, 0]

    # Deterministic priority cycle breaker eliminates the 3-way deadlock.
    assert check_three_way_exit_yield(break_cycle=True) == []

    # Mixed N-actor ('body'/'capacity' + 'exit') cycles: pure-'exit' traversal misses them,
    # while all-edge traversal in `breakExitCycles` eliminates 100% of them (N = 2..4).
    mixed_pure_only = check_mixed_wait_cycles(follow_all_edges=False, max_n=4)
    assert len(mixed_pure_only) == 86
    assert check_mixed_wait_cycles(follow_all_edges=True, max_n=4) == []

    # Two-tram + draining-queue opposed deadlock: when T2 is stopped with an active claim
    # and no room, blocking a vehicle draining T1's queue causes a deadlock; exempting
    # stalled trams (room <= 0.1) eliminates it.
    tram_deadlocks = check_tram_road_protocol(exempt_claimed_stopped_tram=False)
    assert len(tram_deadlocks) == 1
    assert tram_deadlocks[0]['deadlockState']['t2_claim'] is True
    assert check_tram_road_protocol(exempt_claimed_stopped_tram=True) == []
