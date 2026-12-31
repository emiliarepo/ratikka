import {complete} from '../../../core/works.js'
// Catenary positions follow the same 1,524 mm running ways as the buffers.
// The gantries use the bays between platform pairs. Near the station the
// contact wire hangs from the arch girders and the western undercroft.
import * as T from 'three'
import {lightPlatforms} from '../../../render/platform-light.js'
import {plainPiece} from '../../../render/packed.js'
import {number} from '../../../render/gpu/nodes.js'
import type {Lamp} from '../../../render/optics/lamps.js'
import {batch,type Point3} from '../laiturikatos/frame.js'
import type {YardPoint,OverheadData} from './data.js'
import {PANTOGRAPH_HEIGHT} from '../../../vehicles/commuter/index.js'

const c=0x345360,mid=0x69848a,iron=0x313e42,zinc=0xb6bbb4
const gantries=[-144,-127.9,-111.9,-95.8,-79.8,-63.7,-47.7,-31.6,-15.6,.46]
const rows=[-247,-300,-350,-400,-450,-498]
export function at(points: readonly [YardPoint,...YardPoint[]],z: number){
  for(let i=0;i<points.length-1;i++){
    const [x,t]=points[i],[u,b]=points[i+1]
    if(z>=b&&z<=t)return x+(u-x)*(z-t)/(b-t)
  }
  return (z>points[0][1]?points[0]:points[points.length-1])[0]
}
export function traction(group: T.Group,data: OverheadData){return complete(tractionSteps(group,data))}

export function* tractionSteps(group: T.Group,data: OverheadData){
  const g=batch(group,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  const {tube,box}=g
  const bulbs=batch(group,new T.MeshBasicMaterial()),lamps:Lamp[]=[]
  group.updateWorldMatrix(true,false)
  const bases: [x: number,z: number,radius: number][]=[]
  for(const z of rows){
    yield
    let left=gantries[0]
    for(const x of gantries){
      if(z===-247&&x===.46)continue
      const clear=data.tracks.every(t=>z>data.pads[t.track-1].bufferZ||Math.abs(x-at(t.points,z))>2.42)
      if(!clear)continue
      bases.push([x,z,.35])
      const y=4.1
      box(x,y+.31,z,.55,.72,.56,iron)
      box(x,8.35,z,.174,8.42,.235,c)
      box(x+.099,8.35,z,.044,8.45,.31,c)
      box(x-.099,8.35,z,.044,8.45,.31,c)
      box(x,11.98,z,.418,.22,.46,zinc)
      box(x+.55,9.24,z,1.19,.079,.12,mid)
      const head=x+.98
      box(head,9.21,z,.39,.148,.22,zinc)
      bulbs.box(head,9.105,z,.38,.07,.21)
      // The yard is turned relative to the city. Project the same head that
      // was just drawn into the world coordinates of the platform field.
      const centre=new T.Vector3(head,9.05,z).applyMatrix4(group.matrixWorld)
      lamps.push([centre.x,centre.y,centre.z,15,85,1,.9,.74])
      if(x>left){
        tube([left,10.43,z],[left+1.79,11.95,z],.085,mid)
        tube([x,10.43,z],[x-1.79,11.95,z],.085,mid)
        const n=Math.max(2,Math.round((x-left)/1.21/2)*2)
        for(let i=0;i<n;i++)tube([left+(x-left)*i/n,11.8+.467*(i%2),z],
          [left+(x-left)*(i+1)/n,12.267-.467*(i%2),z],.052,c)
      }
      left=x
    }
    const start=-145.2,end=z===-247?-5:9.11
    for(const y of [11.77,12.29])box((start+end)/2,y,z,end-start,.109,.18,c)
  }
  for(const t of data.tracks){
    yield
    const y=3.55+PANTOGRAPH_HEIGHT
    const pad=data.pads[t.track-1]
    const anchors=[pad.bufferZ+1.92,...[-116,-146,-176,-207,...rows].filter(z=>z<pad.bufferZ-12)]
    let last: {here: Point3; cable: Point3} | undefined
    for(let i=0;i<anchors.length;i++){
      const z=anchors[i],x=at(t.points,z),top=z<=-247?11.8:(t.track>=12?10.19:13.21)
      const bracket=top-y<1.46?.275:1.04
      const here: Point3=[x,y,z]
      const cable: Point3=[x,y+bracket,z]
      tube([x,top,z],cable,.045,c)
      tube(cable,here,.03,iron)
      box(x,top-.24,z,.135,.315,.142,iron)
      if(last){
        tube(last.here,here,.036,iron)
        let a=last.cable
        for(let j=1;j<=6;j++){
          const f=j/6,u=last.here[0]*(1-f)+x*f,v=last.here[2]*(1-f)+z*f
          const h=last.cable[1]*(1-f)+cable[1]*f-.242*Math.sin(f*Math.PI)
          const b: Point3=[u,h,v]
          tube(a,b,.025,iron)
          if(j<6)tube(b,[u,y,v],.015,iron)
          a=b
        }
      }
      last={here,cable}
    }
  }
  yield
  const mesh=plainPiece(g.finish())
  mesh.name='Ajojohdot ja portaalit'
  const heads=bulbs.finish(),darkness=number()
  // The rough outdoor slabs return a faint reflection of the mast heads.
  const release=lightPlatforms(group,lamps,4.1,darkness,.035)
  return {mesh,bases,lamps,heads,release,update(night:number){
    darkness.value=night
    heads.visible=mesh.visible
    heads.material.color.setRGB(1,.9,.74).multiplyScalar(.85+2.35*night)
  }}
}
