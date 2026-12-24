import {BufferGeometry,Float32BufferAttribute,DynamicDrawUsage,Color,Mesh,Quaternion,Vector3,type Material} from 'three'

/** The height of the ground at a place, near a level that is already known. */
export type Floor=(x:number,z:number,y:number)=>number

const rings=[[.14,0xf3f3ee],[.42,0xc23b32],[.74,0xf3f3ee],[1.1,0x2f6db5]] as const
/** The radius that the rings are drawn for. */
export const RADIUS=1.1
const SPOKES=72,STEP=.1
/** Room for a bend of the ground between two corners of the mesh, without a visible gap below the rim. */
const LIFT=.012

/** Two sections of a curved platform can meet in a step this high. Look for it as far as the next corner. */
const SEAM=.03,NEAR=STEP
/** The highest ground right around a corner, so that a step does not cut through the triangles beside it. */
function crest(floor:Floor,x:number,z:number,y:number){
  const here=floor(x,z,y)
  let top=here
  for(const [u,v] of [[NEAR,0],[-NEAR,0],[0,NEAR],[0,-NEAR]]){
    const h=floor(x+u,z+v,y)
    if(h>top&&h<here+SEAM)top=h
  }
  return top
}

interface Rim {r:number;colour:number;/** The rim goes down to the ground. */low?:true}
/** Circles from the middle outwards. Each colour has its own, so that the edges between them stay sharp. */
function circles(){
  const rims:Rim[]=[]
  let from=0
  for(const [to,colour] of rings){
    const n=Math.ceil((to-from)/STEP)
    for(let i=0;i<=n;i++)rims.push({r:from+(to-from)*i/n,colour})
    from=to
  }
  rims.push({r:RADIUS,colour:rings[3][1],low:true})
  return rims
}

/** The rings of a curling sheet. They are one surface that follows the ground below, like paint. */
export function createTarget(material:Material){
  const rims=circles(),geometry=new BufferGeometry(),index:number[]=[]
  const position=new Float32BufferAttribute(new Float32Array(rims.length*SPOKES*3),3).setUsage(DynamicDrawUsage)
  const colour=new Float32Array(position.array.length),up=new Float32Array(position.array.length),tint=new Color()
  for(const [i,rim] of rims.entries()){
    tint.set(rim.colour)
    for(let k=0;k<SPOKES;k++){
      const v=i*SPOKES+k,next=i*SPOKES+(k+1)%SPOKES
      tint.toArray(colour,v*3)
      up[v*3+1]=1
      if(i&&(rim.low||rim.r>rims[i-1].r))index.push(v-SPOKES,v,next, v-SPOKES,next,next-SPOKES)
    }
  }
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',new Float32BufferAttribute(up,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colour,3))
  geometry.setIndex(index)
  const mesh=new Mesh(geometry,material)
  mesh.name='Curling target'
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  mesh.visible=false
  return {
    mesh,
    /** Lay it around a place. */
    lay(at:{x:number;y:number;z:number},radius:number,floor:Floor,lift=LIFT){
      mesh.position.set(at.x,at.y,at.z)
      for(const [i,{r,low}] of rims.entries())for(let k=0;k<SPOKES;k++){
        const a=k*2*Math.PI/SPOKES,x=r*radius/RADIUS*Math.sin(a),z=r*radius/RADIUS*Math.cos(a)
        position.setXYZ(i*SPOKES+k,x,low?floor(at.x+x,at.z+z,at.y)-at.y:crest(floor,at.x+x,at.z+z,at.y)-at.y+lift,z)
      }
      position.needsUpdate=true
      mesh.visible=true
    },
    dispose(){geometry.dispose();mesh.removeFromParent()},
  }
}

const up=new Vector3(0,1,0),normal=new Vector3()
/** The turn from level to the slope of the ground around a place. */
export function lean({x,y,z}:{x:number;y:number;z:number},reach:number,floor:Floor,out=new Quaternion()){
  normal.set(floor(x-reach,z,y)-floor(x+reach,z,y),2*reach,floor(x,z-reach,y)-floor(x,z+reach,y))
  return out.setFromUnitVectors(up,normal.normalize())
}
