import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {OPEN,tallShaft} from '../web/stations/rail/aviapolis-access.js'
import {entrances} from '../web/stations/rail/airport-plan.js'
import {Sheets} from '../web/stations/rail/lentoasema-finish.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {Batch,xyz} from '../web/render/mesh.js'

test('a rider on the Aviapolis escalators sees nothing of the outside',()=>{
  for(const {name,flights:[p]} of entrances.filter(e=>e.station==='Aviapolis')){
    const batch=new StationBatch(),root=new Group(),cast=new Sheets(),rough=new Sheets()
    tallShaft(batch,new Batch(),{cast,rough} as unknown as Parameters<typeof tallShaft>[2],p)
    // As in the game: walls have two sides, lit surfaces one.
    for(const b of [batch,cast,rough])b.add(root,new MeshBasicMaterial({side:DoubleSide}),'walls')
    batch.glow.add(root,new MeshBasicMaterial(),'lit')
    root.updateMatrixWorld(true)
    assert(root.children.every(o=>o instanceof Mesh))
    const at=(s:number,r:number,h:number)=>new Vector3(...xyz(p,r,s*p.rise/p.length+h,s))
    const closed=(eye:Vector3,look:Vector3,what:string)=>{
      const way=look.clone().sub(eye),length=way.length()
      assert(new Raycaster(eye,way.normalize(),0,length+.05).intersectObjects(root.children).length,`${name} is open ${what}`)
    }
    // Over the sloping lifts, through the wall on the other side, and through the roof.
    for(let s=2;s<p.length-OPEN-1;s+=5)for(const h of [2.6,3,3.5])closed(at(s,.6,1.65),at(s,7.3,h),`${h} m over the step at ${s} m`)
    for(let s=1;s<p.length-2;s+=.03)closed(at(s+.5,-1,1.65),at(s,-4.2,1.2),`in the wall at ${s.toFixed(2)} m`)
    for(let s=1;s<p.length-OPEN-1;s+=.31)closed(at(s,0,1.65),at(s,.4,6),`in the roof at ${s.toFixed(2)} m`)
  }
})
