import {record,list,numbers,finite} from '../core/rc.js'

export type Knot = [number,number]
export interface Span {owner:string, other:string, knots:Knot[]}
export type Conflict = [string,string,number,number]
export interface Sharing {version:1, spans:Span[], crossings?:Conflict[]}
export type RailSharing = ReturnType<typeof createSharing>

function key(value: unknown): value is string {
  return typeof value==='string' && value.length>0
}

export function checkSharing(data: unknown): asserts data is Sharing {
  if(!record(data)||data.version!==1)throw Error('Unsupported rail sharing version')
  if(!list(data.spans))throw Error('Invalid shared rail spans')
  for(const span of data.spans){
    if(!record(span)||!key(span.owner)||!key(span.other)||span.owner===span.other||
       !list(span.knots)||span.knots.length<2)throw Error('Invalid shared rail stations')
    let x=-1,y=-1
    for(const pair of span.knots){
      if(!numbers(pair)||pair.length!==2||pair[0]<0||pair[1]<0||pair[0]<=x||pair[1]<=y)
        throw Error('Invalid shared rail stations')
      x=pair[0]
      y=pair[1]
    }
  }
  if(data.crossings===undefined)return
  if(!list(data.crossings))throw Error('Invalid rail crossings')
  for(const row of data.crossings){
    if(!list(row)||row.length!==4||!key(row[0])||!key(row[1])||row[0]===row[1]||
       !finite(row[2])||row[2]<0||!finite(row[3])||row[3]<0)throw Error('Invalid rail crossing')
  }
}

function interpolate(knots: Knot[], s: number) {
  let lo = 0, hi = knots.length - 1
  if (s < knots[lo][0] || s > knots[hi][0]) return null
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    if (knots[mid][0] <= s) lo = mid
    else hi = mid
  }
  const [a, x] = knots[lo], [b, y] = knots[hi]
  if (s === b) return y
  return x + (s - a) / (b - a) * (y - x)
}

export function createSharing(data?: unknown) {
  if (data != null) checkSharing(data)
  const pairs = new Map<string,Map<string,Knot[][]>>()
  const secondary = new Map<string,Knot[][]>()

  function add(from: string, to: string, knots: Knot[]) {
    const targets = pairs.get(from) ?? new Map<string,Knot[][]>()
    const tables = targets.get(to) ?? []
    tables.push(knots)
    targets.set(to, tables)
    pairs.set(from, targets)
  }

  for (const {owner, other, knots} of data?.spans ?? []) {
    const reverse: Knot[] = knots.map(([x, y]) => [y, x])
    add(owner, other, knots)
    add(other, owner, reverse)
    const covered = secondary.get(other) ?? []
    covered.push(reverse)
    secondary.set(other, covered)
  }
  for (const targets of pairs.values()) {
    for (const tables of targets.values()) tables.sort((a, b) => a[0][0] - b[0][0])
  }

  function ranges(from: string, to: string) {
    return pairs.get(from)?.get(to) ?? []
  }

  function map(from: string, to: string, s: number) {
    if (!Number.isFinite(s)) return null
    for (const knots of ranges(from, to)) {
      const t = interpolate(knots, s)
      if (t !== null) return t
    }
    return null
  }

  function owner(key: string, s: number) {
    if (!Number.isFinite(s)) return false
    const tables = secondary.get(key)
    if (!tables) return true
    for (const knots of tables) {
      if (knots[0][0] <= s && s <= knots[knots.length-1][0]) return false
    }
    return true
  }

  const diamonds=new Map<string,Map<string,Knot[]>>()
  function conflict(a: string,b: string,s: number,t: number){
    const from=diamonds.get(a)??new Map<string,Knot[]>()
    const rows=from.get(b)??[]
    rows.push([s,t])
    from.set(b,rows)
    diamonds.set(a,from)
  }
  for(const [a,b,s,t] of data?.crossings??[]){
    conflict(a,b,s,t)
    conflict(b,a,t,s)
  }
  return {owner, map, ranges, diamonds}
}
