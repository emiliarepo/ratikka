import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,PerspectiveCamera,Quaternion,Vector3,type Object3D} from 'three'

const noop=()=>{},pen:object=new Proxy({},{get:(_,key)=>/Gradient$/.test(String(key))?()=>({addColorStop:noop}):key==='measureText'?()=>({width:10}):noop,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
const {Cab}=await import('../web/vehicles/desk/parts.js'),{driver,lookThrough}=await import('../web/vehicles/desk/driver.js'),{CLOTH}=await import('../web/vehicles/desk/kit.js')
const {runningTrain}=await import('../web/vehicles/commuter/service.js'),{metroCab}=await import('../web/vehicles/m300/console.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{createX34}=await import('../web/vehicles/x34/index.js')
const {createValmet}=await import('../web/vehicles/valmet/index.js'),{pubCab}=await import('../web/vehicles/sparakoff/console.js')
const {BONES,FINGERS,PALM,bones,digits}=await import('../web/vehicles/desk/arm.js'),{driverView,sights}=await import('../web/vehicles/desk/sight.js'),{Limb}=await import('../web/vehicles/desk/reach.js')
const {Coffee}=await import('../web/core/coffee.js'),{Springs,pathOf}=await import('../web/vehicles/springs.js'),{Route}=await import('../web/core/route.js'),{Trackbed}=await import('../web/core/trackbed.js')
const {gauge}=await import('../web/vehicles/desk/dials.js'),{screens}=await import('../web/vehicles/desk/screens.js')

function cabOf(group:Object3D){
  let cab:InstanceType<typeof Cab>|undefined
  group.traverse(o=>{if(o instanceof Cab)cab??=o})
  assert.ok(cab)
  return cab
}
const train=(stock:'sm2'|'sm4'|'sm5'|'sm7')=>cabOf(runningTrain({line:'I',destination:'Helsinki',number:7,detail:'high'},stock).group)

/** What the desk of each type has, as in photographs of it or in the game before. A desk may get more. It must not lose any of this. */
const desks:Record<string,{cab:()=>InstanceType<typeof Cab>;has:Record<string,number>}>={
  M100:{cab:()=>metroCab('M100'),has:{screen:3,gauge:2,button:13,key:20,paddle:14,lamp:16,lock:2,lever:1,emergency:1,microphone:1,speaker:1}},
  M200:{cab:()=>metroCab('M200'),has:{screen:3,button:29,switch:1,lock:1,lever:1,emergency:1,handset:1,speaker:1}},
  M300:{cab:()=>metroCab('M300'),has:{screen:3,monitor:2,tablet:1,button:22,switch:9,lamp:4,lock:1,lever:1,grip:2,emergency:1,handset:1,speaker:1}},
  Sm2:{cab:()=>train('sm2'),has:{dial:2,lamp:36,button:4,key:16,paddle:7,knob:1,lever:1,emergency:1,handset:1,microphone:1}},
  Sm4:{cab:()=>train('sm4'),has:{screen:2,dial:3,gauge:1,button:8,key:11,knob:5,switch:3,slide:3,lock:1,tablet:1,lever:1,emergency:1,handset:1,microphone:1,speaker:1}},
  Sm5:{cab:()=>train('sm5'),has:{screen:6,dial:3,key:44,switch:3,knob:2,lock:1,lever:1,emergency:1,handset:1,microphone:1,speaker:1,timetable:1}},
  Sm7:{cab:()=>train('sm7'),has:{screen:4,key:23,button:9,lamp:4,knob:1,lever:1,emergency:1,handset:1,microphone:1,timetable:1}},
  X54:{cab:()=>cabOf(createTram().group),has:{screen:3,monitor:1,key:28,button:10,knob:6,lock:1,lever:1,emergency:1,handset:1,sheet:1}},
  X34:{cab:()=>cabOf(createX34().group),has:{screen:3,monitor:1,key:28,button:10,knob:6,lock:1,lever:1,emergency:1,handset:1,sheet:1}},
  Valmet:{cab:()=>cabOf(createValmet().group),has:{button:2,knob:4,paddle:4,emergency:1,sheet:1}}
}
/** The controls that move with the vehicle, on every desk. */
const moving=['bell','doors','emergency','lever','reverse'] as const

test('the desk of every type keeps all its screens, switches and lamps',()=>{
  for(const [name,{cab,has}] of Object.entries(desks)){
    const {fitted,parts}=cab(),actions=new Set(parts.map(part=>part.action))
    for(const [what,count] of Object.entries(has))assert.ok((fitted[what]??0)>=count,`${name}: ${fitted[what]??0} of ${count} ${what}`)
    for(const action of moving)assert.ok(actions.has(action),`${name}: nothing moves for ${action}`)
  }
})

test('no two types share a desk',()=>{
  const seen=new Map<string,string>()
  for(const [name,{cab}] of Object.entries(desks)){
    // Both Artics have the same cab.
    if(name==='X34')continue
    const {fitted}=cab(),list=JSON.stringify(Object.entries(fitted).sort())
    assert.equal(seen.get(list),undefined,`${name} has the desk of ${seen.get(list)}`)
    seen.set(list,name)
  }
})

test('the counter in a dial covers none of the numbers around it',()=>{
  for(const [max,steps] of [[100,5],[150,5],[200,10],[260,13]] as const){
    const numbers:[at:number,left:number,right:number,top:number,foot:number][]=[]
    let covered=0
    gauge({...screens(new Group(),[]),
      text:(value,x,y,px)=>{
        const half=String(value).length*px*.28
        numbers.push([Number(value),x-half,x+half,y-px*.72,y])
      },
      // The hand is drawn first, around the middle of the dial.
      rect:(x,y,w,h)=>{
        if(y<0)return
        for(const [at,left,right,top,foot] of numbers.slice(0,steps+1)){
          covered++
          assert.ok(right<=x||left>=x+w||foot<=y||top>=y+h,`${at} of ${max}`)
        }
      }
    },[0,0,100],160,max,'km/h',{digits:'red',steps})
    assert.equal(covered,steps+1)
  }
})

/** A driver at a desk, in a picture `aspect` times as wide as it is tall. */
function sit(cab:InstanceType<typeof Cab>,name:string,aspect=16/9){
  const [,sight]=Object.entries(sights).find(([stock])=>stock.toLowerCase()===name.toLowerCase())??assert.fail()
  const seen=driverView(aspect,65,sight)
  const camera=new PerspectiveCamera(seen.fov,aspect,.05,20)
  cab.updateWorldMatrix(true,false)
  camera.position.set(...cab.seat).add(new Vector3(0,seen.lift,seen.back)).applyMatrix4(cab.matrixWorld)
  camera.quaternion.setFromRotationMatrix(cab.matrixWorld).multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-.05-seen.tilt))
  camera.updateMatrixWorld(true)
  const live=(seconds=0,each?:()=>void,speed=0)=>{
    for(let t=0;t<seconds-1e-6;t+=1/60){
      lookThrough(cab,camera,1/60,{speed})
      each?.()
    }
  }
  lookThrough(cab,camera)
  return {camera,live}
}
const palm=(hand:number)=>new Vector3().setFromMatrixPosition(bones[hand*BONES+PALM])
/** Where the first finger ends. The right hand is the left one in a mirror. */
const finger=(hand:number)=>digits[0][2].tip.clone().multiply(new Vector3(hand?-1:1,1,1)).applyMatrix4(bones[hand*BONES+FINGERS+2])
const both=[0,1] as const

test('both arms of the driver are there while the eye is in the cab, with a hand on the lever and in sleeves that are closed',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const [name,{cab:make}] of Object.entries(desks)){
    const cab=make(),shown=()=>cab.children.find(o=>o.name==='Arms'&&o.visible),lever=cab.parts.find(part=>part.grip)
    assert.equal(shown(),undefined,`${name}: arms with nobody there`)
    const {live}=sit(cab,name),arms=shown()
    assert.ok(arms instanceof Mesh,`${name}: no arms`)
    const {position,trim}=arms.geometry.attributes,index=arms.geometry.index?.array??[]
    // Faces that look inwards count against the volume.
    let volume=0
    for(let i=0;i<index.length;i+=3){
      if(trim.getX(index[i])!==CLOTH)continue
      volume+=a.fromBufferAttribute(position,index[i]).dot(b.fromBufferAttribute(position,index[i+1]).cross(c.fromBufferAttribute(position,index[i+2])))/6
    }
    assert.ok(volume>.01&&volume<.03,`${name}: sleeves of ${volume*1000} litres`)
    assert.ok(lever?.grip,`${name}: nothing to hold`)
    const far=()=>Math.min(...both.map(hand=>palm(hand).distanceTo(a.fromArray(lever.grip??[]).sub(b.fromArray(lever.pivot??[])).applyAxisAngle(c.fromArray(lever.axis??[]),lever.value*(lever.swing??0)).add(b))))
    for(const effort of [0,1,-1]){
      cab.follow(effort,false)
      live(.5)
      assert.ok(far()<.03,`${name}: the hand is ${far()} m from the lever at ${effort}`)
    }
    lookThrough(null)
    assert.equal(shown(),undefined,`${name}: the arms stay behind`)
  }
})

test('a finger goes to the switch that the player uses, pushes it down or turns it, and the hand comes back',()=>{
  for(const [name,{cab:make}] of Object.entries(desks))for(const aspect of [16/9,390/844]){
    const cab=make(),{live}=sit(cab,name,aspect)
    live(.5)
    for(const action of ['doors','bell','reverse','wiper'] as const){
      const those=cab.parts.filter(part=>part.action===action)
      if(!those.length)continue
      const rest=both.map(palm),before=both.map(palm),label=`${name}, ${aspect.toFixed(2)}, ${action}`
      let near=Infinity,touched=0,fast=0,time=0,deep=0
      driver.press(action)
      live(1.4,()=>{
        time+=1/60
        const part=those.find(part=>part.pushed>0)
        if(part&&!touched){
          touched=time
          near=Math.min(...both.map(hand=>finger(hand).distanceTo(part.bounds.getCenter(new Vector3()))))
        }
        for(const part of those)deep=Math.max(deep,part.pushed)
        for(const hand of both){
          fast=Math.max(fast,palm(hand).distanceTo(before[hand])*60)
          before[hand]=palm(hand)
        }
      })
      assert.ok(touched>.2&&touched<.52,`${label}: touched after ${touched} s`)
      assert.ok(near<.045,`${label}: the finger is ${near} m away`)
      assert.ok(deep===1&&fast<6,`${label}: pushed by ${deep}, at ${fast} m/s`)
      for(const part of those)assert.ok(part.pushed===0&&part.due===undefined&&(part.pivot||part.value===0),`${label}: the switch stays down`)
      for(const hand of both)assert.ok(palm(hand).distanceTo(rest[hand])<.002,`${label}: hand ${hand} does not come back`)
    }
    lookThrough(null)
  }
})

test('actions in quick succession are chained without a jump, and a hand that has nothing to do costs nothing',t=>{
  const cab=metroCab('M300'),{live}=sit(cab,'M300')
  live(.5)
  const before=both.map(palm),pushed=new Set<string>()
  let far=0
  const watch=()=>{
    for(const part of cab.parts)if(part.pushed===1)pushed.add(part.action)
    for(const hand of both){
      far=Math.max(far,palm(hand).distanceTo(before[hand]))
      before[hand]=palm(hand)
    }
  }
  driver.press('doors')
  live(.1,watch)
  driver.press('bell')
  driver.press('reverse')
  live(3,watch)
  assert.deepEqual([...pushed].sort(),['bell','doors','reverse'])
  assert.ok(far<.08,`a hand jumps by ${far} m in one picture`)
  const {mock}=t.mock.method(Limb.prototype,'pose')
  live(.2)
  assert.equal(mock.callCount(),0)
  driver.press('bell')
  live(.2)
  assert.ok(mock.callCount()>0)
  lookThrough(null)
})

test('nobody takes the hand off the lever of a moving train, except to stop it',()=>{
  const cab=metroCab('M300'),{live}=sit(cab,'M300'),lever=cab.parts.find(part=>part.grip)
  assert.ok(lever?.grip)
  live(.5,undefined,15)
  const grip=new Vector3(...lever.grip),holds=palm(0).distanceTo(grip)<palm(1).distanceTo(grip)?0:1,at=palm(holds)
  for(const action of ['doors','bell','reverse'] as const){
    driver.press(action)
    live(1.3,()=>assert.ok(palm(holds).distanceTo(at)<.01,`the hand leaves the lever for ${action}`),15)
  }
  const stop=cab.parts.find(part=>part.action==='emergency')
  assert.ok(stop)
  driver.pull(true)
  live(1.5,undefined,15)
  assert.equal(stop.pushed,1,'the brake stays down while the player holds it')
  driver.pull(false)
  live(1,undefined,15)
  assert.equal(stop.pushed,0)
  lookThrough(null)
})

test('hands that wait at a stop move now and then, stay where they are at speed, and leave the switches alone',()=>{
  for(const [name,{cab:make}] of Object.entries(desks)){
    const cab=make(),{live}=sit(cab,name)
    live(1,undefined,10)
    const start=both.map(palm),tips=both.map(finger),last=both.map(finger),moves=[0,0]
    let far=0,fast=0
    const watch=()=>{
      for(const hand of both){
        const tip=finger(hand)
        far=Math.max(far,palm(hand).distanceTo(start[hand]))
        fast=Math.max(fast,tip.distanceTo(last[hand])*60)
        moves[hand]=Math.max(moves[hand],tip.distanceTo(tips[hand]))
        last[hand]=tip
      }
    }
    live(12,watch,10)
    assert.ok(Math.max(...moves)<1e-6,`${name}: the hands play while the car moves`)
    live(45,watch)
    assert.ok(Math.min(...moves)>.004,`${name}: a hand lies still at the stop, ${moves}`)
    assert.ok(far<.05&&fast<1.2,`${name}: the hands go ${far} m away, at ${fast} m/s`)
    assert.ok(cab.parts.every(part=>part.pushed===0),`${name}: a switch goes down`)
    live(1.5,undefined,10)
    for(const hand of both)assert.ok(finger(hand).distanceTo(tips[hand])<.002,`${name}: hand ${hand} is not back when the car goes`)
    lookThrough(null)
  }
})

test('when another trip begins, the driver puts the first page of the running sheet below the second',()=>{
  let sheets=0
  for(const [name,{cab:make}] of Object.entries(desks)){
    const cab=make(),{camera}=sit(cab,name),{pages}=cab.loose,{sections}=createTram(),springs=new Springs(sections,'x54'),{position}=cab.geometry.attributes
    if(!pages.length)continue
    sheets++
    const corner=new Vector3(),down=new Vector3(),[first,second]=pages,rest=position.array.slice()
    const live=(seconds:number,coffee:InstanceType<typeof Coffee>,each?:()=>void)=>{
      for(let t=0;t<seconds-1e-6;t+=1/60){
        cab.loose.push(1/60,0,0,0)
        lookThrough(cab,camera,1/60,{springs,coffee})
        each?.()
      }
    }
    const old=new Coffee(),fresh=new Coffee()
    old.age=600
    live(9,old)
    assert.deepEqual(pages,[first,second],`${name}: a page is turned on the way`)
    let near=Infinity,out=0
    live(9,fresh,()=>{
      if(!cab.loose.leafing)return
      first.edge(false,corner,down)
      near=Math.min(near,...both.map(hand=>finger(hand).distanceTo(corner)))
      first.edge(true,corner,down)
      near=Math.min(near,...both.map(hand=>finger(hand).distanceTo(corner)))
      const {from}=first.loose
      out=Math.max(out,Math.hypot(position.getX(from)-rest[from*3],position.getY(from)-rest[from*3+1],position.getZ(from)-rest[from*3+2]))
    })
    assert.ok(near<.03,`${name}: the page moves by itself, ${near} m from the hand`)
    assert.ok(out>.05,`${name}: the page comes out by ${out} m`)
    assert.deepEqual([pages[0]===second,pages[1]===first,cab.loose.leafing],[true,true,false],`${name}: the second page is not on top`)
    lookThrough(null)
    for(const [i,at] of rest.entries())assert.ok(Math.abs(position.array[i]-at)<1e-6,`${name}: the pages stay as they were left`)
  }
  assert.ok(sheets>=6)
})

test('on a phone held upright the lever stands beside the knees with the hand on it, and it goes back',()=>{
  for(const [name,make] of [['X54',()=>cabOf(createTram().group)],['X34',()=>cabOf(createX34().group)],['sparakoff',pubCab]] as const){
    const cab=make(),lever=cab.parts.find(part=>part.action==='lever')
    assert.ok(lever?.grip)
    const {position,normal}=cab.geometry.attributes,wide=[position.array.slice(),normal.array.slice()],middle=()=>lever.bounds.getCenter(new Vector3())
    const aside=cab.material.aside.x,far=Math.abs(middle().x-aside)
    sit(cab,name,390/844)
    const at=middle()
    assert.ok(Math.abs(at.x-aside)<.38&&at.z>1&&at.z<1.2&&at.y<1.4,`the lever stands at ${at.toArray()}`)
    assert.ok(palm(0).distanceTo(new Vector3(...lever.grip))<.03,'no hand on the lever')
    sit(cab,name)
    assert.ok(Math.abs(Math.abs(middle().x-aside)-far)<1e-6)
    assert.ok(palm(0).distanceTo(new Vector3(...lever.grip))<.03,'the hand stays behind')
    for(const [i,{array}] of [position,normal].entries())for(let k=0;k<array.length;k++)assert.ok(Math.abs(array[k]-wide[i][k])<1e-5)
    lookThrough(null)
  }
})

test('a fresh cup steams while it is cold outside, and for some minutes only',()=>{
  for(const [name,{cab:make}] of Object.entries(desks)){
    const cab=make(),{camera}=sit(cab,name),steams=(age:number,cold:boolean)=>{
      const coffee=new Coffee()
      coffee.age=age
      lookThrough(cab,camera,1/60,{coffee,cold})
      return cab.children.some(o=>o.name==='Steam'&&o.visible)
    }
    assert.deepEqual([steams(5,true),steams(5,false),steams(170,true),steams(600,true)],[true,false,true,false],name)
    lookThrough(null)
  }
})

test('what is loose in a cab swings with the car, stays in its place and costs nothing at rest',()=>{
  const points:[number,number,number][]=Array.from({length:401},(_,s)=>[0,0,-s]),route=new Route('straight',{length:400,first:0,last:400,points,speed:points.map(()=>14),stops:[{s:0,side:1},{s:400,side:1}]})
  for(const [end,ahead] of [[0,1],[1,-1]] as const){
    const tram=createTram(),springs=new Springs(tram.sections,'x54'),path=pathOf(route),bed=new Trackbed('straight'),cabs:InstanceType<typeof Cab>[]=[]
    tram.group.traverse(o=>{if(o instanceof Cab)cabs.push(o)})
    const cab=cabs[end],camera=new PerspectiveCamera(66,1.6,.05,20)
    tram.group.updateMatrixWorld(true)
    camera.position.copy(cab.localToWorld(new Vector3(...cab.seat)))
    camera.updateMatrixWorld(true)
    const {position}=cab.geometry.attributes,rest=position.array.slice(),{things}=cab.loose
    assert.deepEqual([...new Set(things.map(({loose})=>loose.slack))].sort(),['blind','coat','coffee','cord','keys','paper','stain'])
    let s=ahead>0?100:300,speed=8*ahead,most=0,acceleration=0
    const live=(seconds:number,asked:number)=>{
      for(let t=0;t<seconds;t+=1/60){
        // As fast as the brake of a tram takes hold.
        acceleration=speed?acceleration+Math.max(-1.1/60,Math.min(1.1/60,asked-acceleration)):0
        const next=Math.abs(speed)<.02&&acceleration*speed<=0?0:speed+acceleration/60
        s+=(speed+next)/120
        speed=next
        springs.car.advance(path,bed,{s,facing:1,speed,acceleration:speed?acceleration:0},1/60)
        lookThrough(tram.group,camera,1/60,{speed,springs})
        for(const {loose:{from,to,slack}} of things)if(slack==='coffee')for(let i=from;i<to;i++)most=Math.max(most,Math.abs(position.getY(i)-rest[i*3+1]))
      }
    }
    // Where the lowest point of the lanyard hangs, towards the driver, compared with rest.
    const keys=things.find(({loose})=>loose.slack==='keys')?.loose??assert.fail(),low=Array.from({length:keys.to-keys.from},(_,i)=>keys.from+i).reduce((a,b)=>rest[a*3+1]<rest[b*3+1]?a:b)
    live(6,0)
    live(1.5,-1.2*ahead)
    const swung=position.getZ(low)-rest[low*3+2]
    assert.ok(swung<-.02&&swung>-.12,`cab ${end}: the keys swing by ${swung} m when the tram brakes`)
    assert.ok(most>.001&&most<.014,`cab ${end}: the coffee moves by ${most} m`)
    // It stands, and by and by only the paper moves in the draught.
    live(6,-1.2*ahead)
    live(60,0)
    for(const thing of things)if(thing.loose.slack!=='paper')assert.ok(!thing.settle(cab.loose),`cab ${end}: the ${thing.loose.slack} never comes to rest`)
    lookThrough(null)
    for(const [i,at] of rest.entries())assert.ok(Math.abs(position.array[i]-at)<1e-6,'nothing stays where it swung')
    assert.equal(springs.car.loads.size,0)
  }
})
