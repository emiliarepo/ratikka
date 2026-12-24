import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {OPEN,wellWalls} from '../web/stations/rail/aviapolis-access.js'
import {entrances} from '../web/stations/rail/airport-plan.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {xyz} from '../web/render/mesh.js'

test('a rider on the Aviapolis escalators sees no daylight over the sloping lifts',()=>{
  for(const {name,flights:[p]} of entrances.filter(e=>e.station==='Aviapolis')){
    const batch=new StationBatch(),root=new Group()
    wellWalls(batch,p,true)
    // Seen from the front only, as in the game.
    const material=new MeshBasicMaterial()
    for(const part of [batch,batch.glow])part.add(root,material,'shaft')
    root.updateMatrixWorld(true)
    assert(root.children.every(o=>o instanceof Mesh))
    const at=(s:number,r:number,h:number)=>new Vector3(...xyz(p,r,s*p.rise/p.length+h,s))
    for(let s=2;s<p.length-OPEN-1;s+=5)for(const h of [2.6,3,3.5]){
      const eye=at(s,.6,1.65),look=at(s,2.72,h).sub(eye),length=look.length()
      const [hit]=new Raycaster(eye,look.normalize(),0,length+.05).intersectObjects(root.children)
      assert(hit,`${name} is open ${h} m over the step at ${s} m`)
    }
  }
})
