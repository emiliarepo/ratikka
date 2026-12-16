from qa.verify_traffic_protocol import (
    check_ring_protocol,
    check_three_way_exit_yield,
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
