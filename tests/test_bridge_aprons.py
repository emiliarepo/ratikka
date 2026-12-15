"""Tests for bridge-end red Baana cycleway and walk aprons."""
from compiler.layout import CYCLE, PAVE, ROAD, STONE, bridge_aprons


def _bridge(kind, left=6.7, right=12.2):
    return dict(
        way=f'w-{kind}',
        kind=kind,
        left=left,
        right=right,
        points=[[0.0, 4.0, 0.0, 1.0, 0.0], [100.0, 4.0, 0.0, 1.0, 0.0]],
    )


def test_slab_bridge_emits_red_cycle_and_walk_aprons_at_both_ends():
    feats = bridge_aprons(_bridge('slab', left=6.7, right=12.2))
    by_id = {f.id: f for f in feats}
    assert 'w-slab-apron-0' in by_id and by_id['w-slab-apron-0'].get('material') == ROAD
    for end in (0, -1):
        cyc = by_id[f'w-slab-cycle-apron-{end}']
        wlk = by_id[f'w-slab-walk-apron-{end}']
        assert cyc.get('material') == CYCLE
        assert 13.0 < cyc.get('priority') < 14.0
        assert wlk.get('material') == PAVE
        assert 4.0 < wlk.get('priority') < 13.0
        # Cycle strip lies on +r (z in [4.2, 8.2]) when tangent is (+1, 0)
        _, minz, _, maxz = cyc.g.bounds
        assert abs(minz - 4.2) < 1e-6 and abs(maxz - 8.2) < 1e-6


def test_finken_and_cable_bridges_preserve_red_cycleway_side():
    finken = {f.id: f for f in bridge_aprons(_bridge('finken', left=10.0, right=8.0))}
    assert finken['w-finken-apron-0'].get('material') == STONE
    _, minz, _, maxz = finken['w-finken-cycle-apron-0'].g.bounds
    assert abs(minz - (-7.35)) < 1e-6 and abs(maxz - (-4.35)) < 1e-6

    cable = {f.id: f for f in bridge_aprons(_bridge('cable', left=4.65, right=10.65))}
    assert 'w-cable-apron-0' not in cable
    _, minz, _, maxz = cable['w-cable-cycle-apron--1'].g.bounds
    assert abs(minz - 5.3) < 1e-6 and abs(maxz - 8.3) < 1e-6


def test_granite_bridge_keeps_standard_apron_without_red_cycle():
    feats = bridge_aprons(_bridge('granite', left=11.0, right=11.0))
    assert all(f.get('material') == ROAD for f in feats)
    assert len(feats) == 2
