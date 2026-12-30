import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Group,Vector3} from 'three'
import {aim,type Cabin} from '../web/render/cabin-sun.js'

function look(height:number,way:number,turn:number){
  const body=new Group()
  body.position.set(4200,6,-900)
  body.rotation.y=turn
  body.updateMatrixWorld(true)
  const eye=body.localToWorld(new Vector3(.6,1.6,2.3)),cabin:Cabin={car:body,body,half:1.22,height:2.8,eye,riders:new Group()}
  const from=new DirectionalLight(),light=new DirectionalLight()
  from.target.position.copy(eye)
  from.position.copy(eye).add(new Vector3(Math.cos(way)*Math.cos(height),Math.sin(height),Math.sin(way)*Math.cos(height)).multiplyScalar(90))
  from.target.updateMatrixWorld()
  from.updateMatrixWorld()
  const [wide,high,deep]=aim(light,cabin,from)
  return {body,wide,high,deep,at:(x:number,y:number,z:number)=>body.localToWorld(new Vector3(x,y,z)).applyMatrix4(light.shadow.matrix)}
}

test('the map of the sun in a car holds all of it around the eye, at any hour and in any direction',()=>{
  for(const height of [.05,.12,.5,.93])for(const way of [0,.7,1.6,3,4.4])for(const turn of [0,.4,-1.3]){
    const {at,wide,high}=look(height,way,turn)
    for(const x of [-1.2,1.2])for(const y of [.35,2.7])for(const z of [-7,2,11]){
      const {x:u,y:v,z:w}=at(x,y,z)
      assert.ok(Math.min(u,v,w)>=0&&Math.max(u,v,w)<=1,`${[height,way,turn]}: ${[x,y,z]} lies at ${[u,v,w]}`)
    }
    assert.ok(wide/4096<.006&&high/1024<.0045,`points of ${wide/4096} by ${high/1024} m`)
  }
})

test('a place nearer to the sun lies as many metres before the one behind it as in the car',()=>{
  const {at,deep,wide,high}=look(.12,.7,.4),a=at(.9,1,2),b=at(-.4,.8,2.5)
  const apart=Math.hypot((a.x-b.x)*wide,(a.y-b.y)*high,(a.z-b.z)*deep)
  assert.ok(Math.abs(apart-Math.hypot(1.3,.2,.5))<.005,String(apart))
})
