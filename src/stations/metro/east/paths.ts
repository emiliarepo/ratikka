import { escalatorSpeed } from '../../parts/escalator/index.js'
import type { Point } from '../../parts/platforms/frame.js'

type XY = [x:number, z:number, radius?:number]
interface Door { entrance:string; x:number; y:number; z:number; bearing:number }
interface Straight { start:number; end:number }
interface Segment { s:number; x:number; z:number; heading:number; radius:number }

// Local public-route control points adapted from the packed OSM connection audit.
// The street camera must keep the original swept approach and the last tangent
// must enter the playable deck. See docs/metro-stations-east.md for deviations.
export function eastSpine(point:Door, landing:Point) {
  const [x,y,z] = landing
  const heading = point.bearing + Math.PI
  function lead(m:number):XY {
    return [point.x+m*Math.sin(heading),point.z-m*Math.cos(heading)]
  }

  // Fillet surveyed corners analytically so motion, handrails and floor use
  // the same arc length and continuous (unwrapped) heading in both directions.
  function path(...via:XY[]) {
    const p:XY[] = [[point.x,point.z], ...via, [x,z]]
    const parts:Segment[] = [], lines:Straight[] = []
    let s=0, angle=heading, previousCut=0
    for (let i=1;i<p.length;i++) {
      const [ax,az]=p[i-1], [bx,bz]=p[i]
      const target=i===p.length-1 ? angle : Math.atan2(p[i+1][0]-bx,bz-p[i+1][1])
      const radius=p[i][2]??3.45
      const turn=Math.atan2(Math.sin(target-angle),Math.cos(target-angle))
      const cut=radius*Math.tan(Math.abs(turn)/2)
      const length=Math.hypot(bx-ax,bz-az)-previousCut-cut
      if (length<0) throw Error('Overlapping station turns: '+point.entrance+' leg '+i)
      parts.push({s,x:ax+previousCut*Math.sin(angle),z:az-previousCut*Math.cos(angle),heading:angle,radius:0})
      lines.push({start:s,end:s+length})
      s+=length
      if (cut>0) {
        parts.push({s,x:bx-cut*Math.sin(angle),z:bz+cut*Math.cos(angle),heading:angle,radius:Math.sign(turn)*radius})
        s+=radius*Math.abs(turn)
      }
      angle+=turn
      previousCut=cut
    }
    const length=s, breaks=[...parts.map(p=>p.s),length]
    function anchor(at:number) {
      if (at>=length) return {px:x,pz:z,bearing:angle}
      const q=parts.findLast(p=>p.s<=at)!
      const d=at-q.s, a=q.heading, r=q.radius
      if (!r) return {px:q.x+d*Math.sin(a),pz:q.z-d*Math.cos(a),bearing:a}
      const bearing=a+d/r
      return {px:q.x+r*(Math.cos(a)-Math.cos(bearing)),
        pz:q.z+r*(Math.sin(a)-Math.sin(bearing)),bearing}
    }
    const flights:{s:number;run:number;base:number;rise:number;speed:number}[]=[]
    let level=point.y
    function flight(leg:number,to:number,run:number,after?:number) {
      const {start,end}=lines[leg]
      const s=start+(after??(end-start-run)/2)
      const rise=to-level
      if (s-start<.1||end-s-run<.1) throw Error('Short station flight: '+point.entrance+' leg '+leg)
      flights.push({s,run,rise,base:level,speed:escalatorSpeed(run,Math.abs(rise))})
      level=to
    }
    function hall(leg:number,from:number,to:number) {
      const line=lines[leg]
      if (from<0||to>line.end-line.start) throw Error('Short hall: '+point.entrance)
      return {length,breaks,flights,anchor,hallSpan:{start:line.start+from,end:line.start+to}}
    }
    return {lines,flight,hall,anchor}
  }

  switch (point.entrance) {
    // Hakaniemi: the two separate concourses connect via the long bank
    // and a transverse lower passage to a short final flight on the island.
    case 'n189412266': {
      const route=path(lead(7.5),[201,-1287],[220,-1287],[212,-1230],[225.7,-1230])
      route.flight(1,2.1,8.2)
      route.flight(3,-18.7,46.5)
      route.flight(5,y,5.6,.38)
      return route.hall(2,.45,10.96)
    }
    case 'n189415882': {
      const route=path(lead(16),[217.81,-1080.29],[216.76,-1117.76],[231.19,-1118.38])
      route.flight(0,-2.1,10.8,2.5)
      route.flight(2,-17.4,29)
      route.flight(4,y,8.8,1.3)
      return route.hall(1,.8,13.2)
    }
    // Sörnäinen: converge in world coordinates before the common ticket
    // hall, then keep the same lower-bank axis regardless of chosen exit.
    case 'n12045265830':
    case 'n12045265841':
    case 'n269301672':
    case 'n249348929':
    case 'n249348934': {
      // Before the turn, the shared room runs WEST along Helsinginkatu.
      // Keep A parallel on the south side. B uses a fitted sloping approach
      // rather than a vertical lift so the existing walker can take it.
      const north=-2006.1, cross:XY=[849.212,-1997.579]
      const street:Record<string,XY[]>={
        n12045265830:[lead(25),[838,north]],
        n12045265841:[lead((point.z-north)/Math.cos(heading))],
        n269301672:[lead(8),[880,-2010],cross,[842,north]],
        n249348929:[lead(16),cross,[842,north]],
        n249348934:[lead(9),[868.96,-1977],cross,[842,north]],
      }
      const approach=street[point.entrance]
      const route=path(...approach,[812.7,north,5.75])
      const n=approach.length
      if(n===1) route.flight(0,15.2,9.05,2.1)
      else if(n===2) route.flight(0,15.2,13.3,5.1)
      else if(n===3) route.flight(0,15.2,10.6,2.2)
      else route.flight(2,15.2,13)
      // Photos put the bank just around the turn. Use a longer enclosed
      // platform approach rather than adding 45 m of unbroken ticket hall.
      route.flight(n+1,y,49,5.15)
      const {start,end}=route.lines[n]
      return route.hall(n,route.anchor(start).px-832.4,end-start-.05)
    }
    // REDI: the public ground-level approach precedes the two-stage
    // ascent. Unfold the compact stairs into two opposite straight runs
    // (the walker cannot traverse stacked turns). Never link upper decks.
    case 'n1110673069':
    case 'n1721173720': {
      const north=point.entrance==='n1110673069'
      const [tx,tz]=lead((point.z-(north?-1945:-1977))/Math.cos(heading))
      const route=path([tx,tz],[tx-29,tz],[tx-29,z])
      route.flight(1,8.5,10.6,11.3)
      route.flight(3,y,10.3,1)
      return route.hall(1,.65,9.7)
    }
    case 'n733672112': {
      // A looks directly through the lower hall to the pair of belts.
      // Set the bearing in entrances/index.ts from the packed landing
      // (OSM has three successive segments on almost exactly this axis).
      const route=path()
      route.flight(0,y,11.104,14.54)
      return route.hall(0,1.15,13.07)
    }
  }
}
