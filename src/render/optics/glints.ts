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
            // A pane is bowed by the air in it, so its patch shrinks or grows on the way, and hangs a little askew.
            const size=clamp(before.mul(mix(-.022,.016,chance(cell,1))).add(1),.45,1.4).toVar()
            const askew=vec2(chance(cell,2),chance(cell,3)).sub(.5).mul(before).mul(.022)
            const v=abs(at.sub(cell).sub(vec2(.5,.55)).div(GLASS).sub(askew).div(size)).toVar(),soft=before.mul(.011).div(size).add(.07).toVar()
            const edge=(v:F)=>smoothstep(soft.oneMinus(),soft.add(1),v).oneMinus()
            const bar=smoothstep(.02,soft.mul(.8).add(.1),v.x).mul(.6).add(.4)
            const glass=pow(lean.oneMinus(),5).mul(.87).add(.13)
            sum.addAssign(beam.mul(edge(v.x).mul(edge(v.y)).mul(bar).mul(glass).div(size.mul(size)).mul(facing).mul(like)
              .mul(chance(cell,4).mul(.8).add(.35)).mul(smoothstep(30,60,before).oneMinus()).mul(sunlit(q.add(out.mul(.6))))))
          })
        })
      })
    })
    return sum
  }
  return {update,light}
}
