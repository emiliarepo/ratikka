import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {complete} from '../web/core/works.js'
import {exhaustAll} from '../web/life/winter/exhaust.js'
import {steaming} from '../web/render/frost.js'
import type {Puffs} from '../web/life/winter/puffs.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {readModel,type Shape} from '../web/render/models.js'
import {bodyOf,coachworks,SCULPTS,sculptOf,shapeOf,sizesOf} from '../web/vehicles/cars/coachwork.js'
import {seed} from '../web/life/people/kit.js'
import {joined,sculpted,standing} from '../web/vehicles/cars/sculpted.js'

const open=async(name:string)=>{
  const {buffer,byteOffset,byteLength}=gunzipSync(await readFile(new URL(`../web/models/${name}.bin`,import.meta.url)))
  return complete(readModel(buffer.slice(byteOffset,byteOffset+byteLength) as ArrayBuffer))
}
/** Both files as one. The second one numbers its materials anew. */
const read=async()=>{
  const files=await Promise.all(['cars','cars_more'].map(open)),materials=[...new Set(files.flatMap(f=>f.materials))]
  const parts=new Map(files.flatMap(f=>[...f.parts].map(([name,levels])=>[name,levels.map(shape=>({...shape,material:shape.material.map(m=>materials.indexOf(f.materials[m]))}))] as const)))
  return {materials,parts}
}
const box=(p:Float32Array)=>[0,1,2].map(k=>{
  let low=Infinity,high=-Infinity
  for(let i=k;i<p.length;i+=3){low=Math.min(low,p[i]);high=Math.max(high,p[i])}
  return [low,high] as const
})

test('a sculpted car fills the place that traffic and parking keep for it, and its lamps lie where they shine',async()=>{
  const {materials,parts}=await read()
  for(let i=0;i<SCULPTS;i++){
    const {l,w,roof,r,nose}=sizesOf(i)
    for(const name of ['','-half','-glass','-driver','-head','-wheel','-snow'])assert.ok(parts.has(i+name),i+name)
    for(const shape of [...parts.get(String(i))!,...parts.get(i+'-half')!]){
      const [x,,z]=box(shape.position)
      assert.ok(x[1]<w+.25&&-x[0]<w+.25&&z[1]<l+.08&&-z[0]<l+.03,`body ${i}: ${JSON.stringify([x,z])}`)
      const lens=[...shape.material].flatMap((m,k)=>materials[m]==='lens'?[k]:[])
      for(const k of lens)assert.ok(Math.abs(shape.position[3*k+1]-nose*.8)<.12&&shape.position[3*k+2]<-l+.42)
    }
    for(const shape of parts.get(i+'-half')!)assert.ok(shape.material.some(m=>materials[m]==='lens'))
    const [,glass]=box(parts.get(i+'-glass')![0].position)
    assert.ok(glass[1]<roof+.02)
    const [,tyre]=box(parts.get(i+'-wheel')![0].position)
    assert.ok(Math.abs(tyre[1]-r)<.002&&Math.abs(tyre[0]+r)<.002)
  }
})

test('a sculpted car stands on its wheels inside its own sides, and what looks up from it sees the sky',async()=>{
  const {materials,parts}=await read(),paint=materials.indexOf('paint'),gloss=materials.indexOf('gloss')
  for(let i=0;i<SCULPTS;i++){
    const {w,r,belt,roof,van,axles}=sizesOf(i),[across]=box(parts.get(i+'-wheel')![0].position)
    assert.ok(w-.012+across[1]<=w+.001,`the tyres of body ${i} stand out by ${across[1]-.012}`)
    // Beside each wheel the opening reaches further out than the tyre.
    const {position:p,material}=parts.get(i+'-half')![0]
    for(const axle of axles){
      let lip=0
      for(let k=0;k<material.length;k++)if(material[k]===paint&&Math.abs(p[3*k+2]-axle)<.12&&p[3*k+1]>r*1.9&&p[3*k+1]<r*2.5)lip=Math.max(lip,p[3*k])
      assert.ok(lip>w-.035&&lip<w+.03,`the opening of body ${i} at ${axle} lies at ${lip}`)
    }
    for(const shape of parts.get(String(i))!){
      const {position:at,normal,index}=shape
      const level=(k:number)=>(shape.material[k]===paint||shape.material[k]===gloss)&&Math.abs(normal[3*k+1])>=.9&&at[3*k+1]>=(van?roof-.25:belt-.05)&&at[3*k+1]<=roof+.01
      let up=0,open=0
      for(let k=0;k<shape.material.length;k++)if(level(k)&&normal[3*k+1]>0){up++;open+=shape.open[k]}
      // Square metres seen from above. Only the folded edge of a lid and the underside of a spoiler look down, and they are narrow.
      const area=[0,0]
      for(let t=0;t<index.length;t+=3){
        const [i,j,k]=index.subarray(t,t+3)
        if(![i,j,k].every(level))continue
        const [ax,az,bx,bz]=[at[3*j]-at[3*i],at[3*j+2]-at[3*i+2],at[3*k]-at[3*i],at[3*k+2]-at[3*i+2]]
        area[normal[3*i+1]>0?0:1]+=Math.abs(ax*bz-az*bx)/2
      }
      assert.ok(area[0]>.5&&area[0]>12*area[1],`body ${i}: ${area[0].toFixed(2)} m² look up and ${area[1].toFixed(2)} m² down`)
      assert.ok(open/up>.8*255,`the roof of body ${i} sees ${open/up/255} of the sky`)
    }
  }
})

/** What the paint of a side shows at `z` along the car and `y` up: how far its normal leans up, and along the car. */
function sideOf({position:p,normal:n,index,material}:Shape,paint:number){
  const faces:{k:readonly number[];z:number[];y:number[];size:number}[]=[]
  for(let t=0;t<index.length;t+=3){
    const k=[index[t],index[t+1],index[t+2]]
    if(material[k[0]]!==paint||k.some(i=>n[3*i]<.8))continue
    const z=k.map(i=>p[3*i+2]),y=k.map(i=>p[3*i+1]),size=(z[1]-z[0])*(y[2]-y[0])-(z[2]-z[0])*(y[1]-y[0])
    if(Math.abs(size)>1e-9)faces.push({k,z,y,size})
  }
  return (z0:number,y0:number)=>{
    let out=-Infinity,lean:readonly [number,number]|undefined
    for(const {k,z,y,size} of faces){
      if(z0<Math.min(...z)||z0>Math.max(...z)||y0<Math.min(...y)||y0>Math.max(...y))continue
      const b=((z0-z[0])*(y[2]-y[0])-(z[2]-z[0])*(y0-y[0]))/size,c=((z[1]-z[0])*(y0-y[0])-(z0-z[0])*(y[1]-y[0]))/size,share=[1-b-c,b,c]
      if(Math.min(...share)<0)continue
      const at=(list:Float32Array,axis:number)=>share.reduce((sum,q,i)=>sum+q*list[3*k[i]+axis],0),x=at(p,0)
      if(x>out){out=x;lean=[at(n,1),at(n,2)]}
    }
    return lean
  }
}

test('the side of every car is pressed sheet: along the doors its normal never sways, or it would mirror the street in waves',async()=>{
  const {materials,parts}=await read(),paint=materials.indexOf('paint')
  for(let i=0;i<SCULPTS;i++){
    const {axles:[front,rear],r,belt,van}=sizesOf(i),side=sideOf(parts.get(i+'-half')![0],paint)
    /** How far it turns to and fro between two heights beyond where it ends up. */
    const sway=(from:number,to:number,a:number,b:number)=>{
      const rows:number[][]=[[],[]]
      for(let y=from;y<to;y+=.04)for(const axis of [0,1]){
        const row:number[]=[]
        for(let z=a;z<b;z+=.04){const lean=side(z,y);if(lean)row.push(lean[axis])}
        assert.ok(row.length>15,`body ${i} has no side at ${y}`)
        rows[axis].push(row.slice(1).reduce((sum,v,k)=>sum+Math.abs(v-row[k]),0)-Math.abs(row.at(-1)!-row[0]))
      }
      // A crease that climbs a little cuts one row on its way. A wave cuts them all.
      return Math.max(...rows.map(list=>list.toSorted((p,q)=>q-p)[1]))
    }
    // The flared lip of an arch ends 24 cm from the tyre.
    const doors=sway(.44,.68,front+r+.24,rear-r-.24)
    assert.ok(doors<.04,`body ${i} sways by ${doors}`)
    if(!van)continue
    const wall=sway(1.12,1.75,belt-.6,rear+.45)
    assert.ok(wall<.012,`the wall of the van sways by ${wall}`)
    // From the crease to the roof it is nearly flat, and below the crease there is one soft bow without a hollow.
    const up=(y:number)=>side(.4,y)![0]
    for(let y=.92;y<1.74;y+=.04)assert.ok(Math.abs(up(y+.04)-up(y))<.012,`the wall turns at ${y}`)
    for(let y=.42;y<.7;y+=.04)assert.ok(up(y+.04)>up(y)-.002&&up(y)<.02,`a hollow in the side of the van at ${y}`)
  }
})

test('no single corner of a panel is darker than its neighbours, or it shows as a smudge with straight sides',async()=>{
  const {materials,parts}=await read(),paint=materials.indexOf('paint')
  for(let i=0;i<SCULPTS;i++)for(const name of [String(i),i+'-half'])for(const [level,{position:p,normal:n,open,material,index}] of parts.get(name)!.entries()){
    const near=new Map<number,Set<number>>(),join=(a:number,b:number)=>{
      // Only corners that look the same way lie on one smooth sheet.
      if(n[3*a]*n[3*b]+n[3*a+1]*n[3*b+1]+n[3*a+2]*n[3*b+2]>.9)near.set(a,(near.get(a)??new Set()).add(b))
    }
    for(let t=0;t<index.length;t+=3)if(material[index[t]]===paint)for(let k=0;k<3;k++){
      const a=index[t+k],b=index[t+(k+1)%3]
      join(a,b);join(b,a)
    }
    for(const [a,list] of near){
      if(list.size<3)continue
      const mean=[...list].reduce((sum,b)=>sum+open[b],0)/list.size,at=[0,1,2].map(k=>p[3*a+k].toFixed(2)).join()
      assert.ok(mean-open[a]<.08*255,`body ${name}, level ${level}: the corner at ${at} sees ${open[a]} of the sky and its neighbours ${mean.toFixed()}`)
    }
  }
})

test('a standing tyre is flat where it touches the road, and never below it',async()=>{
  const {materials,parts}=await read(),wheel=parts.get('3-wheel')![0],car=sizesOf(3)
  const shape=standing(wheel,car).slice(0,1),g=joined(shape,materials),p=g.attributes.position
  let low=Infinity,flat=0,wide=0
  for(let i=0;i<p.count;i++){
    low=Math.min(low,p.getY(i))
    if(p.getY(i)<.0005)flat++
    wide=Math.max(wide,Math.abs(p.getX(i)))
  }
  assert.ok(Math.abs(low)<1e-6)
  assert.ok(flat>=8,`${flat} corners touch the road`)
  assert.ok(wide<car.w+.012)
})

test('only Ultra asks for the sculpted cars, and the electric one shares the sizes of the tall one',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(4)
  assert.equal(sculpted(0),undefined)
  startGraphics(before)
  assert.equal(shapeOf(7),1)
  for(let i=0;i<SCULPTS;i++){
    const {l,w,axles:[front,rear],r}=sizesOf(i),plain=coachworks[shapeOf(i)]
    assert.deepEqual([l,w],[plain.l,plain.w])
    assert.ok(-front+r<l-.3&&rear+r<l-.3)
  }
  assert.deepEqual(new Set(Array.from({length:128},(_,h)=>sculptOf(1,h))),new Set([1,7]))
  assert.deepEqual(new Set(Array.from({length:256},(_,h)=>sculptOf(3,h))),new Set([3,8]))
  assert.deepEqual(new Set(Array.from({length:256},(_,h)=>sculptOf(0,h))),new Set([0,9]))
  for(const shape of [2,4,5,6])assert.equal(sculptOf(shape,255),shape)
})

test('below five degrees of frost some waiting cars steam from their pipes now and then, and an electric one never does',()=>{
  const before=levels.indexOf(initialLevel),puffs:number[]=[],air=steaming.value
  let steams=0,still=0
  startGraphics(5)
  const add:Puffs['add']=(...row)=>{puffs.push(row[4])}
  for(const cold of [0,.2])for(let id=0;id<40;id++){
    puffs.length=0
    steaming.value=cold
    for(let i=0;i<100;i++)exhaustAll({add} as Puffs,[{id,type:'car',x:0,y:0,z:0,yaw:0,speed:0}],{x:5,z:0},100+i*.05,100+(i+1)*.05)
    const h=seed(id+311),shape=bodyOf(h>>>9)
    if(!cold||sculptOf(shape,h)===7)assert.equal(puffs.length,0)
    else if(puffs.length){
      steams++
      assert.ok(puffs.length>=8&&puffs.length<=16&&puffs.every(z=>z>1.8),`${id}: ${puffs.length}`)
    }else still++
  }
  assert.ok(steams>8&&still>4,`${steams} steam and ${still} do not`)
  steaming.value=air
  startGraphics(before)
})
