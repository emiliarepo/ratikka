import {saloonFor} from '../web/metro/m300/saloon.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Raycaster,Vector3} from 'three'
import {createMetroTrain} from '../web/metro/m300/index.js'
import {m300DoorFrame} from '../web/metro/m300/geometry.js'

const straight={pose:(s:number)=>({x:s,y:0,z:0,tx:1,tz:0})}
const curve={pose:(s:number)=>({x:180*Math.sin(s/180),z:180*(1-Math.cos(s/180)),y:.023*s,
  tx:Math.cos(s/180),tz:Math.sin(s/180)})}
const ray=(x:number,y:number,z:number,dx:number,dz:number,far:number)=>
  new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz),0,far)

for(const stock of ['M100','M200'] as const)for(const detail of ['near','far'] as const){
  test(stock+' '+detail+' fits a pair of pairs, opens only platform doors and follows each car on curves',t=>{
    const train=createMetroTrain({stock,detail})
    t.after(()=>train.dispose())
    train.update(straight,0)
    const bounds=new Box3().setFromObject(train.group,true)
    const half=stock==='M100'?44.2:44.3
    assert.ok(bounds.max.distanceTo(new Vector3(half,bounds.max.y,1.60))<.0001)
    assert.ok(bounds.min.distanceTo(new Vector3(-half,0,-1.60))<.0001)
    assert.ok(bounds.max.y>3.5&&bounds.max.y<3.71)
    const leading=stock==='M100'?39.45:39.20
    const pitch=stock==='M100'?7:6.85
    for(const side of ['left','right'] as const){
      train.update(straight,0,1,side)
      train.group.updateMatrixWorld()
      for(let i=0;i<12;i++){
        const d=train.door(i,side)
        if(i>=9)assert.ok(Math.abs(d.x-leading+(11-i)*pitch)<.001)
        for(const sign of [-1,1])for(const offset of [-.68,-.63,.02,.63,.68]){
          const open=sign===(side==='right'?1:-1)&&Math.abs(offset)<.65
          const hits=ray(d.x+offset,1.48,sign*2,0,-sign,.65).intersectObject(train.group)
          assert.equal(hits.length===0,open,side+' door '+i+' offset '+offset)
        }
      }
    }
    const blocked=(x:number)=>ray(x,2,0,1,0,6).intersectObject(train.group).length>0
    assert.equal(blocked(-3),true)
    assert.equal(blocked(19),stock==='M100')
    train.update(curve,370,.96,'right')
    for(let i=0;i<12;i++){
      const frame=m300DoorFrame(curve,370,i,'right',.96,train.geometry)!
      const d=train.door(i,'right')
      assert.ok(frame.sill.distanceTo(new Vector3(d.x,d.y,d.z))<.00001)
    }
  })
}

test('a passenger can walk only to the end of their own connected saloon',()=>{
  for(const stock of ['M100','M200','M300'] as const)for(const sign of [-1,1]){
    const seat={x:0,z:sign*39,bearing:0,pitch:0},layout=saloonFor(stock)
    for(let i=0;i<1000;i++)layout.floor.move(seat,0,-sign*.10)
    if(stock==='M100')assert.ok(sign*seat.z>23)
    if(stock==='M200')assert.ok(sign*seat.z>2&&sign*seat.z<3)
    if(stock==='M300')assert.ok(sign*seat.z<-40)
    assert.ok(layout.valid(seat))
    assert.equal(layout.connectedToCab({...seat,z:-11}),stock!=='M100')
    assert.equal(layout.connectedToCab({...seat,z:11}),stock==='M300')
    assert.equal(layout.valid({...seat,z:0}),stock==='M300')
    assert.equal(layout.valid({...seat,z:22.1}),stock!=='M100')
  }
})
