import * as T from 'three'
import {MeshBasicNodeMaterial,NodeMaterial,type Node} from 'three/webgpu'
import {Break,Discard,Fn,If,Loop,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,depth,exp2,float,floor,fract,hash,int,log2,max,min,mix,positionGeometry,positionWorld,smoothstep,step,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {burning} from '../../render/lit-windows.js'
import type {Display} from '../../render/gpu/display.js'
import type {SkyUniforms} from '../../render/weather.js'

type F=Node<'float'>
type V4=Node<'vec4'>
/** The other way to show the far city: a picture of all roofs from straight above, which holds their heights, and rays through it. */
export function reliefCity(display:Display,roofs:readonly T.Mesh[],u:Pick<SkyUniforms,'night'|'snow'|'awake'|'shutter'|'skyMid'|'shaded'|'open'>,[left,top,right,bottom]:readonly number[],side:number){
  const map=new T.RenderTarget(side,side,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  const paint=new MeshBasicNodeMaterial({fog:false}),scene=new T.Scene()
  paint.fragmentNode=vec4(attribute<'vec3'>('paint','vec3'),positionWorld.y.div(100))
  for(const {geometry} of roofs)scene.add(new T.Mesh(geometry,paint))
  const eye=new T.OrthographicCamera(left,right,-top,-bottom,1,1000)
  eye.position.y=500
  eye.up.set(0,0,-1)
  eye.lookAt(0,0,0)
  const before=display.getRenderTarget(),clear=display.getClearAlpha()
  // Where no house stands the height is nothing.
  display.setClearAlpha(0)
  display.setRenderTarget(map)
  display.render(scene,eye)
  display.setRenderTarget(before)
  display.setClearAlpha(clear)
  const from=vec2(left,top),span=vec2(right-left,bottom-top),TALL=95
  const m=new NodeMaterial()
  m.side=T.BackSide
  m.lights=false
  // Drawn after the ground: the depth of the box says nothing about the houses in it.
  m.depthTest=m.depthWrite=false
  const read=(xz:Node<'vec2'>)=>(texture(map.texture,xz.sub(from).div(span)).level(float(0)) as unknown as V4)
  const box=new T.Mesh(new T.BoxGeometry(right-left,TALL,bottom-top).translate((left+right)/2,TALL/2,(top+bottom)/2),m)
  box.frustumCulled=false
  box.renderOrder=1
  m.fragmentNode=Fn(()=>{
    const ray=positionWorld.sub(cameraPosition).normalize().toVar(),down=ray.y.min(-.0005)
    // From where the ray gets below the tallest roof to the ground.
    const near=max(cameraPosition.y.sub(TALL).div(down.negate()),0).toVar(),far=cameraPosition.y.div(down.negate()).min(near.add(6000)).toVar()
    const steps=220,stride=far.sub(near).div(steps).toVar(),t=near.toVar(),found=float(0).toVar()
    Loop(int(steps),()=>{
      const p=cameraPosition.add(ray.mul(t)),h=read(p.xz).a.mul(100)
      If(h.greaterThan(p.y).and(h.greaterThan(1)),()=>{found.assign(1);Break()})
      t.addAssign(stride)
    })
    If(found.lessThan(.5),()=>{Discard()})
    const lo=t.sub(stride).toVar(),hi=t.toVar()
    Loop(int(7),()=>{
      const mid=lo.add(hi).mul(.5).toVar(),p=cameraPosition.add(ray.mul(mid))
      If(read(p.xz).a.mul(100).greaterThan(p.y),()=>{hi.assign(mid)}).Else(()=>{lo.assign(mid)})
    })
    const hit=cameraPosition.add(ray.mul(hi)).toVar(),clip=cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(hit,1)).toVar()
    depth.assign(clip.z.div(clip.w))
    const own=read(hit.xz).toVar(),over=own.a.mul(100).sub(hit.y),wall=step(1.2,over).toVar()
    const apart=hi.mul(.0009),st=vec2(hit.x.add(hit.z).div(3.4),hit.y.div(3.3)),level=max(0,log2(max(apart.div(3.4),.001).mul(2.6))).min(6)
    const lamps=(k:F)=>{
      const size=exp2(k),cell=st.div(size),place=floor(cell),home=hash(place.x.add(2e4).add(place.y.mul(131)).add(k.mul(4099)).add(own.r.mul(997))).toVar()
      const pane=smoothstep(-.05,.05,vec2(.24,.29).sub(fract(cell).sub(.5).abs()))
      return vec3(1,.58,.28).mul(burning(home,u.night,u.awake.x.mul(.38))).mul(pane.x.mul(pane.y)) as unknown as Node<'vec3'>
    }
    const whole=floor(level),shine=mix(lamps(whole),lamps(whole.add(1)),level.fract())
    const light=mix(u.open,u.shaded.mul(.7),wall)
    return vec4(own.rgb.mul(light).add(shine.mul(wall).mul(u.night).mul(u.shutter).mul(.75)),1)
  })()
  void varying;void positionGeometry;void min
  return {mesh:box,map,dispose(){map.dispose();m.dispose();paint.dispose();box.geometry.dispose()}}
}
