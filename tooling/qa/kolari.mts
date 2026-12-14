import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { routesFrom, type Pose } from '../web/core/route.js'
import { DutyTable, dutyRoutes, bodySections } from '../web/core/duties.js'
import { Session } from '../web/core/session.js'
import { Separation } from '../web/core/separation.js'
import { createSharing } from '../web/sharing/index.js'
import { finite, list, numbers, record } from '../web/core/rc.js'
import { lengths } from '../web/interior/layout.js'
import { Vector3, Matrix3, Matrix4, Euler } from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import assert from 'node:assert/strict'
type Location={key:string;s:number;flip?:boolean;boxes?:[OBB,OBB][]}
type Observation=Location & {uid:string;number?:number;speed:number;p:Pose;run?:unknown;delay:number}
type ReportTag=ReturnType<typeof tag>
type Contact={start:number;min:number;level:number;end:number;at?:number;pair?:[ReportTag,ReportTag]}
type Event=Contact|[kind:string,sec:number,first:ReportTag,second?:ReportTag]
type Cases=[day:number,start:number,duration:number,key?:string,index?:number,wait?:number]
type RunArgs=[day:number,start:number,duration:number,hz:number,key?:string,index?:number,wait?:number]

const read = (name:string):unknown =>
  JSON.parse(gunzipSync(readFileSync(new URL('../web/city/' + name + '.rc', import.meta.url))).toString())
const paths = read('paths')
assert(record(paths),'Invalid paths')
const routes = dutyRoutes(routesFrom(paths), paths.turns)
const table = new DutyTable(routes, read('timetable'), paths.turns)
const sharing = createSharing(paths.sharing)
table.sharing = sharing
assert(routes['13-1'], 'The Nihti replay requires at least lines 12 and 13')
assert(sharing.diamonds.size > 0, 'Rebuild the city with crossing stations')
if (process.argv.includes('info')) {
  console.log(table.week)
  for (const r of Object.values(routes))
    console.log(
      r.key,
      r.first,
      r.last,
      r.stops.map((p) => p.name + ' ' + Math.round(p.s)).join(', '),
      r.bridgeRanges.map((b) => [b.name, b.a, b.b])
    )
  assert(record(paths.sharing)&&list(paths.sharing.spans),'Invalid sharing spans')
  for (const span of paths.sharing.spans){
    assert(record(span)&&typeof span.owner==='string'&&typeof span.other==='string'&&list(span.knots)&&span.knots.every(numbers))
    console.log(span.owner, span.other, span.knots[0], span.knots.at(-1))
  }
  process.exit()
}
const round = (n:number) => Math.round(n * 1000) / 1000
function boxes(e:Location) {
  return (e.boxes ??= bodySections(routes[e.key], e.s, lengths, e.flip).map((p, i):[OBB,OBB] => {
    const rot = new Matrix3().setFromMatrix4(
      new Matrix4().makeRotationFromEuler(new Euler(p.pitch, p.yaw, 0, 'YXZ'))
    )
    const c = new Vector3(0, 1.58, 0).applyMatrix3(rot).add(p)
    return [
      new OBB(c, new Vector3(1.23, 1.3, lengths[i] / 2), rot),
      new OBB(c, new Vector3(1, 1, lengths[i] / 2 - (i === 0 || i === 4 ? 1 : 0.25)), rot)
    ]
  }))
}
function touch(a:Location,b:Location) {
  let level = 0
  for (const x of boxes(a))
    for (const y of boxes(b)) {
      if (x[0].center.distanceToSquared(y[0].center) > 95) continue
      if (x[0].intersectsOBB(y[0])) {
        if (x[1].intersectsOBB(y[1])) return 2
        level = 1
      }
    }
  return level
}
// Resolve close approaches between low-rate updates in path coordinates.
// Do not interpolate across a route handoff or a new vehicle.
function sweep(a:Observation,b:Observation,prev:ReadonlyMap<string,Observation>,hz:number) {
  let level = touch(a, b)
  if (hz >= 60 || level === 2 || process.env.RAW) return level
  const u = prev.get(a.uid),
    v = prev.get(b.uid)
  if (!u || !v || a.key !== u.key || b.key !== v.key) return level
  const steps = Math.ceil((Math.abs(a.s - u.s) + Math.abs(b.s - v.s)) / 0.25)
  for (let j = 1; j < steps && level < 2; j++) {
    const sample = (e:Location,start:Location) => ({ key: e.key, flip: e.flip, s: start.s + ((e.s - start.s) * j) / steps })
    level = Math.max(level, touch(sample(a, u), sample(b, v)))
  }
  return level
}
function tag(e:Observation) {
  return [e.uid, e.number, e.key, ...[e.s, e.speed, e.p.x, e.p.y, e.p.z, e.delay].map(round)]
}
function run(day:number,start:number,duration:number,hz:number,key?:string,index?:number,wait=0) {
  const t0 = day * 86400 + start,
    warm = Number(process.env.WARM ?? 0),
    sep = new Separation(table, t0 - warm),
    game = key ? new Session(routes, table) : undefined
  if (game&&key) game.start({ mode: 'drive', key, index, time: t0 })

  if (warm) {
    assert(!game && !process.env.RAW && warm > 0 && warm <= 3600)
    sep.at(t0 - warm)
    sep.at(t0)
  }
  const hit = new Map<string,Contact>(),
    events:Event[] = [],
    seen = new Set<string>(),
    areas = new Set<string|undefined>(),
    orders = new Map<string,{f:number;gap:number}>()
  let handoffs = 0,
    minGap = Infinity,
    prev = new Map<string,Observation>(),
    delay = 0,
    ended = 0,
    frames = 0
  for (let f = 0; f <= duration * hz; f++) {
    const t = t0 + f / hz,
      sec = round(t - day * 86400)
    if (game && key && f) {
      const cab = game.train,
        v = cab.speed,
        target = Math.min(13, routes[key].pose(cab.s).limit / 3.6)
      game.advance(1 / hz, f <= wait * hz ? {} : v > target ? { brake: 0.6 } : { power: 0.8 })
    }
    const cars = game&&key
      ? [...game.traffic, { ...game.train, key, uid: 'cab', number: game.number }]
      : process.env.RAW
        ? table.at(t)
        : sep.at(t)
    const now = new Map<string,Observation>()
    for (const c of cars) {
      const r = routes[c.key],
        p = r.pose(c.s)
      const local = 'local' in c ? c.local : undefined
      const e:Observation = {
        uid: c.uid,
        key: c.key,
        s: c.s,
        speed: c.speed,
        flip: c.flip,
        number: c.number,
        p,
        run: 'run' in c ? c.run : undefined,
        delay: local == null || !('offset' in c) ? 0 : t - c.offset - local
      }
      seen.add(c.key)
      if (process.env.TRACE && f % hz === 0 && c.number === Number(process.env.TRACE))
        console.error(sec, c.uid, c.s, c.speed, local)
      if (e.delay > delay) delay = e.delay
      if (c.key === '13-1' && c.s > 5935) areas.add('NihtiLoop')
      if (c.key === '13-0' && c.s > 5750) areas.add('Pasila')
      if (c.key === '11-0' && Math.abs(c.s - 3969) < 50) areas.add('Sompasaari')
      if (c.key === '11-1' && c.s > 5773 && c.s < 5835) areas.add('throat')
      for (const b of r.bridgeRanges) if (c.s >= b.a && c.s <= b.b) areas.add(b.name)
      const old = prev.get(c.uid)
      if (old && old.key !== e.key) handoffs++
      if (old && Math.hypot(p.x - old.p.x, p.y - old.p.y, p.z - old.p.z) > 24 / hz + 0.1)
        events.push(['jump', sec, tag(old), tag(e)])
      if (now.has(c.uid)) events.push(['duplicate', sec, tag(e)])
      for (const b of now.values()) {
        const d2 = (p.x - b.p.x) ** 2 + (p.y - b.p.y) ** 2 + (p.z - b.p.z) ** 2
        if (d2 > 43 ** 2) continue
        const id = e.uid < b.uid ? e.uid + ' ' + b.uid : b.uid + ' ' + e.uid
        const mapped = e.key === b.key ? e.s : sharing.map(e.key, b.key, e.s)
        if (mapped != null) {
          const gap = (mapped - b.s) * (e.uid < b.uid ? 1 : -1),
            prior = orders.get(id)
          minGap = Math.min(minGap, Math.abs(gap))
          if (prior?.f === f - 1 && prior.gap * gap < 0) events.push(['pass', sec, tag(e), tag(b)])
          if (gap) orders.set(id, { f, gap })
        }
        const level = sweep(e, b, prev, hz)
        if (!level) continue
        frames++
        let h = hit.get(id)
        if (!h || sec - h.end > 1.1 / hz) {
          h = { start: sec, min: Infinity, level: 0, end: sec }
          hit.set(id, h)
          events.push(h)
        }
        h.end = sec
        h.level = Math.max(h.level, level)
        if (d2 < h.min) {
          h.min = d2
          h.at = sec
          h.pair = [tag(e), tag(b)]
        }
      }
      now.set(e.uid, e)
    }
    for (const e of prev.values())
      if (!now.has(e.uid)) {
        if (!e.run || record(e.run)&&e.run.next || Math.abs(e.s - routes[e.key].last) > 0.2)
          events.push(['lost', sec, tag(e)])
        else ended++
      }
    prev = now
  }
  for (const h of events) if (!Array.isArray(h)) h.min = round(Math.sqrt(h.min))
  if (!process.env.RAW && events.length) process.exitCode = 1
  console.log(
    JSON.stringify({
      warm,
      raw: !!process.env.RAW,
      day,
      start,
      duration,
      hz,
      key,
      index,
      wait,
      displaced: game?.displaced,
      final: game?.train.s,
      seen: [...seen],
      areas: [...areas],
      handoffs,
      minGap: round(minGap),
      ended,
      delay: round(delay),
      frames,
      events
    })
  )
}
const cases:Record<string,Cases[]> = {
  replay: [
    [0, 54840, 240],
    [6, 32880, 240],
    [6, 29520, 300],
    [6, 29681, 60],
    [0, 54840, 175, '11-1', 11, 90],
    [0, 19640, 100, '13-0', 0, 65]
  ],
  baseline: [
    [0, 27000, 900],
    [5, 43200, 900]
  ],
  manual: ([
    ['13-0', 0, 300],
    ['11-1', 0, 180],
    ['12-0', 5, 210],
    ['12-1', 7, 250],
    ['13-1', 11, 270],
    ['11-0', 4, 230]
  ] as const).map(([key,index,wait]):Cases => [0, 27000, 900,key,index,wait])
}
const name = process.argv[2] ?? 'replay'
if (Object.hasOwn(cases, name)) {
  for (const [d, t, n, ...driver] of cases[name])
    if (!driver[0] || routes[driver[0]]) for (const hz of [10, 60]) run(d, t, n, hz, ...driver)
} else {
  const cases:unknown=JSON.parse(name)
  assert(list(cases),'Replay arguments must be a list')
  for(const args of cases){
    assert(replayArgs(args),'Invalid replay arguments')
    run(...args)
  }
}
function replayArgs(args:unknown):args is RunArgs{
  return list(args)&&args.length>=4&&args.length<=7&&args.slice(0,4).every(finite)&&
    (args[4]===undefined||typeof args[4]==='string')&&(args[5]===undefined||finite(args[5]))&&
    (args[6]===undefined||finite(args[6]))
}
