import {DataTexture,FloatType,RGBAFormat} from 'three'
import type {Node} from 'three/webgpu'
import {abs,dot,exp,floor,fract,max,mix,pow,select,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {starWay} from '../../core/heavens.js'
import {STARS} from './list.js'

type V3=Node<'vec3'>;type F=Node<'float'>
/** The sky of stars as an unfolded octahedron, so many cells wide. Each cell has room for one star, and each pixel reads one cell. */
const CELLS=256
/** The part of a cell beside its edge that stays empty, so that no star is cut. It moves a star by a sixth of a degree at the most. */
const EDGE=.28
/** A star as bright as this looks the same with and without the lamps of a city. */
const EVEN=.45

const sign=(v:number)=>v<0?-1:1
function unfold([x,y,z]:readonly [number,number,number]){
  const sum=Math.abs(x)+Math.abs(y)+Math.abs(z),u=x/sum,v=y/sum
  return z>=0?[u,v]:[(1-Math.abs(v))*sign(u),(1-Math.abs(u))*sign(v)]
}
function refold(u:number,v:number){
  const z=1-Math.abs(u)-Math.abs(v),x=z<0?(1-Math.abs(v))*sign(u):u,y=z<0?(1-Math.abs(u))*sign(v):v,long=Math.hypot(x,y,z)
  return [x/long,y/long,z/long] as const
}
/** The stars of the list, brightest first. */
export function* listed(){
  const bytes=atob(STARS)
  const at=(i:number)=>bytes.charCodeAt(i)
  for(let i=0;i<bytes.length;i+=6)yield {
    ra:(at(i)*256+at(i+1))/65536*Math.PI*2,dec:((at(i+2)*256+at(i+3))/65535-.5)*Math.PI,magnitude:at(i+4)/32-2,colour:(at(i+5)-40)/100}
}
function starMap(){
  const data=new Float32Array(CELLS*CELLS*4)
  for(const {ra,dec,magnitude,colour} of listed()){
    const [u,v]=unfold(starWay(ra,dec)).map(k=>(k*.5+.5)*CELLS)
    // A neighbour in a cluster moves on to the next free cell.
    const found=[0,1,-1].flatMap(i=>[0,1,-1].map(j=>[Math.floor(u)+i,Math.floor(v)+j] as const))
      .filter(([i,j])=>i>=0&&j>=0&&i<CELLS&&j<CELLS&&!data[(j*CELLS+i)*4+3]).sort(([a,b],[c,d])=>Math.hypot(a+.5-u,b+.5-v)-Math.hypot(c+.5-u,d+.5-v))[0]
    if(!found)continue
    const within=(at:number,cell:number)=>Math.min(cell+1-EDGE,Math.max(cell+EDGE,at)),[i,j]=found
    // The eye sees far smaller steps between them than there are.
    const light=1.5*10**(-.22*magnitude),hue=Math.min(1,Math.max(0,(colour+.2)/1.8))
    data.set([...refold(within(u,i)/CELLS*2-1,within(v,j)/CELLS*2-1),Math.max(1,Math.round(light*1000))+hue*.99],(j*CELLS+i)*4)
  }
  const map=new DataTexture(data,CELLS,CELLS,RGBAFormat,FloatType)
  map.needsUpdate=true
  return map
}
/** The light of the star in the direction `q` among the stars, `wide` radians across. `dark` is 1 for an eye in a night without any lamp: it sees the
 * steps between the stars as they are, so that the bright ones stand out from thousands of faint ones. */
export function createStars(){
  const map=starMap()
  return (q:V3,wide=.00095,dark?:F)=>{
    const p=q.div(abs(q.x).add(abs(q.y)).add(abs(q.z))).toVar(),side=vec2(select(p.x.lessThan(0),-1,1),select(p.y.lessThan(0),-1,1))
    const uv=select(p.z.greaterThanEqual(0),p.xy,abs(p.yx).oneMinus().mul(side)).mul(.5).add(.5)
    const star=texture(map,floor(uv.mul(CELLS)).add(.5).div(CELLS)).level(0 as unknown as F).toVar(),light=floor(star.w).div(1000).toVar(),hue=fract(star.w)
    if(dark)light.assign(pow(light.div(EVEN),dark.mul(.4).add(1)).mul(EVEN))
    const off=q.sub(star.xyz).toVar(),size=mix(wide,dark?dark.mul(.9).add(1.9).mul(wide):wide*1.9,smoothstep(.1,1.6,light)).toVar()
    const tint=mix(mix(vec3(.62,.79,1.2),vec3(1,.97,.9),smoothstep(0,.42,hue)),vec3(1.2,.72,.4),smoothstep(.42,1,hue))
    return tint.mul(light).mul(exp(dot(off,off).div(max(size.mul(size),1e-9)).negate())).mul(step(.0005,light))
  }
}
