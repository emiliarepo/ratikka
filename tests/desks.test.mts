import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Vector3,type Object3D} from 'three'

const noop=()=>{},pen:object=new Proxy({},{get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop:noop}):key==='measureText'?()=>({width:10}):noop,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
const {Cab}=await import('../web/vehicles/desk/parts.js'),{lookThrough}=await import('../web/vehicles/desk/driver.js'),{CLOTH}=await import('../web/vehicles/desk/kit.js')
const {runningTrain}=await import('../web/vehicles/commuter/service.js'),{metroCab}=await import('../web/vehicles/m300/console.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{createX34}=await import('../web/vehicles/x34/index.js')
const {createValmet}=await import('../web/vehicles/valmet/index.js'),{pubCab}=await import('../web/vehicles/sparakoff/console.js')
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

test('a driver’s arm lies on every lever while the eye is in the cab, in a sleeve that is closed',()=>{
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const [name,{cab:make}] of Object.entries(desks)){
    // Its wheel has no hand on it.
    if(name==='Sm2')continue
    const cab=make(),shown=()=>cab.children.find(o=>o.name==='Arm'&&o.visible)
    assert.equal(shown(),undefined,`${name}: an arm with nobody there`)
    lookThrough(cab)
    const arm=shown()
    assert.ok(arm instanceof Mesh,`${name}: no arm`)
    const {position,trim}=arm.geometry.attributes,index=arm.geometry.index?.array??[]
    // Faces that look inwards count against the volume.
    let volume=0
    for(let i=0;i<index.length;i+=3){
      if(trim.getX(index[i])!==CLOTH)continue
      volume+=a.fromBufferAttribute(position,index[i]).dot(b.fromBufferAttribute(position,index[i+1]).cross(c.fromBufferAttribute(position,index[i+2])))/6
    }
    assert.ok(volume>.003&&volume<.01,`${name}: a sleeve of ${volume*1000} litres`)
    lookThrough(null)
    assert.equal(shown(),undefined,`${name}: the arm stays behind`)
  }
})

test('on a phone held upright the lever stands beside the knees with the hand on it, and it goes back',()=>{
  for(const make of [()=>createTram().group,()=>createX34().group,pubCab]){
    const cab=make(),desk=cab instanceof Cab?cab:cabOf(cab),lever=desk.parts.find(part=>part.action==='lever')
    assert.ok(lever)
    const {position,normal}=desk.geometry.attributes,wide=[position.array.slice(),normal.array.slice()],middle=()=>lever.bounds.getCenter(new Vector3())
    const aside=desk.material.aside.x,far=Math.abs(middle().x-aside)
    lookThrough(desk,390/844)
    const at=middle(),arm=desk.children.find(o=>o.name==='Arm')
    assert.ok(Math.abs(at.x-aside)<.38&&at.z>1&&at.z<1.2&&at.y<1.4,`the lever stands at ${at.toArray()}`)
    // The wheel of the pub tram has no hand on it.
    assert.equal(!!arm,!!lever.grip)
    if(arm instanceof Mesh){
      const hand=()=>{
        arm.geometry.computeBoundingBox()
        return arm.geometry.boundingBox??assert.fail()
      }
      const {z}=hand().min
      assert.ok(hand().containsPoint(new Vector3(...lever.grip??[])),'no hand on the lever')
      desk.follow(1,false)
      assert.ok(hand().min.z<z-.02,'pushed for power the hand goes ahead')
    }
    desk.follow(0,false)
    lookThrough(desk,16/9)
    assert.ok(Math.abs(Math.abs(middle().x-aside)-far)<1e-6)
    for(const [i,{array}] of [position,normal].entries())for(let k=0;k<array.length;k++)assert.ok(Math.abs(array[k]-wide[i][k])<1e-5)
    lookThrough(null)
  }
})
