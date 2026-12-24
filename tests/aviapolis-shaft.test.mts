import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {OPEN,wellWalls} from '../web/stations/rail/aviapolis-access.js'
import {entrances} from '../web/stations/rail/airport-plan.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {xyz} from '../web/render/mesh.js'

test('a rider on the Aviapolis escalators sees nothing of the outside',()=>{
  for(const {name,flights:[p]} of entrances.filter(e=>e.station==='Aviapolis')){
    const batch=new StationBatch(),root=new Group()
    wellWalls(batch,p,true)
    // As in the game: walls have two sides, lit surfaces one.
    batch.add(root,new MeshBasicMaterial({side:DoubleSide}),'walls')
    batch.glow.add(root,new MeshBasicMaterial(),'lit')
    root.updateMatrixWorld(true)
    assert(root.children.every(o=>o instanceof Mesh))
    const at=(s:number,r:number,h:number)=>new Vector3(...xyz(p,r,s*p.rise/p.length+h,s))
    const closed=(eye:Vector3,look:Vector3,what:string)=>{
      const way=look.clone().sub(eye),length=way.length()
      assert(new Raycaster(eye,way.normalize(),0,length+.05).intersectObjects(root.children).length,`${name} is open ${what}`)
    }
    // Over the sloping lifts, and through the joints of the wall on the other side.
    for(let s=2;s<p.length-OPEN-1;s+=5)for(const h of [2.6,3,3.5])closed(at(s,.6,1.65),at(s,2.72,h),`${h} m over the step at ${s} m`)
    for(let s=1;s<p.length-2;s+=.01)closed(at(s+.5,-1,1.65),at(s,-2.46,1.2),`in the wall at ${s.toFixed(2)} m`)
    // Between the ceilings at the foot.
    for(const s of [1.5,3,5])closed(at(s,-1,2),new Vector3(...xyz(p,-1,3.55,0)),`over the foot, seen from ${s} m`)
  }
})
