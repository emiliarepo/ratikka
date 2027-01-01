import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {float,vec3} from 'three/tsl'
import {MeshLambertNodeMaterial,MeshPhysicalNodeMaterial,type LightingModel,type NodeBuilder} from 'three/webgpu'
import {lampSum,polished} from '../web/render/gpu/lamp-sum.js'
import {LitMaterial,RoundMaterial} from '../web/render/gpu/lit.js'
import {valueOf} from './tsl-value.mjs'

/** What Three makes of a lamp of strength 1, as its `BRDF_GGX` and `direct` say. */
function three(l:Vector3,v:Vector3,n:Vector3,rough:number,f0:number){
  const unit=(x:number)=>Math.min(1,Math.max(0,x)),h=l.clone().add(v).normalize(),a2=Math.max(rough,.045)**4,nl=unit(n.dot(l)),nv=unit(n.dot(v)),nh=unit(n.dot(h)),vh=unit(v.dot(h))
  const low=2**((-5.55473*vh-6.98316)*vh),mirrors=f0*(1-low)+low
  const seen=.5/Math.max(nl*Math.sqrt(a2+(1-a2)*nv*nv)+nv*Math.sqrt(a2+(1-a2)*nl*nl),1e-6),spread=a2/(1-nh*nh*(1-a2))**2/Math.PI
  return [nl*(1-mirrors),nl*mirrors*seen*spread]
}

test('many lamps light a surface as Three lights it by each of them',()=>{
  const way=(a:number,b:number)=>new Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)),n=new Vector3(.1,1,-.05).normalize()
  let seen=0
  for(const rough of [.02,.2,.5,.93])for(const f0 of [.04,.6])for(const low of [.03,.4,1.2])for(const turn of [0,.5,2,3.1])for(const high of [-.1,.3,1.1,low-.1,low]){
    const v=way(0,low),l=way(Math.PI-turn,high),take=polished(vec3(v.x,v.y,v.z),float(n.dot(v)),float(rough),vec3(f0),float(1),float(f0),float(1))
    const {body,gloss}=take(vec3(l.x,l.y,l.z),float(n.dot(l)),()=>vec3(1)),[own,shine]=three(l,v,n,rough,f0)
    assert.ok(Math.abs(valueOf(body)[0]-own)<1e-4,`${valueOf(body)[0]} and not ${own}`)
    assert.ok(Math.abs(valueOf(gloss!)[0]-shine)<=Math.max(1e-4,shine*.002),`${valueOf(gloss!)[0]} and not ${shine} at ${rough}, ${low}, ${turn}, ${high}`)
    if(shine>.1)seen++
  }
  assert.ok(seen>10,'some of them gleam')
})

test('only a surface that Three lights in its plain way takes all lamps at once',()=>{
  const model=(material:{setupLightingModel(builder?:NodeBuilder):unknown})=>material.setupLightingModel() as LightingModel
  assert.ok(lampSum(model(new LitMaterial())))
  assert.ok(lampSum(model(new MeshLambertNodeMaterial())))
  assert.equal(lampSum(model(new RoundMaterial(vec3(1,0,0)))),undefined,'a cable is round')
  const lacquer=new MeshPhysicalNodeMaterial()
  lacquer.clearcoat=1
  assert.equal(lampSum(model(lacquer)),undefined,'lacquer gleams twice')
})
