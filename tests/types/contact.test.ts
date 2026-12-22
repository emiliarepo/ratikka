import type {Object3D,Material} from 'three'
import {buildSupports,networkWires,type ContactEmit,type ContactDefer} from '../../src/town/track/wires/index.js'
import {kansiWires} from '../../src/town/ground/decks/index.js'
import type {Routes,Point} from '../../src/core/route.js'

declare const data:unknown, records:unknown, routes:Routes, layer:Object3D, finish:Material
const emit:ContactEmit<Object3D>=(mesh,layer)=>{
  if(mesh){
    layer.add(mesh)
    mesh.userData.dispose()
  }
}
const defer:ContactDefer<Object3D>=(_mid,_range,build)=>build(emit)
const {covered,contactHeight:height}=kansiWires(data),clearance={covered,height}
const bases:Point[]=buildSupports(routes,records,emit,layer,finish,finish,data,clearance,defer)
const contactAt=networkWires(routes,data,emit,layer,finish,clearance,defer)
const wire:Point=contactAt('12-0',12.5)
