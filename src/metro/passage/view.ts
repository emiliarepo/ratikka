import * as T from 'three'
import {createPassage} from './index.js'
import type {Layout} from './walk.js'

// The street and platform use different render layers. Limit the view into
// a link to the open rectangle in the jamb, without cutting the city mesh.
function frame(outer:number,inside:number,low:number,high:number,extra:number,colour?:number){
  const shape=new T.Shape()
  shape.moveTo(-outer,low-extra)
  shape.lineTo(outer,low-extra)
  shape.lineTo(outer,high+extra)
  shape.lineTo(-outer,high+extra)
  shape.closePath()
  const hole=new T.Path()
  hole.moveTo(-inside,low);hole.lineTo(-inside,high)
  hole.lineTo(inside,high);hole.lineTo(inside,low);hole.closePath()
  shape.holes.push(hole)
  return new T.Mesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({
    side:T.DoubleSide,color:colour??0,colorWrite:colour!==undefined,
  }))
}

export function passageView(){
  const scene=new T.Scene(),dark=new T.Color(0x030407)
  const key=new T.DirectionalLight(0xfff3dd,2.08)
  key.position.set(6,7,-4)
  const gate=new T.Group()
  gate.renderOrder=-10
  const mask=frame(600,1.9,-.08,3.64,600)
  const rim=frame(1.9,1.78,.005,3.53,.1,0x263336)
  rim.position.z=.006
  gate.add(mask,rim)
  scene.add(gate,key,new T.HemisphereLight(0xfffaff,0x9398a1,1.75))
  let built:ReturnType<typeof createPassage>|undefined,active:Layout|undefined
  function clear(){
    built?.dispose()
    built=undefined
    active=undefined
  }
  function draw(display:T.WebGLRenderer,camera:T.PerspectiveCamera,route:Layout,high:boolean,clock:number,
                base:boolean,entry?:'street'|'platform',keepDepth=false){
    gate.visible=!!entry
    if(entry){
      const start=entry==='street'
      const link=route.keila?.link??route.harbour
      const p=start&&link?link.street(route.entrance):route.sample(start?0:route.length)
      const intoHarbour=start&&link?Math.PI:0
      const bearing=p.bearing+(start?intoHarbour:Math.PI)
      gate.scale.x=start&&link&&route.entrance===link.b?.66:1
      const dx=camera.position.x-p.x,dz=camera.position.z-p.z
      const d=dz*Math.cos(bearing)-dx*Math.sin(bearing)
      if(d<.04||d>4.5||Math.abs(dx*Math.cos(bearing)+dz*Math.sin(bearing))>1.5)return
      gate.position.set(p.x,p.y,p.z)
      gate.rotation.y=-bearing
    }
    if(!built||active!==route){
      clear()
      built=createPassage(route,high?'high':'light')
      scene.add(built.group)
      active=route
    }
    built.update(clock)
    const reset=display.autoClear,exposure=display.toneMappingExposure
    display.autoClear=!base
    display.toneMappingExposure=1
    scene.background=base?null:dark
    if(base&&!keepDepth)display.clearDepth()
    try{display.render(scene,camera)}
    finally{display.autoClear=reset;display.toneMappingExposure=exposure}
  }
  return {draw,clear,dispose(){
    clear()
    for(const mesh of [mask,rim]){mesh.geometry.dispose();mesh.material.dispose()}
    scene.clear()
  }}
}
