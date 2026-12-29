import type {Bridge} from '../ground/spatial.js'
import {groundPalette} from '../ground/colours.js'

export type Lane='walk'|'road'|'cycle'|'track'|'divider'
type Paving='grain'|'pave'
export interface Strip {
  a:number; b:number; low:number; high:number
  kind:Lane; color:number; map:Paving
}
type PathEnd=[number,number,number] // road edge, cycle edge, outer pavement
export interface DeckProfile extends Bridge {
  pairedPaths?:[[PathEnd,PathEnd],[PathEnd,PathEnd]]
  surface?:{rows:number[][]; bands:[Lane,number,Paving][]}
  heights?:[number,number][]
}
export interface RenderBridge extends DeckProfile {name:string; piers:number[]}

export function pylon(b:Bridge){
  if(b.pylon===undefined)throw new Error('Missing cable bridge pylon')
  return b.pylon
}

// Distances follow outbound chainage. The short Palosaari span is a continuation
// of the cable bridge cross-section, with no ramp or joint at the shared end.
export const crown = (b:Pick<Bridge,'kind'|'left'>) => b.kind === 'cable' || (b.kind === 'passage' && b.left < 5)
// Published cities carry the older, bluish asphalt of each deck.
const street = groundPalette[7], cycleway = groundPalette[24]
const asphalt = new Map([[0x68696d,street],[0x848588,cycleway]])
export const length = (b:Pick<Bridge,'a'|'b'>) => b.b - b.a
const fade = (u:number) => {
  const t = Math.min(1, Math.max(0, u))
  return t*t*(3-2*t)
}

// All clients share these longitudinal cuts. Exact compiled rows also drive
// the offline clearance pass and are readable without this runtime.
export function stations(b:DeckProfile){
  if(b.surface)return b.surface.rows.map(q=>q[0])
  const L=length(b), cuts=new Set([0,L])
  for(let i=1;i<b.points.length-1;i++)cuts.add(i*L/(b.points.length-1))
  for(const s of [1,3,5,7,L-7,L-5,L-3,L-1])cuts.add(s)
  return [...cuts].sort((a,b)=>a-b)
}

export function profile(b:DeckProfile, s:number) {
  if(b.surface){
    const {rows,bands}=b.surface
    let low=0,high=rows.length-1
    while(high-low>1){
      const k=(low+high)>>>1
      if(rows[k][0]>s)high=k
      else low=k
    }
    const a=rows[low],z=rows[high],t=Math.max(0,Math.min(1,(s-a[0])/(z[0]-a[0])))
    const val=(i:number)=>a[i]+t*(z[i]-a[i])
    const strips=bands.map(([kind,color,map],j)=>{
      const i=1+j*4
      const harmonized=kind==='cycle'&&((color>>16)&255)-((color>>8)&255)>60?0x995646:asphalt.get(color)??color
      return {a:val(i),b:val(i+1),low:val(i+2),high:val(i+3),kind,color:harmonized,map}
    })
    return {strips,left:-strips[0].a,right:strips[strips.length-1].b}
  }
  const end = length(b)-s
  const ramp = fade((crown(b) ? (b.kind === 'cable' ? end : s) : Math.min(s,end))/7)
  const left = b.left
  let right = b.right
  const strips:Strip[] = []
  let x = -left
  function lane(to:number, kind:Lane, color:number, start=0, finish=start, map:Paving='grain') {
    strips.push({a:x,b:to,kind,color,low:-.035+start*ramp,high:-.035+finish*ramp,map})
    x = to
  }
  const track = (to:number, color=0xd2cbbb) => {
    if(!b.heights)return lane(to,'track',color)
    const h=b.heights,n=h.length-1,u=n*Math.max(0,Math.min(1,s/length(b)))
    const i=Math.min(n-1,Math.floor(u))
    const [a,c]=h[i].map((v,j)=>-.035+v+(h[i+1][j]-v)*(u-i))
    for(const [edge,low,high] of [[-.48,a,a],[.48,a,c],[to,c,c]]){
      strips.push({a:x,b:edge,kind:'track',color,low,high,map:'grain'})
      x=edge
    }
  }
  const paving = (to:number,h:number,color=0xb0aba2) => lane(to,'walk',color,h,h,'pave')
  const road = (to:number) => lane(to,'road',street)
  const cycle = (to:number,h:number,fall=0) => lane(to,'cycle',0x995646,h,h+fall)
  if (b.kind === 'granite') {
    // Separate paved cycle strips continue onto both bridge approaches.
    lane(-9.01,'walk',0x96948f,.128,.145)
    lane(-6.95,'cycle',cycleway,.145,.143)
    road(-3.15); track(3.15,street); road(6.95)
    lane(9.01,'cycle',cycleway,.143,.145)
    lane(right,'walk',0x96948f,.145,.128)
  } else if (b.kind === 'slab') {
    lane(-4.2,'walk',0x92918e,-.055,0)
    paving(-3.2,.06); track(3.2); paving(4.2,.06)
    cycle(8.2,-.04,-.09); lane(right,'walk',0x92918e,-.025,.045)
  } else if (b.kind === 'finken') {
    paving(-7.35,.055); cycle(-4.35,-.06,.06); paving(-3.45,.065)
    track(3.45,0x888684); paving(4.25,.065); paving(right,.105,0xb6b1a9)
  } else if (crown(b)) {
    const d = b.kind==='cable'?Math.abs(s-pylon(b)):0
    const bend = b.kind === 'cable' ? fade((50-d)/39) : 0
    const plaza = b.kind === 'cable' ? fade((161-d)/54) : 0
    right += 3.5*plaza+.5*bend
    track(4.55)
    lane(5.3+3.75*bend,'divider',0x98958e,-.045,-.49,'pave')
    cycle(8.3+3.6*bend,-.49,-.07)
    lane(right,'walk',0xada69c,-.5,-.455,'pave')
  } else if (b.pairedPaths) {
    const [[li,lo,lw],[ri,ro,rw]]=b.pairedPaths.map(([a,z])=>a.map((x,i)=>x+(z[i]-x)*s/length(b)))
    if(b.pairedPaths[0].every(e=>left-e[2]>.33))lane(-lw,'divider',0x98958e,.14)
    paving(-lo,.14)
    lane(-li,'cycle',cycleway)
    road(-3.65); track(3.65,0x807f78); road(ri)
    lane(ro,'cycle',cycleway)
    if(b.pairedPaths[1].every(e=>right-e[2]>.33)){
      paving(rw,.14); lane(right,'divider',0x98958e,.14)
    }else paving(right,.14)
  } else {
    paving(-10.5,.14); road(-3.65); track(3.65,0x807f78)
    road(7.05); cycle(10,.12); paving(right,.17)
  }
  return {left,right,strips}
}

export function section(b:DeckProfile,s:number,x:number) {
  const {left,right,strips} = profile(b,s)
  const lane = strips.find(l => x<=l.b) || strips[strips.length-1]
  const t = Math.max(0,Math.min(1,(x-lane.a)/(lane.b-lane.a)))
  const y = lane.low+(lane.high-lane.low)*t
  const post = b.kind==='granite' && [.65,16.5,37.5,58.5,length(b)-.65].some(d=>Math.abs(s-d)<.6)
  const margin = b.kind==='granite' ? (post ? .82 : .53) : .33
  const bench = b.kind === 'cable' && [68,91].some(d=>Math.abs(Math.abs(s-pylon(b))-d)<1.9)
  const blocked = s<0 || s>length(b) || x<=-left+margin || x>=right-(crown(b) ? .52 : margin) ||
    lane.kind==='divider' || (crown(b) && x>4.31 && x<=4.55) || (bench && x>right-1.42)
  return {y,left,right,kind:lane.kind,blocked}
}
