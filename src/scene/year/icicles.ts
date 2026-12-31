import {CylinderGeometry,InstancedMesh,Matrix4,Quaternion,Vector3} from 'three'
import {random} from '../../core/random.js'
import {smooth} from '../../core/route.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {shelterFront,sheltered} from '../../town/stops/footprint.js'
import type {Stop} from './place.js'

/** How many hang from one shelter, half the length of its roof, and the height of its lower edge above the platform. */
const MANY=130,HALF=4.2,EDGE=2.67

/** Icicles along the front of the shelter, above the eye. They grow in the frost and go one after the other in the thaw. */
export function createIcicles({origin:{x,z,tx,tz},sign:{width=3.8,side=1}}:Stop,floor:number){
  const geometry=new CylinderGeometry(1,.12,1,7,3).translate(0,-.5,0),material=new SheenMaterial()
  Object.assign(material,{color:material.color.setRGB(.74,.82,.88),roughness:.08,transparent:true,opacity:.62})
  const mesh=new InstancedMesh(geometry,material,MANY),r=random(0x1c1c1e),depth=side*(shelterFront(width,false)-.095)
  // They hang in groups, where water runs down, and the longest one stands in the middle of its group.
  const rows=Array.from({length:MANY},()=>{
    const group=Math.floor(r()*9),off=(r()+r()+r()-1.5)*.62,along=Math.max(-HALF,Math.min(HALF,(group-4)*.98+off)),long=.035+.36*r()*Math.exp(-((off/.4)**2))
    return {at:new Vector3(x+tx*along-tz*depth,floor+EDGE,z+tz*along+tx*depth),long,wide:.005+long*.035,turn:new Quaternion().setFromAxisAngle(new Vector3(0,1,0),r()*6.3),lot:r()}
  })
  const matrix=new Matrix4(),size=new Vector3()
  mesh.name='Icicles'
  mesh.frustumCulled=mesh.visible=false
  let shown=0
  return {
    mesh,
    grow(ice:number){
      if(ice===shown)return
      shown=ice
      mesh.visible=ice>0&&sheltered(width)
      rows.forEach(({at,long,wide,turn,lot},i)=>{
        const own=smooth(Math.max(0,Math.min(1,(ice-lot*.6)/.4)))
        mesh.setMatrixAt(i,matrix.compose(at,turn,size.set(wide*Math.sqrt(own),long*own+1e-5,wide*Math.sqrt(own))))
      })
      mesh.instanceMatrix.needsUpdate=true
    },
    dispose(){mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose()}
  }
}
