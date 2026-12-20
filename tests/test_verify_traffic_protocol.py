from dataclasses import asdict
import json
from pathlib import Path
import subprocess

from qa.verify_traffic_protocol import (
    check_mixed_wait_cycles,
    check_ring_protocol,
    check_three_way_exit_yield,
    check_tram_road_protocol,
    cycles,
    winner,
)


def test_ring_clears_within_four_moves():
    assert check_ring_protocol() == []
    assert len(check_ring_protocol(bound=3)) == 8
    stalled = check_ring_protocol(break_cycles=False)
    assert len(stalled) == 7
    assert any(row['entrant'] == 'car' and row['occupant'] == 'cycle' for row in stalled)
    assert all(row['bystanders'] or 'car' in (row['entrant'], row['occupant']) for row in stalled)


def test_three_way_clears_within_three_moves():
    assert check_three_way_exit_yield() == []
    assert check_three_way_exit_yield(bound=2) == [
        {'waiting': ['B'], 'trace': ['A', 'C'], 'failure': 'bound'}]
    assert check_three_way_exit_yield(break_cycle=False) == [
        {'waiting': ['A', 'B', 'C'], 'trace': [], 'failure': 'deadlock'}]


def test_mixed_cycles_require_all_edge_traversal():
    assert check_mixed_wait_cycles() == []
    missed = check_mixed_wait_cycles(exit_only=True)
    # Retain the original three-reason control as a subset of the boundary cases.
    assert sum(all(w['exit'] == 0 and w['independent_limit'] != 2 for w in row['cycle'])
               for row in missed) == 86


def test_stalled_tram_allows_queue_to_drain_within_three_moves():
    assert check_tram_road_protocol() == []
    assert len(check_tram_road_protocol(bound=2)) == 2
    assert check_tram_road_protocol(exempt_claimed_stopped_tram=False) == [
        {'t2_claim': True, 'waiting': ['B', 'T1', 'T2'], 'trace': [], 'failure': 'deadlock'}]


def run_controller(inputs, probe):
    # Run the private function in its own module scope without adding a product export.
    directory = Path(__file__).resolve().parents[1] / 'web' / 'traffic'
    controller = directory / 'index.js'
    assert controller.is_file(), 'Run npm ci before comparing the compiled traffic controller'
    source = controller.read_text()
    run = subprocess.run(['node', '--input-type=module'], cwd=directory, text=True,
                         input=source + '\nconst inputs = ' + json.dumps(inputs) + '\n' + probe,
                         stdout=subprocess.PIPE, check=True)
    return json.loads(run.stdout)


def test_compiled_cycle_releases_match_model():
    cases = list(cycles())
    inputs = [[asdict(w) for w in cycle] for cycle in cases]
    probe = """
const results = inputs.map(cycle => {
  const actors = cycle.map((_, i) => ({id: cycle.length - i}))
  const requests = cycle.map((w, i) => ({
    actor: actors[i], blocker: actors[(i + 1) % cycle.length],
    reason: w.reason, exit: w.exit, independentLimit: w.independent_limit,
    limit: Math.min(1, w.independent_limit)
  }))
  breakExitCycles(requests, new Map(requests.map(r => [r.actor, r])))
  return requests.map(r => [r.limit, r.reason, r.blocker?.id])
})
console.log(JSON.stringify(results))
"""
    for cycle, actual in zip(cases, run_controller(inputs, probe), strict=True):
        released = winner(cycle)
        expected = [[w.independent_limit, None, None] if i == released else
                    [min(1, w.independent_limit), w.reason, len(cycle) - (i + 1) % len(cycle)]
                    for i, w in enumerate(cycle)]
        assert actual == expected, cycle


def test_opposed_only_releases_draining_turn_past_stalled_claim():
    probe = """
const rail = railIndex({t2: {points: [[1,0,0], [0,0,0], [-1,0,0]], length: 2}})
const p = {x:-20, y:0, z:0, tx:0, tz:1, h:2.4, w:.97}
const path = [p, ...Array.from({length:16}, (_, i) => ({...p, x:-19+i, tx:1, tz:0}))]
const turnRequest = {path, exit:0, actor:{p}, rails:[]}
const t1 = {key:'t1'}
const blocked = inputs.map(([claim, room, doors, draining]) => {
  const t2 = {key:'t2', s:0, x:1, z:0, tx:-1, tz:0, speed:0, claim, doors}
  const clearance = {blocker:()=>undefined, room:()=>room}
  const queues = new Map([[t1, new Set(draining ? [p] : [])]])
  return rail.opposed(turnRequest, [t2], clearance, queues) === t2
})
console.log(JSON.stringify(blocked))
"""
    cases = [[0, .2, False, True], [1, .1, False, True], [1, .101, False, True],
             [1, .1, True, True], [1, .1, False, False]]
    assert run_controller(cases, probe) == [False, False, True, True, True]


def test_ring_occupant_can_leave_after_capacity_denial():
    probe = """
const grants = inputs.map(([entrantKind, occupantKind, bystander]) => {
  const ring = {length:20}
  const actor = (id, kind, x) => {
    const [h, w] = sizes[kind]
    return {id, kind, h, w, s:0, speed:0, p:{x,y:0,z:0,tx:1,tz:0,h,w}}
  }
  const entrant = actor(1, entrantKind, -12)
  const occupant = actor(2, occupantKind, 0)
  const approachLength = entrant.h + sizes.bus[0] + .45 + 1
  entrant.path = [{length:approachLength}, {ring}]
  occupant.path = [
    {ring,length:4,p:[[0,0,0],[4,0,0]],d:[0,4]},
    {length:30,p:[[4,0,0],[34,0,0]],d:[0,30]}
  ]
  const base = {exit:0, horizon:36, limit:10, independentLimit:10, onRail:()=>false, rails:[]}
  const incoming = {...base, actor:entrant, near:[occupant]}
  const leaving = {...base, actor:occupant, near:[entrant]}
  if(bystander) leaving.near.push(actor(3, 'cycle', -18))
  reserve(leaving, 1, entrant, 'exit', entrant)
  const requests = [incoming, leaving]
  const approaches = new Map(requests.map(r => [r.actor, r]))
  admit(requests, approaches)
  const prefix = leaving.limit > 2
  breakExitCycles(requests, approaches)
  return [incoming.reason, incoming.limit <= 2, prefix, leaving.limit > 2]
})
console.log(JSON.stringify(grants))
"""
    kinds = ('cycle', 'car')
    cases = [(a, b, near) for a in kinds for b in kinds for near in (False, True)]
    for case, actual in zip(cases, run_controller(cases, probe), strict=True):
        a, b, near = case
        assert actual == ['capacity', True, a == b == 'cycle' and not near, True], case
