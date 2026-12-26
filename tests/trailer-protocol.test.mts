import test from 'node:test'
import assert from 'node:assert/strict'
import {cover,FRONT,halves,hitch,PIN,REAR} from '../web/life/traffic/hitch.js'
import {Flow} from '../web/life/traffic/flow/index.js'
import {build} from '../web/life/traffic/flow/net.js'
import {covers} from '../web/life/traffic/flow/streets.js'
import {overlaps} from '../web/life/traffic/index.js'

test('the reserved room holds both bodies at every place of a turn',()=>{
  let widest=0
  for(let radius=6;radius<=40;radius+=2)for(let angle=15;angle<=135;angle+=15)for(const side of [1,-1]){
    const turn=angle*Math.PI/180,length=radius*turn
    const at=(s:number)=>{
      const [x,z]=s<0?[s,0]:s<length?[radius*Math.sin(s/radius),radius*(1-Math.cos(s/radius))]:
        [radius*Math.sin(turn)+(s-length)*Math.cos(turn),radius*(1-Math.cos(turn))+(s-length)*Math.sin(turn)]
      return {x,y:0,z:z*side}
    }
    for(let s=-12;s<length+16;s+=.5){
      const p=at(s),q=at(s+3),d=Math.hypot(q.x-p.x,q.z-p.z),lorry=hitch(at(s+FRONT),at(s+PIN),at(s+REAR))
      const box=cover({...p,tx:(q.x-p.x)/d,tz:(q.z-p.z)/d,h:8.2,w:1.28},lorry)
      widest=Math.max(widest,box.w)
      assert.ok(Math.hypot(box.h,box.w)<9.5,'longer than the search for neighbours allows for')
      for(const b of halves(lorry))for(const end of [-1,1])for(const flank of [-1,1]){
        const x=b.x+b.tx*b.h*end-b.tz*1.28*flank-box.x,z=b.z+b.tz*b.h*end+b.tx*1.28*flank-box.z
        const out=Math.max(Math.abs(x*box.tx+z*box.tz)-box.h,Math.abs(x*box.tz-z*box.tx)-box.w)
        assert.ok(out<1e-6,`sticks out ${out.toFixed(2)} m at ${s} m, radius ${radius} m, ${angle} degrees`)
      }
      if(s<-FRONT-2)assert.ok(Math.abs(box.w-1.28)<1e-6&&Math.abs(box.h-8.2)<.03,'as large as a straight lorry before the turn')
    }
  }
  assert.ok(widest>3)
})


const way=(p:number[])=>({p,rank:4,speed:11,daily:10000,oneway:false,forward:1,back:1,bridge:false,ring:false})
const flat={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
const net=build([way([0,900,0,0]),way([-900,0,0,0]),way([0,0,900,0])],[-1000,-1000,1000,1000])

for(const hz of [15,60])test('a lorry turns onto the through road and touches nobody at '+hz+' Hz',()=>{
  const turns=new Set<number>()
  for(const id of [900,901,902,903])for(const offset of [30,45,60,75]){
    const flow=new Flow(net,flat,undefined,0),at=12*3600
    flow.advance(at,0,0)
    assert.ok(flow.accept(0,id,'artic',845,7))
    assert.ok(flow.accept(16,1,'car',900-offset,8))
    const first=flow.visible(at,0,0).find(a=>a.id===id)!
    let previous={x:first.x,z:first.z},bend=0
    for(let i=1;i<=30*hz;i++){
      const clock=at+i/hz
      flow.advance(clock,0,0)
      const cars=flow.visible(clock,0,0),truck=cars.find(a=>a.id===id)
      assert.ok(truck,'lorry vanished in the junction')
      assert.ok(Math.hypot(truck.x-previous.x,truck.z-previous.z)<16/hz,'lorry jumped')
      previous={x:truck.x,z:truck.z}
      bend=Math.max(bend,Math.abs(truck.bend))
      assert.equal(covers(truck).length,2,'a tram must see both halves of a lorry')
      for(const car of cars)if(car.id!==id)
        for(const box of covers(truck))assert.ok(!overlaps(box,covers(car)[0]),'tractor or trailer touched a car')
      if(Math.abs(truck.x)>45)break
    }
    assert.ok(Math.abs(previous.x)>45,'lorry did not clear the junction')
    assert.ok(bend>.1,'trailer did not bend')
    turns.add(Math.sign(previous.x))
  }
  assert.equal(turns.size,2)
})
