import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial} from 'three'
import type {Deck} from '../../core/spatial.js'
import type {StreetThreshold} from '../access/street-portal.js'
import type {Point} from '../stations/frame.js'
import {doors,itisLocal,itisWorld,streetY} from './layout.js'
import {streetFaces,streetVerts} from './street-faces.js'

// Private unmounted geometry study for one short, mapped surface approach.
// It bridges neither platform nor the unmeasured parts of the bus deck.
export const itisAReviewed = Object.freeze({
  release:'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7',
  city:'8e65766c25c7d3fd07bb1ece2af05d1f5ee5e4807c45da8d596291ed87e8ff9f',
  metro:'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa',
  paths:'4d35b6e8b6aa869c3782c155f6db3dbb1e8dc3012f0245c6add3669900feb9e1',
  pavilion:'75410186808e59a43565a564c486b3869fc50abdb833db50cdce2dcd903b5487',
})
export type ItisAManifestIdentity={readonly [K in keyof typeof itisAReviewed]:string}
export const itisAStudyIdentity=(pin:ItisAManifestIdentity)=>
  (Object.keys(itisAReviewed) as (keyof ItisAManifestIdentity)[]).every(k=>pin[k]===itisAReviewed[k])

const bounds={x0:-36.65,x1:-33.51,z0:-30.65,z1:6.25} as const
const radius=.32
const colors=[0xa48676,0xa6a597,0x939390,0xb3ada1,0x8c8780]
type Tri=readonly [Point,Point,Point,number]

function clip(poly:readonly Point[],axis:0|2,at:number,sign:1|-1):Point[]{
  const out:Point[]=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length], da=sign*(a[axis]-at),db=sign*(b[axis]-at)
    if(da>=0)out.push(a)
    if((da<0)!==(db<0)){
      const s=da/(da-db)
      out.push([a[0]+s*(b[0]-a[0]),a[1]+s*(b[1]-a[1]),a[2]+s*(b[2]-a[2])])
    }
  }
  return out
}
function area(a:Point,b:Point,x:number,z:number){
  return (b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0])
}

const measuredA:Tri[]=streetFaces.flatMap(([i,j,k,shade])=>{
  let p:Point[]=[streetVerts[i],streetVerts[j],streetVerts[k]]
  p=clip(p,0,bounds.x0,1);p=clip(p,0,bounds.x1,-1)
  p=clip(p,2,bounds.z0,1);p=clip(p,2,bounds.z1,-1)
  const out:Tri[]=[]
  for(let n=1;n+1<p.length;n++){
    if(Math.abs(area(p[0],p[n],p[n+1][0],p[n+1][2]))>1e-8)out.push([p[0],p[n],p[n+1],shade])
  }
  return out
})

function ground(x:number,z:number){
  let y:number|undefined
  for(const [a,b,c] of measuredA){
    const d=area(a,b,c[0],c[2])
    const u=area(b,c,x,z)/d,v=area(c,a,x,z)/d,w=1-u-v
    if(Math.min(u,v,w)<-1e-6)continue
    const h=u*a[1]+v*b[1]+w*c[1]
    if(y!==undefined&&Math.abs(y-h)>.005)return
    y=h
  }
  return y
}

function foot([x,y,z]:Point){
  if(![x,y,z].every(Number.isFinite))return
  const h=ground(x,z)
  if(h===undefined||Math.abs(h-y)>.18)return
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,s=ground(x+radius*Math.cos(a),z+radius*Math.sin(a))
    if(s===undefined||Math.abs(s-h)>.098)return
  }
  return h
}

// Model width is the existing fitted pavilion's open leaf, not a survey.
export const itisAStudyThreshold:StreetThreshold={
  point:itisWorld([doors.A.at[0],streetY,doors.A.at[1]]),
  outward:-28.5*Math.PI/180,
  halfWidth:.97,
}

/** Not an application/Explore portal, and does not suppress any building.
 * Both visible floor and contact derive from identical source triangles. */
export function createItisAApproachStudy(identity:ItisAManifestIdentity){
  if(!itisAStudyIdentity(identity))return
  const group=new Group(),geometry=new BufferGeometry(),xyz:number[]=[],rgb:number[]=[]
  const color=new Color()
  for(const [a,b,c,tint] of measuredA){
    color.setHex(colors[tint])
    for(const p of [a,b,c]){
      xyz.push(...itisWorld(p))
      rgb.push(color.r,color.g,color.b)
    }
  }
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
  const material=new MeshBasicMaterial({side:DoubleSide,vertexColors:true})
  const mesh=new Mesh(geometry,material)
  mesh.name='Itäkeskus A measured lead-in (unmounted study)'
  group.add(mesh)
  const provider={surface(x:number,z:number,y:number):Deck|undefined{
    const h=foot(itisLocal([x,y,z]))
    if(h!==undefined)return {x,y:h,z,id:6,kind:'bridge',blocked:false,object:provider,source:'itis-a-approach-study'}
  }}
  return {group,mesh,provider,triangleCount:measuredA.length,
    dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}}
}
