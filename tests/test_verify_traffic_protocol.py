from dataclasses import asdict
import json
from pathlib import Path
import subprocess

from qa.verify_traffic_protocol import (
    Turn,
    check_mixed_wait_cycles,
    check_ring_protocol,
    check_shared_turn,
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
    directory = Path(__file__).resolve().parents[1] / 'web' / 'life' / 'traffic'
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
  occupant.path = network([
    {w:1,v:4,p:[[0,0,0],[4,0,0]],next:[]},
    {w:2,v:4,p:[[4,0,0],[34,0,0]],next:[]}
  ])
  occupant.path[0].ring = ring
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


def test_shared_turn_clears_after_the_tram():
    assert check_shared_turn() == []
    assert check_shared_turn(bound=2) == [
        {'first': i, 'waiting': ['approach'], 'trace': ['tram', 'turn'], 'failure': 'bound'}
        for i in range(1, 9)]
    assert check_shared_turn(protect=False) == [
        {'first': i, 'grant': 8, 'failure': 'turn obstructed'} for i in range(1, 9)]


def test_compiled_shared_turn_reservation_and_release():
    # Supply the approach's existing body constraint. The perpendicular turn
    # at x=first+3 overlaps a car within 3.82 m at the .45 m margin.
    cases = [Turn(first=i) for i in range(12)]
    cases += [Turn(limit=2), Turn(opposed=False), Turn(stopped=False),
              Turn(shared=False), Turn(rail_overlap=False), Turn(crossing=True), Turn(exit=4)]
    # These drivers have no road network, so leave out the order and the trams that
    # come towards them. Those have their own tests.
    probe = """
keepOrder = () => []
yieldHeadOn = () => {}
const results = inputs.map(c => {
  function request(id, crossing, pose) {
    const path = Array.from({length:lookahead+1}, (_, i) => ({...pose(i), y:0, h:2.4, w:.97}))
    const actor = {id, crossing, speed:0, wait:0, lease:0, kind:'car', path:[], p:path[0]}
    return {actor, path, near:[], exit:0, limit:16, independentLimit:16, horizon:16,
            onRail:()=>false, rails:[]}
  }
  function decide(phase) {
    const a = request(1, c.crossing, x => ({x,z:0,tx:1,tz:0}))
    const b = request(2, c.shared, d => ({x:c.first+3,z:d-8,tx:0,tz:1}))
    b.actor.speed = c.stopped ? 0 : 1
    b.onRail = p => p.z <= (c.rail_overlap ? 0 : -5)
    a.exit = c.exit
    if(phase !== 'gone'){
      a.near.push(b.actor)
      b.near.push(a.actor)
      reserve(a,c.limit,b.actor,'body')
      if(phase === 'waiting')reserve(b,0,{key:'tram'},c.opposed?'opposing':'rail')
    }
    arbitrate(phase === 'gone' ? [a] : [a,b], {cells:0,peakCells:0,pairs:0})
    return [a.limit,a.independentLimit,a.reason,a.blocker?.id,phase === 'gone' ? null : b.limit]
  }
  return [decide('waiting'),decide('turning'),decide('gone')]
})
console.log(JSON.stringify(results))
"""
    results = run_controller([asdict(c) for c in cases], probe)
    for case, (waiting, turning, gone) in zip(cases, results, strict=True):
        stop = case.reservation()
        assert waiting == [stop or case.limit, case.limit, 'exit' if stop else 'body', 2, 0], case
        if stop:
            assert turning == [stop, stop, 'grant' if stop < case.limit else 'body', 2, 16], case
            assert gone == [16, 16, None, None, None], case


def test_compiled_simultaneous_crossing_approaches():
    # The two cars turn across the rails towards opposite approaches.
    # A perpendicular car reaches 3.82 m at the planning margin. At a
    # 5 m offset only the second metre of the other approach obstructs it.
    cases = [(gap, rail_a, rail_b, speed, held) for gap in (4, 5, 6)
             for rail_a in (True, False) for rail_b in (True, False) for speed in (2, 3, 4)
             for held in ((), (1,), (2,), (1, 2))]
    probe = """
const results = inputs.map(([gap, railA, railB, speed, held]) => {
  function turn(id, rail, speed) {
    const path = Array.from({length:lookahead+1}, (_, i) => {
      const x = Math.min(i, 9), z = Math.max(0, i-9)
      const sign = id === 1 ? 1 : -1
      return {x:id===1?x:9+gap-x, y:0, z:id===1?z:12-z, tx:i<9?sign:0,
              tz:i<9?0:sign, h:2.4, w:.97, i}
    })
    const actor = {id, crossing:false, speed, wait:0, lease:0, kind:'car', p:path[0]}
    const rails = held.includes(id) ? [{test:p=>p.i===8}] : []
    return {actor, path, rails, exit:0, limit:25, independentLimit:25,
            onRail:p=>rail && p.i>=4 && p.i<=20}
  }
  const a = turn(1, railA, 3), b = turn(2, railB, speed)
  planPair(a, b, {pairs:0, cells:0})
  return [a.limit, b.limit, a.independentLimit, b.independentLimit]
})
console.log(JSON.stringify(results))
"""
    for case, actual in zip(cases, run_controller(cases, probe), strict=True):
        gap, rail_a, rail_b, speed, held = case
        expected = [25, 25, 25, 25]
        if gap < 6 and rail_a and rail_b:
            yielding = held[0] if len(held) == 1 else (1 if speed > 3 else 2)
            expected[yielding - 1] = 1
        assert actual == expected, case


def test_compiled_letting_out_leaves_no_circle_of_waits():
    # A car waits at (1.7, 10) to turn left onto the far lane. Somebody turns off
    # across its way, at any point of the turn. Whoever stops for the waiting car
    # on the near lane has to stay clear of both, or all three wait for each other.
    probe = """
const box = (x, z, tx, tz) => ({x, y:0, z, tx, tz, h:2.4, w:.97})
function curve(from, ctrl, to, before, after) {
  const path = Array.from({length:before}, (_, i) => box(from[0]+(from[0]-ctrl[0])/9*(before-i), from[1]+(from[1]-ctrl[1])/9*(before-i), 0, 0))
  for (let i = 0; i <= 14; i++) { const t = i/14, u = 1-t
    path.push(box(u*u*from[0]+2*u*t*ctrl[0]+t*t*to[0], u*u*from[1]+2*u*t*ctrl[1]+t*t*to[1], 0, 0)) }
  for (let i = 1; i <= after; i++) path.push(box(to[0]+(to[0]-ctrl[0])/9*i, to[1]+(to[1]-ctrl[1])/9*i, 0, 0))
  path.forEach((p, i) => { const q = path[i+1] ?? path[i], o = path[i+1] ? p : path[i-1], d = Math.hypot(q.x-o.x, q.z-o.z)
    p.tx = (q.x-o.x)/d; p.tz = (q.z-o.z)/d })
  return path
}
const sweep = curve([1.7,10], [1.7,-3.4], [-9,-3.4], 0, 4), turning = curve([9,-3.4], [-1.7,-3.4], [-1.7,8], 0, 20)
const driver = (id, path, speed) => ({actor:{id, p:path[0], speed}, path, exit:0, limit:Infinity})
const results = inputs.map(([x, speed, along]) => {
  const host = driver(1, Array.from({length:lookahead+1}, (_, i) => box(x+i, 3.4, 1, 0)), speed)
  const other = along < 0 ? undefined : driver(2, turning.slice(along), 0)
  const guest = {sweep, hosts:new Set(), ticks:1}
  letOut(other ? [host, other] : [host], guest)
  const rest = host.path[Math.max(0, Math.min(host.limit, lookahead+1)-2)]
  const hits = path => path.some(p => overlaps(p, rest, .3))
  const crossing = other && sweep.some(p => overlaps(p, other.path[0], .35))
  return [Number.isFinite(host.limit), hits(sweep), !!crossing && hits(other.path.slice(0, 16)), !!other && Number.isFinite(other.limit) && crossing]
})
console.log(JSON.stringify(results))
"""
    cases = [(x / 2, speed, along) for x in range(-60, 1) for speed in (0, 3, 8, 11) for along in range(-1, 20)]
    held = 0
    for case, (stops, on_sweep, on_turn, turner_held) in zip(cases, run_controller(cases, probe), strict=True):
        assert not turner_held, case
        if stops:
            held += 1
            assert not on_sweep and not on_turn, case
    assert held > 1000


def test_compiled_reservation_holds_the_whole_lorry():
    # Every place of a lorry with a trailer on a street with one turn, split into
    # roads like a real route. The controller plans with sample(). Drawn are halves().
    probe = """
const {halves} = await import('./hitch.js')
const results = inputs.map(([radius, degrees, side]) => {
  const turn = degrees * Math.PI / 180, length = radius * turn, points = []
  const at = s => s < 0 ? [s, 0] : s < length ? [radius*Math.sin(s/radius), radius*(1-Math.cos(s/radius))]
    : [radius*Math.sin(turn)+(s-length)*Math.cos(turn), radius*(1-Math.cos(turn))+(s-length)*Math.sin(turn)]
  const road = (from, to) => { const n = Math.ceil((to-from)*2)
    return strip(Array.from({length:n+1}, (_, i) => { const [x, z] = at(from+(to-from)*i/n); return [x, 10, z*side] }), 8) }
  const roads = [road(-40, 0), road(0, length), road(length, length+60)]
  let out = 0, wide = 0
  for (let k = 0; k < 3; k++) for (let s = k ? 0 : 12; s < Math.min(roads[k].length, 25); s += .5) {
    const a = {look:'artic', kind:'bus', h:8.2, w:1.28, s, path:roads.slice(k), gone:roads.slice(0, k).reverse()}
    const box = sample(a, 0)
    wide = Math.max(wide, box.w)
    for (const b of halves(hitched(a, 0))) for (const end of [-1, 1]) for (const flank of [-1, 1]) {
      const x = b.x+b.tx*b.h*end-b.tz*1.28*flank-box.x, z = b.z+b.tz*b.h*end+b.tx*1.28*flank-box.z
      out = Math.max(out, Math.abs(x*box.tx+z*box.tz)-box.h, Math.abs(x*box.tz-z*box.tx)-box.w)
    }
  }
  return [out, wide]
})
console.log(JSON.stringify(results))
"""
    cases = [(radius, angle, side) for radius in (6, 8, 12, 20, 40) for angle in (30, 60, 90, 120) for side in (1, -1)]
    results = run_controller(cases, probe)
    for case, (out, _) in zip(cases, results, strict=True):
        assert out < 1e-6, case
    assert max(wide for _, wide in results) > 3
