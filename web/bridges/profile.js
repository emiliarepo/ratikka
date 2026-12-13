// Distances follow outbound chainage. The short Palosaari span is a continuation
// of the cable bridge cross-section, with no ramp or joint at the shared end.
export const crown = b => b.kind === 'cable' || (b.kind === 'passage' && b.left < 5)
export const length = b => b.b - b.a
const fade = u => {
  const t = Math.min(1, Math.max(0, u))
  return t*t*(3-2*t)
}

export function profile(b, s) {
  const end = length(b)-s
  const ramp = fade((crown(b) ? (b.kind === 'cable' ? end : s) : Math.min(s,end))/7)
  const left = b.left
  let right = b.right
  const strips = []
  let x = -left
  function lane(to, kind, color, start=0, finish=start, map='grain') {
    strips.push({a:x,b:to,kind,color,low:-.035+start*ramp,high:-.035+finish*ramp,map})
    x = to
  }
  const track = (to, color=0xd2cbbb) => {
    if(!b.heights)return lane(to,'track',color)
    const h=b.heights,n=h.length-1,u=n*Math.max(0,Math.min(1,s/length(b)))
    const i=Math.min(n-1,Math.floor(u))
    const [a,c]=h[i].map((v,j)=>-.035+v+(h[i+1][j]-v)*(u-i))
    for(const [edge,low,high] of [[-.48,a,a],[.48,a,c],[to,c,c]]){
      strips.push({a:x,b:edge,kind:'track',color,low,high,map:'grain'})
      x=edge
    }
  }
  const paving = (to,h,color=0x9d9a95) => lane(to,'walk',color,h,h,'pave')
  const road = to => lane(to,'road',0x555458)
  const cycle = (to,h,fall=0) => lane(to,'cycle',0xad5142,h,h+fall)
  if (b.kind === 'granite') {
    paving(-6.65,.135,0xa69b90)
    road(-3.15); track(3.15,0x646263); road(6.65)
    paving(right,.135,0xa69b90)
  } else if (b.kind === 'slab') {
    lane(-4.2,'walk',0x858383,-.055,0)
    paving(-3.2,.06); track(3.2); paving(4.2,.06)
    cycle(8.2,-.04,-.09); lane(right,'walk',0x848286,-.025,.045)
  } else if (b.kind === 'finken') {
    paving(-7.35,.055); cycle(-4.35,-.06,.06); paving(-3.45,.065)
    track(3.45,0x888684); paving(4.25,.065); paving(right,.105,0xb6b1a9)
  } else if (crown(b)) {
    const d = Math.abs(s-b.pylon)
    const bend = b.kind === 'cable' ? fade((50-d)/39) : 0
    const plaza = b.kind === 'cable' ? fade((161-d)/54) : 0
    right += 3.5*plaza+.5*bend
    track(4.55)
    lane(5.3+3.75*bend,'divider',0x98958e,-.045,-.49,'pave')
    cycle(8.3+3.6*bend,-.49,-.07)
    lane(right,'walk',0xada69c,-.5,-.455,'pave')
  } else {
    paving(-10.5,.14); road(-3.65); track(3.65,0x807f78)
    road(7.05); cycle(10,.12); paving(right,.17)
  }
  return {left,right,strips}
}

export function section(b,s,x) {
  const {left,right,strips} = profile(b,s)
  const lane = strips.find(l => x<=l.b) || strips.at(-1)
  const t = Math.max(0,Math.min(1,(x-lane.a)/(lane.b-lane.a)))
  const y = lane.low+(lane.high-lane.low)*t
  const post = b.kind==='granite' && [.65,16.5,37.5,58.5,length(b)-.65].some(d=>Math.abs(s-d)<.6)
  const margin = b.kind==='granite' ? (post ? .82 : .53) : .33
  const bench = b.kind === 'cable' && [68,91].some(d=>Math.abs(Math.abs(s-b.pylon)-d)<1.9)
  const blocked = s<0 || s>length(b) || x<=-left+margin || x>=right-(crown(b) ? .52 : margin) ||
    lane.kind==='divider' || (crown(b) && x>4.31 && x<=4.55) || (bench && x>right-1.42)
  return {y,left,right,kind:lane.kind,blocked}
}
