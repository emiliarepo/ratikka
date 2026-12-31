import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,cos,dot,float,floor,fract,ivec2,max,normalize,select,sin,smoothstep,uint,uvec4,vec2} from 'three/tsl'
import {among} from '../../../render/gpu/nodes.js'
import {BELOW,LEVEL,LINE_REACH,LINE_SCALE,LINE_SIDE,LOW,LOWERED,NOTHING,RAISED,RUN} from './lines.js'
import {verge} from './shader.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type Four=Node<'vec4'>

const CORNERS=[[0,0],[1,0],[0,1],[1,1]] as const
const isRoad=(id:F)=>among(id,7,22,25)

/** The lines of lines.ts lie below the map of edges, in the same texture, because the ground has no texture to spare. */
export function linesOf(edges:TextureNode,side:Node<'int'>){
  const word=(at:Node<'ivec2'>,layer:number)=>{
    const n=at.y.mul(LINE_SIDE).add(at.x).mul(2).add(layer)
    const b=uvec4((edges.load(ivec2(n.mod(side),side.add(n.div(side)))) as unknown as Four).mul(255).add(.5))
    return b.x.bitOr(b.y.shiftLeft(uint(8))).bitOr(b.z.shiftLeft(uint(16))).bitOr(b.w.shiftLeft(uint(24))).toVar()
  }
  const bits=(v:Node<'uint'>,from:number,count:number)=>float(v.shiftRight(uint(from)).bitAnd(uint(2**count-1)))
  /** The four texels round a place, in metres from the corner of the tile. The place lies `off` them, and each weighs `share`. */
  function around(at:V2,layer:number){
    const grid=at.mul(LINE_SCALE).add(.5).clamp(0,LINE_SIDE-1.001).toVar(),cell=ivec2(floor(grid)).toVar(),f=fract(grid).toVar()
    return CORNERS.map(([x,z])=>{
      const v=word(cell.add(ivec2(x,z)),layer),off=f.sub(vec2(x,z)).div(LINE_SCALE)
      const turn=bits(v,10,10).mul(Math.PI/512).toVar(),way=vec2(cos(turn),sin(turn)).toVar()
      return {v,way,off,away:bits(v,0,10).div(1023).mul(2).sub(1).mul(LINE_REACH).add(dot(way,off)).toVar(),
        share:(x?f.x:f.x.oneMinus()).mul(z?f.y:f.y.oneMinus()).toVar()}
    })
  }
  /** The kerb nearest to a place. `away` is negative on the road, `way` points to the pavement and `along` counts metres.
   * Where it is `mapped`, the map brings the stone and none is `laid` here. */
  function kerbAt(at:V2){
    const four=around(at,0),best=float(0).toVar(),first=float(0).toVar(),lead=vec2(0).toVar(),start=float(0).toVar(),road=float(7).toVar()
    for(const c of four)If(c.v.notEqual(uint(0)).and(c.share.greaterThan(best)),()=>{
      best.assign(c.share)
      lead.assign(c.way)
      // Without a kind of road here, the map brings the stone and the road stands where the stone would.
      const own=bits(c.v,22,2),kind=select(own.equal(0),bits(c.v,20,2),own)
      road.assign(select(kind.equal(1),7,select(kind.equal(2),22,25)))
    })
    // A stone of the map has its height in the place of the metres along the row.
    const metres=(c:(typeof four)[number])=>bits(c.v,24,8).mul(RUN/256).add(dot(c.off,vec2(c.way.y,c.way.x.negate()))),brought=(c:(typeof four)[number])=>bits(c.v,22,2).equal(0)
    for(const c of four)If(c.v.notEqual(uint(0)).and(brought(c).not()).and(c.share.greaterThan(first)),()=>{
      first.assign(c.share)
      start.assign(metres(c))
    })
    const known=best.greaterThan(0),sum=float(0).toVar(),away=float(0).toVar(),way=vec2(0).toVar(),tall=float(0).toVar(),laid=float(0).toVar(),level=float(0).toVar(),mapped=float(0).toVar(),more=float(0).toVar(),counted=float(0).toVar()
    If(known,()=>{
      for(const c of four){
        // The far side of an island has a line of its own. Both sides of a sharp corner count, or the stone would break off there.
        const w=c.share.mul(select(c.v.notEqual(uint(0)).and(dot(c.way,lead).greaterThan(-.2)),1,0)).toVar(),map=brought(c).toVar(),what=bits(c.v,20,2).toVar(),between=bits(c.v,0,1).equal(1).toVar(),kind=select(map,NOTHING,select(between,RAISED,what)).toVar()
        sum.addAssign(w)
        away.addAssign(w.mul(c.away))
        way.addAssign(c.way.mul(w))
        tall.addAssign(w.mul(select(map,bits(c.v,24,8).div(255),select(between,what.add(1).mul((1-LOW)/5).add(LOW),select(kind.equal(RAISED),1,select(kind.equal(LOWERED),LOW,0))))))
        laid.addAssign(w.mul(select(kind.equal(NOTHING),0,1)))
        mapped.addAssign(w.mul(select(map,1,0)))
        level.addAssign(w.mul(select(kind.equal(LEVEL),1,0)))
        const s=metres(c).sub(start),row=select(map,0,w).toVar()
        counted.addAssign(row)
        more.addAssign(row.mul(s.sub(floor(s.div(RUN).add(.5)).mul(RUN))))
      }
      for(const part of [away,tall,laid,level,mapped])part.divAssign(sum)
      more.divAssign(counted.max(1e-4))
      way.assign(normalize(way))
    })
    return {known,away,way,tall,road,along:start.add(more),laid:known.and(laid.greaterThan(.5)),level:level.greaterThan(.5),mapped:known.and(mapped.greaterThan(.5))}
  }
  /** The nearest border between two materials beside the road: `before` where `away` is below 0, `after` behind it. */
  function seamAt(at:V2){
    const four=around(at,1),best=float(0).toVar(),pair=uint(0).toVar(),lead=vec2(0).toVar()
    for(const c of four)If(c.v.notEqual(uint(0)).and(c.share.greaterThan(best)),()=>{
      best.assign(c.share)
      pair.assign(c.v.shiftRight(uint(20)))
      lead.assign(c.way)
    })
    const away=float(0).toVar(),way=vec2(0).toVar(),sum=float(0).toVar()
    for(const c of four){
      const w=c.share.mul(select(c.v.shiftRight(uint(20)).equal(pair).and(dot(c.way,lead).greaterThan(.3)),1,0)).toVar()
      sum.addAssign(w)
      away.addAssign(w.mul(c.away))
      way.addAssign(c.way.mul(w))
    }
    const id=(from:number)=>{const code=bits(pair,from,6);return select(code.equal(32),255,code.sub(1)).toVar()}
    const before=id(0),after=id(6)
    return {known:best.greaterThan(0).and(before.greaterThanEqual(0)).and(after.greaterThanEqual(0)),away:away.div(max(sum,.0001)).toVar(),way,before,after}
  }
  return {kerbAt,seamAt}
}
export type Lines=ReturnType<typeof linesOf>

/** `turf` is .5 at the edge of a lawn and falls by this much in a metre, so that it knows the edge as far as bare earth reaches into the grass. */
export const FRINGE=1.25
/** What the map of edges found at a place, put right by the traced lines. `grid` is its texels to a metre, and `creep` is how many metres grass reaches over its edge. */
export function settle(lines:Lines,at:V2,found:{id:F;second:F;blend:F;turf:F;drainage:F;kerb:F},grid:F,across:V2,down:V2,creep:F){
  const {id,second,blend,turf,drainage,kerb}=found,road=isRoad(id).toVar(),joint=float(0).toVar()
  const line=lines.kerbAt(at),seam=lines.seamAt(at)
  const edge=(away:F,way:V2)=>smoothstep(0,max(abs(dot(way,across)).add(abs(dot(way,down))),.0013),abs(away)).oneMinus().mul(.5)
  const lawn=(away:F)=>select(verge(id,second),float(.5).sub(abs(away).mul(FRINGE)).max(0),0)
  // Without a line the way to the edge comes in squares of the map.
  turf.assign(select(turf.greaterThan(0),float(.5).sub(float(.5).sub(turf).div(grid).mul(FRINGE)).max(0),0))
  const kerbed=line.laid.or(line.mapped).toVar()
  drainage.assign(select(kerbed,smoothstep(.04,.77,abs(line.away).div(.48).oneMinus()),0))
  kerb.assign(select(kerbed,line.away,1))
  const beside=select(line.known,line.away.greaterThanEqual(select(line.mapped,BELOW,0)),road.not()).toVar()
  If(beside,()=>{
    If(seam.known,()=>{
      const green=(v:F)=>v.lessThan(3.5)
      const away=seam.away.add(select(verge(seam.before,seam.after),select(green(seam.before),creep.negate(),creep),0)).toVar(),first=away.lessThan(0).toVar()
      id.assign(select(first,seam.before,seam.after))
      second.assign(select(first,seam.after,seam.before))
      const differ=seam.before.notEqual(seam.after)
      blend.assign(select(differ,edge(away,seam.way),0))
      turf.assign(select(differ,lawn(away),0))
      const hard=(v:F)=>among(v,6,8,10,11,12,16,19,23,24)
      joint.assign(select(differ.and(hard(id)).and(hard(second)),smoothstep(.004,max(abs(dot(seam.way,across)).add(abs(dot(seam.way,down))),.004).add(.006),abs(away)).oneMinus(),0))
    }).ElseIf(road,()=>{id.assign(second)})
  }).ElseIf(road.not(),()=>{
    id.assign(line.road)
    blend.assign(0)
    turf.assign(0)
  })
  // Without a stone between them, grass and road meet at the line itself.
  If(line.known.and(line.laid.not()).and(abs(line.away).lessThan(.3)),()=>{
    const other=select(beside,line.road,select(seam.known,select(seam.away.lessThan(0),seam.before,seam.after),second)).toVar()
    const own=edge(line.away,line.way).toVar()
    If(own.greaterThanEqual(blend).or(verge(id,other)),()=>{
      second.assign(other)
      blend.assign(own)
      turf.assign(max(turf,lawn(line.away)))
    })
  })
  return {joint,line}
}
