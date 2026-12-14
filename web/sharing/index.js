// @ts-check
/** @typedef {[number, number]} Knot */
/** @typedef {{owner: string, other: string, knots: Knot[]}} Span */
/** @typedef {[string,string,number,number]} Conflict */
/** @typedef {{version: number, spans: Span[], crossings?: Conflict[]}} Sharing */

/** @param {Knot[]} knots @param {number} s */
function interpolate(knots, s) {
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

/** @param {Sharing | null} [data] */
export function createSharing(data) {
  if (data != null && data.version !== 1) throw new Error('Unsupported rail sharing version')
  /** @type {Map<string, Map<string, Knot[][]>>} */
  const pairs = new Map()
  /** @type {Map<string, Knot[][]>} */
  const secondary = new Map()

  /** @param {string} from @param {string} to @param {Knot[]} knots */
  function add(from, to, knots) {
    const targets = pairs.get(from) ?? new Map()
    const tables = targets.get(to) ?? []
    tables.push(knots)
    targets.set(to, tables)
    pairs.set(from, targets)
  }

  for (const {owner, other, knots} of data?.spans ?? []) {
    if (owner === other || knots.length < 2 || knots.some(([x, y], i) =>
      !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 ||
      (i > 0 && (x <= knots[i-1][0] || y <= knots[i-1][1])))) {
      throw new Error('Invalid shared rail stations')
    }
    /** @type {Knot[]} */
    const reverse = knots.map(([x, y]) => [y, x])
    add(owner, other, knots)
    add(other, owner, reverse)
    const covered = secondary.get(other) ?? []
    covered.push(reverse)
    secondary.set(other, covered)
  }
  for (const targets of pairs.values()) {
    for (const tables of targets.values()) tables.sort((a, b) => a[0][0] - b[0][0])
  }

  /** @param {string} from @param {string} to */
  function ranges(from, to) {
    return pairs.get(from)?.get(to) ?? []
  }

  /** @param {string} from @param {string} to @param {number} s */
  function map(from, to, s) {
    if (!Number.isFinite(s)) return null
    for (const knots of ranges(from, to)) {
      const t = interpolate(knots, s)
      if (t !== null) return t
    }
    return null
  }

  /** @param {string} key @param {number} s */
  function owner(key, s) {
    if (!Number.isFinite(s)) return false
    const tables = secondary.get(key)
    if (!tables) return true
    for (const knots of tables) {
      if (knots[0][0] <= s && s <= knots[knots.length-1][0]) return false
    }
    return true
  }

  /** @type {Map<string,Map<string,Knot[]>>} */
  const diamonds=new Map()
  /** @param {string} a @param {string} b @param {number} s @param {number} t */
  function conflict(a,b,s,t){
    const from=diamonds.get(a)??new Map()
    const rows=from.get(b)??[]
    rows.push([s,t])
    from.set(b,rows)
    diamonds.set(a,from)
  }
  for(const [a,b,s,t] of data?.crossings??[]){
    if(a===b||![s,t].every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid rail crossing')
    conflict(a,b,s,t)
    conflict(b,a,t,s)
  }
  return {owner, map, ranges, diamonds}
}
