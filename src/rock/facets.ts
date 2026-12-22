import * as T from 'three'
import type {Tile} from '../core/spatial.js'
import type {Bedrock} from './field.js'

const side=193,limit=1400

// One instance per steep metre of rock, tessellated and pushed out in the
// vertex shader. The ground stays underneath and still sets the collision.
export const facetHead=`
  #ifdef RC_FACETS
  attribute vec4 rockHeights,rockEast,rockSouth;
  attribute vec2 rockCell;
  uniform float rcRockTier;
  #endif
`
export const facetVertex=`
  #ifdef RC_FACETS
  vec3 rockUp;
  float rockLoose=0.;
  if(rockSouth.w>9.e3){
    // A boulder: the grid folds over a flattened, chipped sphere.
    vec2 o=position.xz*2.-1.;
    o=vec2(o.x-o.y,o.x+o.y)*.5;
    rockUp=normalize(vec3(o.x,1.-abs(o.x)-abs(o.y),o.y));
    vec4 v=rockEast;
    vec3 at=vec3(rockCell.x,rockHeights.x,rockCell.y);
    float chip=rockNoise(rockUp.xz*2.6+v.y*200.)*.45+rockNoise(rockUp.zx*5.3+rockUp.y*3.+v.y*90.)*.2;
    vec3 shape=rockUp*vec3(1.15,.72+.3*v.y,.88)*(.68+chip);
    float turn=v.y*6.28;
    shape.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*shape.xz;
    rockUp.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*rockUp.xz;
    transformed=at+shape*v.x-vec3(0.,v.x*.12,0.);
    rcPattern=transformed;
    rockLoose=1.;
  }else{
    vec2 f=position.xz;
    // The same diagonal as the ground beneath.
    vec3 k=f.x+f.y<=1.?vec3(1.-f.x-f.y,f.x,f.y):vec3(f.x+f.y-1.,1.-f.y,1.-f.x);
    vec3 pick=f.x+f.y<=1.?rockHeights.xyz:rockHeights.wyz;
    vec3 east=f.x+f.y<=1.?rockEast.xyz:rockEast.wyz,south=f.x+f.y<=1.?rockSouth.xyz:rockSouth.wyz;
    rockUp=normalize(vec3(-dot(k,east),1.,-dot(k,south)));
    rcPattern=vec3(rockCell.x+f.x,dot(k,pick),rockCell.y+f.y);
    vec2 r=textureLod(rcRock,(rcPattern.xz-rcRockAt.xy+.5)/193.,0.).rg;
    float away=distance(cameraPosition,rcPattern);
    float rise=smoothstep(.55,.9,r.x)*smoothstep(.90,.70,rockUp.y)*(1.-smoothstep(.65,1.,away/(rcRockTier>2.?150.:85.)));
    transformed=rcPattern+rockUp*(rise*rockRelief(rcPattern,r.y));
  }
  rcFace=rockUp;
  rcLoose=rockLoose;
  #else
  rcPattern=position;rcFace=normal;rcLoose=0.;
  #endif
`
const grids=new Map<number,T.PlaneGeometry>()
function grid(n:number){
  let g=grids.get(n)
  if(!g){
    g=new T.PlaneGeometry(1,1,n,n).rotateX(-Math.PI/2).translate(.5,0,.5)
    grids.set(n,g)
  }
  return g
}

export function facets(tile:Pick<Tile,'h'|'x'|'z'|'key'>,{map,boulders}:Bedrock,near:boolean,segments:number,material:T.MeshLambertMaterial,sphere:T.Sphere|null){
  const cells:[drop:number,p:number][]=[],{h}=tile
  if(near)for(let z=0;z<192;z++)for(let x=0;x<192;x++){
    const p=z*side+x
    if(map[2*p]+map[2*p+2]+map[2*p+2*side]+map[2*p+2*side+2]<640)continue
    const a=h[p],b=h[p+1],c=h[p+side],d=h[p+side+1]
    const drop=Math.max(a,b,c,d)-Math.min(a,b,c,d)
    if(drop>62&&Math.min(a,b,c,d)>10)cells.push([drop,p])
  }
  if(cells.length>limit){cells.sort((a,b)=>b[0]-a[0]);cells.length=limit}
  const n=cells.length+boulders.length
  if(!n)return null
  const at=new Float32Array(2*n),heights=new Float32Array(4*n),east=new Float32Array(4*n),south=new Float32Array(4*n)
  const slope=(p:number,step:number,first:boolean,last:boolean)=>{
    const a=first?p:p-step,b=last?p:p+step
    return (h[b]-h[a])*.01/((b-a)/step)
  }
  cells.forEach(([,p],i)=>{
    const x=p%side,z=(p-x)/side
    at[2*i]=tile.x+x;at[2*i+1]=tile.z+z
    for(let j=0;j<4;j++){
      const u=x+(j&1),v=z+(j>>1),q=v*side+u
      heights[4*i+j]=h[q]*.01
      east[4*i+j]=slope(q,1,u===0,u===192)
      south[4*i+j]=slope(q,side,v===0,v===192)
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
  const mesh=new T.Mesh<T.BufferGeometry,T.MeshLambertMaterial>(g,material)
  mesh.name='kallio '+tile.key
  mesh.receiveShadow=true
  // Drawn first, so the ground behind it fails the depth test unshaded.
  mesh.renderOrder=-1
  return mesh
}
