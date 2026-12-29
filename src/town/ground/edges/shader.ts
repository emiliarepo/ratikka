import {initialLevel} from '../../../render/levels.js'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,bool,clamp,dFdx,dFdy,dot,float,floor,fract,int,ivec2,length,max,min,mix,select,smoothstep,step,vec2,vec4} from 'three/tsl'
import {among} from '../../../render/gpu/nodes.js'

type F=Node<'float'>
type Four=Node<'vec4'>

/** The low cover between shrubs also meets the street, often in
 * narrow planting beds. Leave raised strips and the kerb stone clear. */
export function verge(a:F,b:F){
  const path=max(a,b),green=min(a,b)
  return green.lessThan(1.5).or(green.equal(3)).and(path.greaterThanEqual(6).and(path.lessThanEqual(11))
    .or(among(path,13,19)).or(path.greaterThanEqual(22).and(path.lessThanEqual(25))))
}

const parts=(v:Four)=>[v.x,v.y,v.z,v.w]
const sum=(v:Four)=>dot(v,vec4(1))
/** One in each part that holds this material. */
const holds=(ids:Four,id:F|number)=>step(abs(ids.sub(id)),vec4(.5))
/** The tens and the ones of a strip's code are its two crossings, in tenths of the side. */
const pairOf=(code:F)=>fract(code.sub(34).div(100)).mul(100).add(.5).floor()
const firstOf=(pair:F)=>floor(pair.div(10)).add(.5).div(10)
const lastOf=(pair:F)=>pair.sub(floor(pair.div(10)).mul(10)).add(.5).div(10)

// Follow two crossings clockwise. Their chord partitions the square.
function chord(t:Four,f:Node<'vec2'>){
  const p=select(t.x.greaterThan(0),vec2(t.x,0),select(t.y.greaterThan(0),vec2(1,t.y),vec2(t.z,1))).toVar()
  const q=select(t.w.greaterThan(0),vec2(0,t.w),select(t.z.greaterThan(0),vec2(t.z,1),vec2(1,t.y)))
  const v=q.sub(p).toVar()
  return dot(f.sub(p),vec2(v.y.negate(),v.x)).div(max(v.length(),.0001))
}

// Clip each neighbouring region to its own edge of a narrow mapped strip.
function strip(ids:Four,code:Four,t:Four,f:Node<'vec2'>){
  const curb=sum(step(vec4(34),code)).greaterThan(0).or(sum(holds(ids,12)).greaterThan(0))
  const between=select(sum(step(vec4(134),code)).greaterThan(0),float(13),select(curb,float(12),float(13))).toVar()
  const dual=step(vec4(34),code).toVar(),pairs=parts(code).map(pairOf)
  const four=(of:(pair:F)=>F)=>vec4(of(pairs[0]),of(pairs[1]),of(pairs[2]),of(pairs[3]))
  const lo=mix(t,four(firstOf),dual).toVar(),hi=mix(t,four(lastOf),dual).toVar()
  const result=between.toVar(),found=bool(false).toVar()
  for(const id of parts(ids))If(found.not().and(id.notEqual(between)),()=>{
    const same=holds(ids,id).toVar(),boundary=abs(same.sub(same.yzwx)).toVar()
    const links=boundary.mul(mix(hi,lo,same.xywx)).toVar()
    const away=chord(links,f).toVar(),mine=same.x.greaterThan(0)
    If(sum(boundary).equal(2).and(away.greaterThanEqual(0).and(mine).or(away.lessThan(0).and(mine.not()))),()=>{
      result.assign(id)
      found.assign(true)
    })
  })
  return result
}

/** Whether a strip runs from corner to corner. Where both pairs match, only a kerb or tram bed is a strip. */
const crossing=(pair:Node<'vec2'>,other:Node<'vec2'>)=>
  pair.x.equal(pair.y).and(other.x.notEqual(other.y).or(among(pair.x,12,13)))
// Such a strip leaves two corners. Cut off each of them alone, or the strip shrinks to a point.
export function diagonal(ids:Four,t:Four,f:Node<'vec2'>){
  const even=crossing(ids.xz,ids.yw).toVar(),first=select(even,vec4(0,1,0,0),vec4(1,0,0,0)).toVar()
  const cut=(corner:Four)=>chord(abs(corner.sub(corner.yzwx)).mul(t).toVar(),f).lessThan(0).xor(corner.x.greaterThan(0))
  return select(cut(first),select(even,ids.y,ids.x),select(cut(first.zwxy),select(even,ids.w,ids.z),select(even,ids.x,ids.y)))
}

const link=(u:F,code:F,left:F,right:F)=>select(code.lessThanEqual(33),select(u.lessThan(code.sub(.5).div(33)),left,right),
  select(u.lessThan(firstOf(pairOf(code))),left,select(u.greaterThan(lastOf(pairOf(code))),right,
    select(code.greaterThanEqual(134),float(13),float(12)))))

/** Metres to the kerb line around a place, more than 0 on the side of the pavement, and the way there. The compiler writes the distance only within half a metre. */
export function kerbLine(land:TextureNode,edges:TextureNode,groundUV:Node<'vec2'>){
  const grid=groundUV.add(.5).toVar(),ij=ivec2(floor(grid)).toVar(),f=fract(grid).toVar()
  const at=(map:TextureNode,x:number,y:number)=>map.load(ij.add(ivec2(int(x),int(y)))) as unknown as Four
  const corners=[[0,0],[1,0],[1,1],[0,1]] as const
  const ids=vec4(...corners.map(([x,y])=>at(land,x,y).r.mul(255).add(.5).floor()) as [F,F,F,F]).toVar()
  const near=vec4(...corners.map(([x,y])=>at(edges,x,y).a) as [F,F,F,F]).toVar()
  const street=holds(ids,7).add(holds(ids,22)).add(holds(ids,25)).toVar()
  const v=vec4(1).sub(street.mul(2)).mul(vec4(1).sub(near.mul(255/128))).toVar()
  const [nw,ne,se,sw]=parts(v),flat=[mix(ne.sub(nw),se.sub(sw),f.y),mix(sw.sub(nw),se.sub(ne),f.x)] as const
  const way=vec2(...flat).toVar(),nearest=select(f.x.lessThan(.5),select(f.y.lessThan(.5),street.x,street.w),select(f.y.lessThan(.5),street.y,street.z))
  return {off:mix(mix(nw,ne,f.x),mix(sw,se,f.x),f.y).mul(.48).toVar(),towards:way.div(max(length(way),.0001)).toVar(),
    // Both sides have to be there. A lawn that meets a pavement has no kerb.
    close:sum(near).greaterThan(0).and(sum(street).greaterThan(0)).and(sum(street).lessThan(4)).toVar(),raised:nearest.lessThan(.5).toVar()}
}

/** What lies at a point of the ground: the sharp outline in the edge map settles
 * which of the four materials around it that is. Order around a centre-to-centre
 * square is NW, NE, SE, SW. */
export function resolveEdges(land:TextureNode,edges:TextureNode,groundUV:Node<'vec2'>,id:F){
  // Every cell has its own chord, so the screen-space change of its distance
  // jumps between cells. Step the position across a pixel on one chord instead.
  const dx=dFdx(groundUV).toVar(),dy=dFdy(groundUV).toVar()
  const grid=groundUV.add(.5).toVar(),ij=ivec2(floor(grid)).toVar(),f=fract(grid).toVar()
  const at=(map:TextureNode,x:number,y:number)=>map.load(ij.add(ivec2(int(x),int(y)))) as unknown as Four
  const a=at(edges,0,0).toVar(),b=at(edges,1,0).toVar(),c=at(edges,1,1).toVar(),d=at(edges,0,1).toVar()
  const g=float(1).sub(f.x),h=float(1).sub(f.y)
  const weights=vec4(g,f.x,f.x,g).mul(vec4(h,h,f.y,f.y)).toVar()
  const occlusion=dot(weights,vec4(a.b,b.b,c.b,d.b)).mul(255/64).toVar()
  const turf=float(0).toVar(),drainage=float(0).toVar(),curb=float(1).toVar(),second=id.toVar(),blend=float(0).toVar(),result=id.toVar()
  const code=floor(vec4(a.r,b.g,d.r,a.g).mul(255).add(.5)).toVar()
  const t=clamp(code.sub(.5).div(33),0,1).toVar()
  const count=sum(step(vec4(.001),t)).toVar(),proximity=vec4(a.a,b.a,c.a,d.a).toVar()
  If(count.greaterThan(0).or(sum(proximity).greaterThan(0)),()=>{
    const material=(x:number,y:number)=>floor(at(land,x,y).r.mul(255).add(.5))
    const ids=vec4(material(0,0),material(1,0),material(1,1),material(0,1)).toVar()
    // Give water the width of the channel beside the kerb, beyond
    // the narrow dark line where the asphalt meets the stone.
    drainage.assign(smoothstep(.04,.77,dot(weights,proximity).mul(255/128)))
    const strips=step(vec4(34),code),beds=step(vec4(134),code)
    const hasCurb=sum(strips.sub(beds)).greaterThan(0).toVar(),hasBed=sum(beds).greaterThan(0).toVar()
    const corner=sum(holds(ids,12).add(holds(ids,13))).greaterThan(0)
    If(count.lessThan(4).and(hasCurb.and(hasBed).not()).and(hasCurb.or(hasBed).or(count.equal(3).and(corner))),()=>{
      result.assign(strip(ids,code,t,f))
    }).ElseIf(count.equal(4).and(hasCurb.or(hasBed).not()).and(crossing(ids.xz,ids.yw).xor(crossing(ids.yw,ids.xz))),()=>{
      result.assign(diagonal(ids,t,f))
    }).ElseIf(count.equal(2).and(hasCurb.not()).and(hasBed.not()),()=>{
      const other=select(t.x.greaterThan(0),ids.y,select(t.y.greaterThan(0),ids.z,ids.w)).toVar()
      const away=chord(t,f).toVar(),first=away.greaterThanEqual(0).toVar()
      result.assign(select(first,ids.x,other))
      second.assign(select(first,other,ids.x))
      If(second.notEqual(result),()=>{
        // Follow the surveyed chord, never the staircase of raster cells.
        // Leave kerbs and both edges of narrow masonry strips alone.
        turf.assign(select(verge(result,second),float(.5).sub(abs(away)),0))
        const across=(d:Node<'vec2'>)=>abs(chord(t,f.add(d)).sub(away))
        // The last course of carriageway setts is bedded in bitumen.
        // Keep a shoulder even when the pixel is narrower than the seal.
        const seal=initialLevel.compact?null:result.equal(7).and(second.equal(22)).or(result.equal(22).and(second.equal(7)))
        const width=max(across(dx).add(across(dy)),seal?select(seal,.45,.004):.004)
        blend.assign(float(1).sub(smoothstep(0,width,abs(away))).mul(.5))
      })
    }).ElseIf(count.greaterThan(0),()=>{
      // Fan from the centre for saddles and multi-way junctions. Adjacent
      // squares always use the exact same crossing on their shared side.
      const r=f.sub(.5).toVar()
      const u=r.mul(.5).div(max(.00001,max(abs(r.x),abs(r.y)))).add(.5).toVar()
      If(abs(r.x).greaterThan(abs(r.y)),()=>{
        result.assign(select(r.x.greaterThan(0),link(u.y,code.y,ids.y,ids.z),link(u.y,code.w,ids.x,ids.w)))
      }).Else(()=>{
        result.assign(select(r.y.greaterThan(0),link(u.x,code.z,ids.w,ids.z),link(u.x,code.x,ids.x,ids.y)))
      })
    })
    If(hasCurb.or(hasBed).not().and(drainage.greaterThan(0)),()=>{
      // The signed distance uses the same road classes as compiler/edges.py.
      // Let the first course of stone carry the lip even on asphalt footways.
      const signs=vec4(1).sub(holds(ids,7).add(holds(ids,22)).add(holds(ids,25)).mul(2))
      const sd=dot(weights,signs.mul(float(1).sub(proximity.mul(255/128)))).mul(.48).toVar()
      const gutter=float(1).sub(smoothstep(.029,.086,abs(sd.add(.005))))
      const lip=smoothstep(.016,.052,sd).mul(float(1).sub(smoothstep(.132,.167,sd)))
      const joint=float(1).sub(smoothstep(.005,.024,abs(sd.sub(.167))))
      result.assign(select(lip.greaterThan(.01).and(among(result,6,10,11,23)),12,result))
      curb.addAssign(drainage.mul(lip.mul(.24).sub(gutter.mul(.58)).sub(joint.mul(.50))))
    })
  })
  return {turf,id:result,occlusion,curb,second,blend,drainage}
}
