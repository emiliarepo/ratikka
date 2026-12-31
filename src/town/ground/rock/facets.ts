import * as T from 'three'
import type {Tile} from '../spatial.js'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,cos,distance,dot,float,normalize,positionGeometry,select,sin,smoothstep,varyingProperty,vec2,vec3} from 'three/tsl'
import type {Bedrock} from './field.js'
import {rockNoise,rockRelief,type RockMap} from './shader.js'

const side=193,limit=1400

const W='vec4'
/** Written by the vertex shader below and read by the painter. */
export const facetSurface={pattern:varyingProperty('vec3','rockPattern'),face:varyingProperty('vec3','rockFace'),loose:varyingProperty('float','rockLoose')}

// One instance per steep metre of rock, tessellated and pushed out in the
// vertex shader. The ground stays underneath and still sets the collision.
export const facetPosition=(grains:T.Texture,rock:RockMap)=>Fn(()=>{
  const heights=attribute<typeof W>('rockHeights',W),east=attribute<typeof W>('rockEast',W),south=attribute<typeof W>('rockSouth',W)
  const cell=attribute<'vec2'>('rockCell','vec2'),f=positionGeometry.xz
  const up=vec3(0).toVar(),pattern=vec3(0).toVar(),result=vec3(0).toVar(),loose=float(0).toVar()
  const noise=rockNoise(grains)
  If(south.w.greaterThan(9e3),()=>{
    // A boulder: the grid folds over a flattened, chipped sphere.
    const o=f.mul(2).sub(1),fold=vec2(o.x.sub(o.y),o.x.add(o.y)).mul(.5).toVar()
    const v=east,sphere=normalize(vec3(fold.x,float(1).sub(abs(fold.x)).sub(abs(fold.y)),fold.y)).toVar()
    const chip=noise(sphere.xz.mul(2.6).add(v.y.mul(200))).mul(.45)
      .add(noise(sphere.zx.mul(5.3).add(sphere.y.mul(3)).add(v.y.mul(90))).mul(.2))
    const shape=sphere.mul(vec3(1.15,v.y.mul(.3).add(.72),.88)).mul(chip.add(.68)).toVar()
    const angle=v.y.mul(6.28),c=cos(angle).toVar(),s=sin(angle).toVar()
    const turned=(p:Node<'vec3'>)=>vec3(c.mul(p.x).sub(s.mul(p.z)),p.y,s.mul(p.x).add(c.mul(p.z)))
    up.assign(turned(sphere))
    result.assign(vec3(cell.x,heights.x,cell.y).add(turned(shape).mul(v.x)).sub(vec3(0,v.x.mul(.12),0)))
    pattern.assign(result)
    loose.assign(1)
  }).Else(()=>{
    // The same diagonal as the ground beneath.
    const first=f.x.add(f.y).lessThanEqual(1).toVar()
    const k=select(first,vec3(float(1).sub(f.x).sub(f.y),f.x,f.y),vec3(f.x.add(f.y).sub(1),float(1).sub(f.y),float(1).sub(f.x))).toVar()
    const corners=(of:Node<'vec4'>)=>dot(k,select(first,of.xyz,of.wyz))
    up.assign(normalize(vec3(corners(east).negate(),1,corners(south).negate())))
    pattern.assign(vec3(cell.x.add(f.x),corners(heights),cell.y.add(f.y)))
    const r=(rock.map.sample(pattern.xz.sub(rock.at.xy).add(.5).div(193)) as unknown as TextureNode).level(float(0)).rg.toVar()
    const away=distance(cameraPosition,pattern).div(select(rock.tier.greaterThan(2),150,85))
    const rise=smoothstep(.55,.9,r.x).mul(float(1).sub(smoothstep(.70,.90,up.y))).mul(float(1).sub(smoothstep(.65,1,away)))
    result.assign(pattern.add(up.mul(rise.mul(rockRelief(grains,pattern,r.y)))))
  })
  facetSurface.pattern.assign(pattern)
  facetSurface.face.assign(up)
  facetSurface.loose.assign(loose)
  return result
})()
const grids=new Map<number,T.PlaneGeometry>()
function grid(n:number){
  let g=grids.get(n)
  if(!g){
    g=new T.PlaneGeometry(1,1,n,n).rotateX(-Math.PI/2).translate(.5,0,.5)
    grids.set(n,g)
  }
  return g
}

export function facets<M extends T.Material>(tile:Pick<Tile,'h'|'x'|'z'|'key'>,{map,boulders,backs}:Bedrock,near:boolean,segments:number,material:M,sphere:T.Sphere|null){
  const cells:[drop:number,p:number][]=[],{h}=tile
  if(near)for(let z=0;z<192;z++)for(let x=0;x<192;x++){
    const p=z*side+x
    if(map[2*p]+map[2*p+2]+map[2*p+2*side]+map[2*p+2*side+2]<640)continue
    const a=h[p],b=h[p+1],c=h[p+side],d=h[p+side+1]
    const drop=Math.max(a,b,c,d)-Math.min(a,b,c,d)
    if(drop>62&&Math.min(a,b,c,d)>10)cells.push([drop,p])
  }
  // The smooth backs of a shore need few corners. Their heights stand above the ground's own, which stays as it is below them.
  if(backs)for(let z=0;z<192;z++)for(let x=0;x<192;x++){
    const p=z*side+x
    if([p,p+1,p+side,p+side+1].some(q=>backs[q]>Math.max(h[q],-10)))cells.push([0,p])
  }
  if(!backs&&cells.length>limit){cells.sort((a,b)=>b[0]-a[0]);cells.length=limit}
  const n=cells.length+boulders.length
  if(!n)return null
  const at=new Float32Array(2*n),heights=new Float32Array(4*n),east=new Float32Array(4*n),south=new Float32Array(4*n)
  const slope=(h:ArrayLike<number>,p:number,step:number,first:boolean,last:boolean)=>{
    const a=first?p:p-step,b=last?p:p+step
    return (h[b]-h[a])*.01/((b-a)/step)
  }
  cells.forEach(([,p],i)=>{
    const of=backs??h
    const x=p%side,z=(p-x)/side
    at[2*i]=tile.x+x;at[2*i+1]=tile.z+z
    for(let j=0;j<4;j++){
      const u=x+(j&1),v=z+(j>>1),q=v*side+u
      heights[4*i+j]=of[q]*.01
      east[4*i+j]=slope(of,q,1,u===0,u===192)
      south[4*i+j]=slope(of,q,side,v===0,v===192)
    }
  })
  boulders.forEach(([x,y,z,r,seed],j)=>{
    const i=cells.length+j
    at[2*i]=x;at[2*i+1]=z
    heights[4*i]=y;east[4*i]=r;east[4*i+1]=seed;south[4*i+3]=1e4
  })
  const base=grid(segments),g=new T.InstancedBufferGeometry()
  g.setIndex(base.index!.clone())
  g.setAttribute('position',base.attributes.position.clone())
  g.setAttribute('normal',base.attributes.normal.clone())
  g.setAttribute('rockCell',new T.InstancedBufferAttribute(at,2))
  g.setAttribute('rockHeights',new T.InstancedBufferAttribute(heights,4))
  g.setAttribute('rockEast',new T.InstancedBufferAttribute(east,4))
  g.setAttribute('rockSouth',new T.InstancedBufferAttribute(south,4))
  g.instanceCount=n
  g.boundingSphere=sphere&&new T.Sphere(sphere.center.clone(),sphere.radius+1)
  const mesh=new T.Mesh<T.BufferGeometry,M>(g,material)
  mesh.name='kallio '+tile.key
  mesh.receiveShadow=true
  // Drawn first, so the ground behind it fails the depth test unshaded.
  mesh.renderOrder=-1
  return mesh
}
