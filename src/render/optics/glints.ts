import type {Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {Break,If,Loop,abs,clamp,dot,float,floor,fract,length,max,mix,normalize,pow,sin,smoothstep,vec2,vec3} from 'three/tsl'
import {triple} from '../gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** The ways that a wall can face, around the compass. Fixed ones, so that no patch of light moves when the walls are counted anew. */
export const WAYS=72
/** Rows of windows that throw light at a time, and the wall that a row needs, in squares of `above.ts`. */
const ROWS=3,LEAST=3
/** Metres to a bay and to a storey, and half of the glass in one as a share of both. */
const BAY=2.7,STOREY=3.4,GLASS=.31
const STEPS=18

/** The ways in which most of the wall around the eye faces the sun. Walls within 15 degrees of each other are one row, and a
 * row in use stays until another has clearly more wall. */
export function rowsFacing(walls:ArrayLike<number>,sun:{x:number;z:number},held:readonly number[]){
  const left=Array.from(walls,(wall,i)=>{
    const a=i/WAYS*2*Math.PI
    return Math.cos(a)*sun.x+Math.sin(a)*sun.z>.06?wall*(held.includes(i)?1.5:1):0
  }),rows:number[]=[]
  while(rows.length<ROWS){
    const most=Math.max(...left),at=left.indexOf(most)
    if(most<LEAST)break
    rows.push(at)
    for(let k=-3;k<=3;k++)left[(at+k+WAYS)%WAYS]=0
  }
  return rows
}

/** What windows in the sun throw at the shaded side of a street. A wall in the sun is a row of mirrors: each pane sends a
 * patch of sunlight down on the road or over to the house opposite. From a place in the shade, look along the ray that one of
 * these rows would send there, find the wall that it meets in the maps from above, and ask the map of the sun whether that
 * wall is lit. No pane is flat. Some gather the light into a small bright patch and others spread it. */
export function createGlints(groundAt:(at:V2)=>F,sunlit:(p:V3)=>F,beam:V3,towards:Node<'vec3'>&{value:Vector3}){
  /** The way that each row faces, in X and Z. Y is 0 without a row. */
  const rows=Array.from({length:ROWS},()=>triple())
  let held:number[]=[]
  function update(walls:ArrayLike<number>,day:number){
    held=day>.01?rowsFacing(walls,towards.value,held):[]
    rows.forEach(({value},i)=>{
      const a=(held[i]??0)/WAYS*2*Math.PI
      value.set(Math.cos(a),i<held.length?1:0,Math.sin(a))
    })
  }
  const chance=(cell:V2,k:number)=>fract(sin(dot(cell,vec2(12.9898,78.233)).add(k*3.7)).mul(43758.5453))
  const light=(p:V3,n:V3)=>{
    const sum=vec3(0).toVar()
    for(const row of rows)If(row.y.greaterThan(.5),()=>{
      const out=vec3(row.x,0,row.z).toVar(),lean=dot(out,towards).toVar(),d=towards.sub(out.mul(lean.mul(2))).toVar(),facing=dot(n,d).toVar()
      If(facing.greaterThan(.03),()=>{
        const from=p.add(n.mul(.7)).toVar(),t=float(0).toVar(),before=float(0).toVar(),hit=float(0).toVar()
        Loop(STEPS,()=>{
          before.assign(t)
          t.addAssign(max(1.5,t.mul(.13)))
          const q=from.add(d.mul(t)).toVar()
          If(q.y.lessThan(groundAt(q.xz)),()=>{hit.assign(1);Break()})
        })
        If(hit.greaterThan(.5),()=>{
          for(let k=0;k<4;k++){
            const half=before.add(t).mul(.5).toVar(),q=from.add(d.mul(half)).toVar(),under=q.y.lessThan(groundAt(q.xz)).toVar()
            t.assign(under.select(half,t))
            before.assign(under.select(before,half))
          }
          const q=from.add(d.mul(before)).toVar(),e=1.6
          const slope=vec2(groundAt(q.xz.sub(vec2(e,0))).sub(groundAt(q.xz.add(vec2(e,0)))),groundAt(q.xz.sub(vec2(0,e))).sub(groundAt(q.xz.add(vec2(0,e))))).clamp(-12,12).toVar()
          const like=smoothstep(.84,.95,dot(normalize(slope.add(1e-4)),out.xz)).mul(smoothstep(1.5,4,length(slope))).toVar()
          If(like.greaterThan(0),()=>{
            const foot=groundAt(q.xz.add(out.xz.mul(2.5)))
            const at=vec2(dot(q.xz,vec2(out.z.negate(),out.x)).div(BAY),q.y.sub(foot).div(STOREY)).toVar(),cell=floor(at).toVar()
            // Two panes with air between them are both bowed inwards or outwards. One throws a small patch, bright above all at its
            // rim, and the other a wide faint one, and both hang a little askew. Their sides curve in as those of a cushion.
            const aside=at.sub(cell).sub(vec2(.5,.55)).div(GLASS).toVar()
            const patch=(size:F,k:number)=>{
              const askew=vec2(chance(cell,k),chance(cell,k+1)).sub(.5).mul(before).mul(.02)
              const v=abs(aside.sub(askew).div(size)).toVar(),soft=before.mul(.005).div(size).add(.05).toVar(),hollow=before.mul(.014).min(.34)
              const w=v.div(v.yx.mul(v.yx).min(1).oneMinus().mul(hollow).oneMinus()).toVar(),most=max(w.x,w.y)
              const bar=smoothstep(.015,soft.mul(.6).add(.06),v.x).mul(.75).add(.25)
              return smoothstep(soft.oneMinus(),soft.add(1),most).oneMinus().mul(bar).mul(smoothstep(.35,1,most).mul(.9).add(.6)).div(size.mul(size))
            }
            const near=clamp(before.mul(mix(-.03,-.012,chance(cell,1))).add(1),.42,1).toVar(),wide=clamp(before.mul(mix(.006,.02,chance(cell,5))).add(1),1,1.5).toVar()
            const glass=pow(lean.oneMinus(),5).mul(.87).add(.13)
            sum.addAssign(beam.mul(patch(near,2).add(patch(wide,6).mul(.6)).mul(glass).mul(.9).mul(facing).mul(like)
              .mul(chance(cell,4).mul(.8).add(.35)).mul(smoothstep(30,60,before).oneMinus()).mul(sunlit(q.add(out.mul(.6))))))
          })
        })
      })
    })
    return sum
  }
  return {update,light}
}
