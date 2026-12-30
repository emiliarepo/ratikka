import {strideLength} from './animate.js'
import {clearance, isSafeWildlifeSpot, random, waterSpot, type Habitat, type HabitatSample} from './habitat.js'
import {isBird, wildlife, type Species} from './models.js'

export interface WildlifeThreat {
  x: number
  y?: number
  z: number
  speed: number
  radius: number
}

type Point = {x: number; y: number; z: number}
type Flight = {
  from: Point
  duration: number
  height: number
  curve: number
  elapsed: number
}

export type Animal = ReturnType<typeof inhabit>
type State = 'idle' | 'move' | 'flee' | 'alert' | 'fly'
const tau = Math.PI * 2
const angle = (v: number) => Math.atan2(Math.sin(v), Math.cos(v))

export function inhabit(sample: HabitatSample) {
  return {
    ...sample, home: sample, target: sample as Point,
    state: 'idle' as State, wait: .4 + random(sample.seed + 11) * 5, phase: random(sample.seed + 12),
    bearing: sample.yaw, cooldown: 0, choice: 0, pitch: 0, roll: 0,
    flight: undefined as Flight | undefined, spread: 0, d2: 0,
    /** Seconds since it left before a storm. */
    left: undefined as number | undefined,
  }
}

function updateSlope(ground: Habitat, a: Animal) {
  if (a.swimming) return
  const r = clearance(a.species) * .32
  const dx = Math.sin(a.yaw) * r, dz = Math.cos(a.yaw) * r
  const slope = (x: number, z: number) => {
    const b = ground.surface(a.x + x, a.z + z)
    const c = ground.surface(a.x - x, a.z - z)
    return b.missing || c.missing || Math.abs(b.y - c.y) > r * .8 ? 0 : Math.atan2(b.y - c.y, 2 * r)
  }
  a.pitch = -slope(dx, dz)
  a.roll = slope(dz, -dx)
}

export function settle(ground: Habitat, sample: HabitatSample) {
  const a = inhabit(sample)
  updateSlope(ground, a)
  return a
}

const alarmDistance: Partial<Record<Species, number>> = {
  pigeon: 1.05, hedgehog: .9, fox: 7, roe_deer: 11, whitetail_doe: 11, whitetail_buck: 11,
}

function nearest(a: Animal, threats: readonly WildlifeThreat[]) {
  let nearest: WildlifeThreat | undefined, best = Infinity
  const range = a.swimming ? 2.8 : alarmDistance[a.species] ?? (isBird(a.species) ? 2.35 : 3.3)
  for (const t of threats) {
    if (t.y !== undefined && Math.abs(a.y - t.y) > 2.5) continue
    const dx = a.x - t.x, dz = a.z - t.z
    const d2 = dx * dx + dz * dz
    const r = range + t.radius + Math.min(7, Math.abs(t.speed) * .51)
    if (d2 < Math.min(r * r, best)) {
      best = d2
      nearest = t
    }
  }
  return nearest
}

function flightPoint(from: Point, to: Point, height: number, curve: number, t: number, p: Point) {
  const x = to.x - from.x, z = to.z - from.z
  const arc = 4 * (1 - t) * t
  p.x = from.x + x * t + z * arc * curve
  p.z = from.z + z * t - x * arc * curve
  p.y = from.y + (to.y - from.y) * t + height * arc
}

function takeOff(ground: Habitat, a: Animal, target: Point, distance: number, k: number) {
  const from = {x:a.x, y:a.y, z:a.z}
  const height = Math.min(5.2, distance * .27)
  const curve = (random(k) - .5) * .27
  const check = {...from}
  for (let d = .55; d < distance; d += .55) {
    flightPoint(from, target, height, curve, d / distance, check)
    const p = ground.surface(check.x, check.z)
    if (p.missing || p.object || p.blocked || p.y + .16 > check.y) return false
  }
  a.flight = {from, elapsed:0, duration:distance / (5.2 + random(k + 18) * 2.2), curve, height}
  return true
}

function fly(a: Animal, f: Flight, dt: number) {
  const x = a.x, z = a.z, u = Math.min(1, (f.elapsed += dt) / f.duration)
  flightPoint(f.from, a.target, f.height, f.curve, u, a)
  a.yaw = Math.atan2(a.x - x, a.z - z)
  a.spread = Math.min(1, f.elapsed * 5, Math.max(0, f.duration - f.elapsed) * 4)
  a.pitch = -.23 * (1 - 2 * u) * a.spread
  a.roll = f.curve * a.spread * 2.1
  a.phase += dt * (a.species === 'great_tit' ? 9 : a.species === 'pigeon' ? 5 : 3.2)
  if (u === 1) a.flight = undefined
}

function crowded(a: Animal, x: number, z: number, list: readonly Animal[], reserve: boolean) {
  const radius = clearance(a.species)
  for (const other of list) {
    if (other === a || other.swimming !== a.swimming) continue
    const p = reserve || other.flight ? other.target : other
    const dx = p.x - x, dz = p.z - z
    const r = (radius + clearance(other.species)) * (reserve ? .31 : .22)
    if (dx * dx + dz * dz < r * r) return true
  }
  return false
}

function choose(ground: Habitat, a: Animal, list: readonly Animal[], fleeing: boolean) {
  const sp = a.species, key = a.seed + ++a.choice * 613
  const bird = isBird(sp) && !a.swimming
  const home = Math.atan2(a.home.x - a.x, a.home.z - a.z)
  const far = Math.hypot(a.home.x - a.x, a.home.z - a.z) > (bird ? 5 : 8)
  if (a.feeding && !fleeing && !far) {
    // At scraps one gull rushes its neighbour, who takes a short flight.
    const rival = list.find(b=>b!==a && b.feeding && !b.flight && b.state==='idle' && (b.x-a.x)**2+(b.z-a.z)**2<3**2)
    if (rival) {
      a.yaw = Math.atan2(rival.x-a.x,rival.z-a.z)
      rival.bearing = a.yaw
      rival.state = 'alert'
      rival.wait = .18
    }
  }
  const speed = wildlife[sp].speed
  const stride = strideLength(sp)
  for (let i = 0; i < 7; i++) {
    const k = key + i * 19
    const yaw = fleeing ? a.bearing + ((i % 2 ? 1 : -1) * Math.floor((i + 1) / 2) * .47) :
      far ? home + (random(k) - .5) * 1.92 : a.yaw + (random(k) - .5) * tau
    const flying = bird && i < 5 && (fleeing || far || a.feeding && random(key + 3) < .46 || sp === 'great_tit' && random(key + 3) < .42)
    const range = flying ? fleeing ? 8 + random(k + 2) * 6 : Math.min(10, Math.max(4, Math.hypot(a.home.x - a.x, a.home.z - a.z))) :
      speed * ((fleeing ? 6.3 : 1.6) + random(k + 1) * 2.6)
    const distance = Math.round(range / stride) * stride
    const x = a.x + distance * Math.sin(yaw), z = a.z + distance * Math.cos(yaw)
    const margin = clearance(sp)
    if (a.swimming ? !waterSpot(ground, x, z, margin) : !isSafeWildlifeSpot(ground, x, z, margin).ok) continue
    if (crowded(a, x, z, list, true)) continue
    const target = {x, z, y:a.swimming ? a.y : ground.surface(x, z).y}
    if (flying && !takeOff(ground, a, target, distance, k + 5)) continue
    a.target = target
    a.state = flying ? 'fly' : fleeing ? 'flee' : 'move'
    if (!a.swimming) a.phase = 0
    return true
  }
  return false
}

function rest(a: Animal) {
  a.state = 'idle'
  a.wait = 1.15 + random(a.seed + a.choice * 137 + 43) * 5
  a.target = {x:a.x, y:a.y, z:a.z}
  if (!a.swimming) a.phase = 0
}

export function stepAnimal(ground: Habitat, a: Animal, dt: number, threats: readonly WildlifeThreat[], list: readonly Animal[]) {
  if (a.flight) {
    fly(a, a.flight, dt)
    if (!a.flight) {
      rest(a)
      a.cooldown = 1.5
      updateSlope(ground, a)
    }
    return
  }
  a.cooldown -= dt
  if (a.cooldown <= 0 && a.state !== 'alert' && a.state !== 'flee') {
    const danger = nearest(a, threats)
    if (danger) {
      a.state = 'alert'
      a.wait = .06 + random(a.seed + 51) * .23
      a.bearing = danger.x === a.x && danger.z === a.z ? a.yaw : Math.atan2(a.x - danger.x, a.z - danger.z)
      a.cooldown = 1.5
    }
  }
  if (a.state === 'idle' || a.state === 'alert') {
    const fleeing = a.state === 'alert'
    a.phase += dt * (a.swimming ? .23 : isBird(a.species) ? .39 : .21)
    a.wait -= dt
    if (a.wait <= 0 && !choose(ground, a, list, fleeing)) rest(a)
    return
  }
  const dx = a.target.x - a.x, dz = a.target.z - a.z
  const distance = Math.hypot(dx, dz)
  const speed = wildlife[a.species].speed * (a.state === 'flee' ? 1.95 : 1)
  const turning = angle(Math.atan2(dx, dz) - a.yaw)
  const rate = a.swimming ? 2.5 : a.state === 'flee' ? 12 : 5.2
  a.yaw += Math.max(-rate * dt, Math.min(rate * dt, turning))
  const step = Math.min(distance, speed * dt * Math.max(0, Math.cos(turning)))
  if (!step || !distance) return
  const x = a.x + step * dx / distance, z = a.z + step * dz / distance
  const r = clearance(a.species)
  const safe = a.swimming ? waterSpot(ground, x, z, r) : isSafeWildlifeSpot(ground, x, z, r).ok
  if (!safe || crowded(a, x, z, list, false)) {
    rest(a)
    return
  }
  a.x = x
  a.z = z
  if (a.swimming) a.phase += dt * .44
  else {
    a.y = ground.surface(x, z).y
    a.phase += step / strideLength(a.species)
    if (a.d2 < 625) updateSlope(ground, a)
  }
  if (step === distance) rest(a)
}
