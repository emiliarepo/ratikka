import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh,Raycaster,Vector3} from 'three'
import {createMetroTrain} from '../web/vehicles/m300/index.js'

test('the near M300 cab partition blocks the aisle when shut and clears it when open',t=>{
  // Original destination textures need a canvas object, not a browser or a renderer.
  const ctx=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
    k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')})
  const stock=createMetroTrain({detail:'near'})
  t.after(()=>stock.dispose())
  const ray=new Raycaster(new Vector3(.1,2.23,-8.5),new Vector3(0,0,1),0,.75)
  assert.ok(stock.leadCab)
  const {car,partition}=stock.leadCab
  const blocking=()=>{car.updateMatrixWorld(true);return ray.intersectObject(car,true).filter(h=>h.object instanceof Mesh).length}
  assert.ok(blocking()>0,'the closed leaf blocks the aisle')
  assert.ok(partition.setAngle(86*Math.PI/180))
  assert.equal(blocking(),0,'the open leaf clears the aperture')
  assert.ok(partition.setAngle(0))
  assert.ok(blocking()>0)
})
