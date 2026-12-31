import {InstancedMesh,Mesh,SkinnedMesh,Sphere,Vector3,type Object3D} from 'three'
import type {Work} from '../../core/works.js'
import {isPacked,lend} from '../../render/cold.js'
import type {Spot} from './survey.js'

/** Metres around the ears that are looked at, one square metre at a time. */
const REACH=28,WIDE=2*REACH
/** What hangs at least so far above the ears, and not more than so far, is a roof to them. */
const LOW=.4,HIGH=22
/** From so many metres on it is a floor or a hall and no longer a sheet. */
const THICK=.6
/** The lowest and the highest thing over each square metre, and whether light falls through the lowest. */
interface Field {x:number;z:number;low:Float32Array;top:Float32Array;clear:Uint8Array}
const field=():Field=>({x:Infinity,z:0,low:new Float32Array(WIDE*WIDE),top:new Float32Array(WIDE*WIDE),clear:new Uint8Array(WIDE*WIDE)})

/** Knows the roofs of platforms, which each station draws in its own way: it looks straight up at the shapes that are drawn. */
export function createDrawn(roots:()=>Iterable<Object3D>){
  const sphere=new Sphere(),p=new Vector3(),found={share:0,thick:false,clear:false}
  let now=field(),next=field()
  function* near(eye:Spot):Work<Mesh[]>{
    const open=[...roots()],list:Mesh[]=[]
    for(let n=1;open.length;n++){
      const o=open.pop()!
      if(n%64===0)yield
      if(!o.visible)continue
      for(const child of o.children)open.push(child)
      if(!(o instanceof Mesh)||o instanceof InstancedMesh||o instanceof SkinnedMesh||!o.geometry.boundingSphere)continue
      const {center:{x,y,z},radius}=sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)
      if(Math.hypot(x-eye.x,z-eye.z)<radius+REACH&&y+radius>eye.y+LOW&&y-radius<eye.y+HIGH)list.push(o)
    }
    return list
  }
  /** Lays one shape over the field. */
  function* lay({geometry:{index,attributes:{position}},material,matrixWorld:{elements:e}}:Mesh,{x:west,z:north,low,top,clear}:Field,eye:Spot):Work{
    const held='data' in position?position.data:position,stride='data' in position?position.data.stride:position.itemSize,start='data' in position?position.offset:0
    // Both lists may be lent in the same memory, and only for as long as nobody else reads one.
    const order=index&&(isPacked(index)?lend(()=>index.array.slice())():index.array),packed=isPacked(held),v=lend(()=>held.array)(),n=order?.length??position.count
    const unit=position.normalized?1/(2**(8*v.BYTES_PER_ELEMENT-(v instanceof Uint8Array||v instanceof Uint16Array?0:1))-1):1
    const glass=[material].flat().every(m=>m.transparent)?1:0,floor=eye.y+LOW,sky=eye.y+HIGH
    const at=(i:number)=>{
      const o=(order?order[i]:i)*stride+start
      return p.set(v[o]*unit,v[o+1]*unit,v[o+2]*unit)
    }
    for(let i=0;i+2<n;i+=3){
      if(!packed&&i%6144===6141)yield
      at(i)
      const ax=e[0]*p.x+e[4]*p.y+e[8]*p.z+e[12]-west,az=e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14]-north
      // Most of a long platform is far away. No roof is made of triangles this long.
      if(ax< -WIDE*3||az< -WIDE*3||ax>WIDE*4||az>WIDE*4)continue
      const ay=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]
      at(i+1)
      const bx=e[0]*p.x+e[4]*p.y+e[8]*p.z+e[12]-west-ax,by=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]-ay,bz=e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14]-north-az
      at(i+2)
      const cx=e[0]*p.x+e[4]*p.y+e[8]*p.z+e[12]-west-ax,cy=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]-ay,cz=e[2]*p.x+e[6]*p.y+e[10]*p.z+e[14]-north-az
      const area=bx*cz-bz*cx
      if(Math.abs(area)<.01||Math.max(ay,ay+by,ay+cy)<floor||Math.min(ay,ay+by,ay+cy)>sky)continue
      const x1=Math.min(WIDE,Math.ceil(ax+Math.max(0,bx,cx)-.5)),z1=Math.min(WIDE,Math.ceil(az+Math.max(0,bz,cz)-.5))
      for(let k=Math.max(0,Math.ceil(az+Math.min(0,bz,cz)-.5));k<z1;k++)for(let j=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx)-.5));j<x1;j++){
        const x=j+.5-ax,z=k+.5-az,b=(x*cz-z*cx)/area,c=(z*bx-x*bz)/area
        if(b<0||c<0||b+c>1)continue
        const y=ay+b*by+c*cy,o=k*WIDE+j
        if(y<floor||y>sky)continue
        if(y<low[o]){low[o]=y;clear[o]=glass}
        if(y>top[o])top[o]=y
      }
    }
  }
  return {
    /** How high the thick roof over a place hangs, or no height. */
    at(x:number,z:number){
      const u=Math.floor(x-now.x),w=Math.floor(z-now.z),o=w*WIDE+u
      return u>=0&&w>=0&&u<WIDE&&w<WIDE&&now.top[o]-now.low[o]>THICK?now.low[o]:Infinity
    },
    /** Looks around anew. Until it is done the last look stands. */
    *look(eye:Spot):Work{
      next.x=Math.floor(eye.x)-REACH
      next.z=Math.floor(eye.z)-REACH
      next.low.fill(Infinity)
      next.top.fill(-Infinity)
      for(const mesh of yield* near(eye)){
        yield
        yield* lay(mesh,next,eye)
      }
      ;[now,next]=[next,now]
    },
    /** How much of what is overhead is roof, and of what kind most of it is. */
    over({x,z}:Spot):Readonly<typeof found>{
      const u=Math.floor(x-now.x),w=Math.floor(z-now.z)
      let all=0,thick=0,clear=0
      if(u>0&&w>0&&u<WIDE-1&&w<WIDE-1)for(let k=w-1;k<=w+1;k++)for(let j=u-1;j<=u+1;j++){
        const o=k*WIDE+j
        if(now.low[o]===Infinity)continue
        all++
        if(now.top[o]-now.low[o]>THICK)thick++
        clear+=now.clear[o]
      }
      found.share=all/9
      found.thick=2*thick>all
      found.clear=2*clear>all
      return found
    },
  }
}
