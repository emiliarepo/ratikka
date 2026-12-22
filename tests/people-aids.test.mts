import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh,Matrix4,Vector3,type Group} from 'three'
import {createLife,type StreetPerson} from '../web/life/people/index.js'
import {aidOf,HANDLE,paceOf,RIM,type Aid} from '../web/life/people/aid.js'
import {boneCount} from '../web/life/people/body/clay.js'
import {ageOf,lookOf} from '../web/life/people/body/look.js'
import {poseSize,strike} from '../web/life/people/body/pose.js'

const ids=Array.from({length:20000},(_,i)=>1000000+i*97)
const all=(aid:Aid)=>ids.filter(id=>aidOf(id,true)===aid)
const owners={stick:all('stick'),pram:all('pram'),chair:all('chair')}
const having=(aid:Aid)=>owners[aid]
const person=(id:number,more:Partial<StreetPerson>={}):StreetPerson=>({id,x:0,y:0,z:0,yaw:0,speed:1.1,pose:'walk',...more})
const pose=(p:StreetPerson,distance:number)=>
  strike(p,lookOf(p.id,'summer'),0,distance,new Float32Array(boneCount*12),0)
/** The middle of a closed hand, from the forearm. */
const palm=(m:Matrix4)=>new Vector3(0,-.32,0).applyMatrix4(m)
/** Lowest corner of everything that is drawn in pieces. */
function lowest(group:Group){
  const m=new Matrix4(),v=new Vector3();let low=Infinity
  for(const mesh of group.children)if(mesh instanceof InstancedMesh&&mesh.visible){
    const at=mesh.geometry.attributes.position
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      for(let k=0;k<at.count;k++)low=Math.min(low,v.fromBufferAttribute(at,k).applyMatrix4(m).y)
    }
  }
  return low
}

test('sticks belong to old people, prams to adults, and wheels stay on flat ways',()=>{
  const share=(aid:Aid)=>having(aid).length/ids.length
  assert.ok(share('stick')>.02&&share('stick')<.08,`${share('stick')}`)
  assert.ok(share('pram')>.01&&share('pram')<.05,`${share('pram')}`)
  assert.ok(share('chair')>.005&&share('chair')<.03,`${share('chair')}`)
  for(const id of ids){
    const aid=aidOf(id,true),flat=aidOf(id,false),age=ageOf(id)
    assert.equal(age,lookOf(id,'winter').age)
    assert.ok(flat===undefined||flat==='stick')
    if(aid==='stick'){assert.ok(age>=72);assert.equal(flat,'stick')}
    if(aid==='pram')assert.ok(age>=23&&age<46)
    assert.ok(paceOf(id)>.6&&paceOf(id)<=1)
  }
})

test('hands hold the handle, the rims and the stick through the whole step',()=>{
  assert.equal(poseSize,boneCount*12)
  for(let i=0;i<8;i++)for(let distance=0;distance<3;distance+=.13){
    // Uphill and downhill the handle turns with the pram.
    const climb=(i%3-1)*.12,pram=pose(person(having('pram')[i],{aid:'pram',climb}),distance)
    for(const s of [0,1]){
      const hand=palm(pram.fore[s]),bar=new Vector3((s?1:-1)*HANDLE[0],HANDLE[1],HANDLE[2]).applyAxisAngle(new Vector3(1,0,0),climb)
      assert.ok(hand.distanceTo(bar)<.11,`pram ${hand.distanceTo(bar)}`)
    }
    const chair=pose(person(having('chair')[i],{aid:'chair',pose:'sit'}),distance)
    for(const s of [0,1]){
      const {x,y,z}=palm(chair.fore[s]),out=Math.hypot(y-RIM[1],z-RIM[2])-RIM[3]
      assert.ok(Math.abs(out)<.12&&Math.abs(Math.abs(x)-RIM[0])<.1,`chair ${out} ${x}`)
    }
    const old=pose(person(having('stick')[i],{aid:'stick'}),distance)
    const [tip,handle]=old.stick!
    assert.ok(palm(old.fore[1]).distanceTo(new Vector3(...handle))<.11)
    assert.ok(tip[1]>-.01&&tip[1]<.09&&handle[1]>.6)
  }
})

test('the tip of a stick stands still on the ground while the body goes past',()=>{
  const id=having('stick')[0];let held=0
  let last:number|undefined
  for(let distance=0;distance<3;distance+=.01){
    const [tip]=pose(person(id,{aid:'stick'}),distance).stick!
    const z=tip[1]<.001?tip[2]-distance:undefined
    if(z!==undefined&&last!==undefined&&Math.abs(z-last)<.006)held++
    last=z
  }
  assert.ok(held>110,`${held} of 300`)
})

test('wheels stand on the ground, and aids cost a few draws',()=>{
  const life=createLife()
  const crowd=(aid:Aid|undefined)=>{
    const people=(['pram','stick','chair'] as const).flatMap((kind,k)=>having(kind).slice(0,5).map((id,i)=>
      person(id,{x:i*2,z:k*3,...(aid===undefined?{}:{aid:kind,pose:kind==='chair'?'sit':'walk'})})))
    for(let i=0;i<20;i++)life.update({time:0,season:'summer',people,eye:{x:4,y:1.6,z:3}})
  }
  crowd(undefined)
  const before=life.group.children.filter(m=>m.visible).length
  crowd('stick')
  const low=lowest(life.group)
  assert.ok(low>-.03&&low<.03,`${low}`)
  assert.ok(life.group.children.filter(m=>m.visible).length-before<=16)
})
