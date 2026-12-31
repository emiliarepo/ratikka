import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4} from 'three'
import {float,vec3,vec4} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {valueOf} from './tsl-value.mjs'

startGraphics(5)
const {Lamplight,MOST,WINDOW}=await import('../web/render/gpu/lamplight.js'),{fades,past}=await import('../web/render/gpu/panes.js'),{window}=await import('../web/render/optics/lamps.js')
const {createShopShade,nearest}=await import('../web/render/optics/shop-shade.js'),{frontLights}=await import('../web/town/buildings/shopfronts/model.js')

type P=readonly [number,number,number]
/** The front of a café 10 m wide that looks along +Z, with its middle 1.5 m up. */
const cafe=window(0,1.5,0,0,1,10,.4)
/** What it gives to a place, for each watt. */
function given(p:P,n:P=[0,1,0]){
  const [x,y,z,reach,watt,,,,turn,pane]=cafe,[wide,tall,face,parts]=pane!
  return watt*valueOf(Lamplight.fromPane(vec4(x,y,z,Math.round((reach+wide)*16)),float(turn!-WINDOW),vec4(wide,tall,face,parts),vec3(...p),vec3(...n)))[0]
}
/** The same added up over the glass, as the light followed ray by ray has it. */
function traced([px,py,pz]:P,[nx,ny,nz]:P=[0,1,0]){
  const [,y,,,watt,,,,,pane]=cafe,[wide,tall,face]=pane!,n=80
  let sum=0
  for(let i=0;i<n;i++)for(let j=0;j<20;j++){
    const x=((i+.5)/n*2-1)*wide-px,h=y+((j+.5)/20*2-1)*tall-py,z=-pz,d=x*x+h*h+z*z
    sum+=Math.max(0,x*nx+h*ny+z*nz)*pz/(d*d)*4*wide*tall/(n*20)
  }
  return watt*face*.11*sum
}

test('the light of a shop crosses the street and falls off as that of its whole front does',()=>{
  for(const far of [6,9,12])assert.ok(Math.abs(given([0,0,far])/traced([0,0,far])-1)<1/3,`${far} m: ${given([0,0,far])} for ${traced([0,0,far])}`)
  // The front across the street and somebody who looks at the window from the far kerb.
  for(const far of [8,14])assert.ok(Math.abs(given([0,1.5,far],[0,0,-1])/traced([0,1.5,far],[0,0,-1])-1)<1/3,`${far} m, upright`)
  const most=given([0,0,3])
  let last=most
  for(let far=3.25;far<34;far+=.25){
    const now=given([0,0,far])
    assert.ok(now<=last&&last-now<most*.2,`an edge at ${far} m: ${last} to ${now}`)
    last=now
  }
  assert.equal(last,0)
})

test('it comes in low, so the side of a sett that faces the shop is far brighter than its top',()=>{
  const near=.35,lean=(back:number):P=>[0,Math.sqrt(1-back*back),-back]
  assert.ok(given([0,0,8],lean(near))>2*given([0,0,8]))
  assert.ok(given([0,0,8],lean(-near))<.2*given([0,0,8]))
})

test('the windows of a tram end where they did',()=>{
  const at=(gap:number,room:number)=>valueOf(fades(float(gap),float(room)))
  for(const gap of [0,9,40,64,90]){
    const left=Math.max(0,1-gap/64)**2
    for(const v of at(gap,8))assert.ok(Math.abs(v-left)<1e-9)
  }
  assert.ok(at(64,26)[0]>.95&&at(64,26)[1]===0)
})

test('a tram before a shop keeps its light from the road behind it, and somebody at the glass throws a soft shadow',()=>{
  const group={position:{x:0,y:0,z:5},quaternion:{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2}}
  const shade=createShopShade({active:new Map()})
  shade.gather({cars:[{train:{sections:[{group,length:14}],halfWidth:1.2}}],people:[{x:1,y:0,z:1.5,pose:'stand'},{x:1,y:0,z:-1,pose:'stand'}]} as unknown as Parameters<typeof shade.gather>[0])
  const pane=shade.before(...cafe)!
  assert.equal(pane[5]!.length,1)
  assert.deepEqual(pane[4]!.map(([x,,z])=>[x,z]),[[1,1.5]],'and nobody inside the shop')
  const [bx,by,bz,high,...own]=pane[5]![0],left=(p:P)=>valueOf(past(vec3(p[0]-bx,p[1]-by,p[2]-bz),vec3(-p[0],1.5-p[1],-p[2]),vec3(5,0,0),float(5),float(high),vec4(...own)))[0]
  assert.ok(left([0,0,7])<.15,`${left([0,0,7])} right behind the tram`)
  assert.equal(left([0,0,2.5]),1,'none before it')
  assert.ok(left([20,0,7])>.8,'and none past its end')
})

test('a parked car stands in the light too, and shadows come and go without a jump',()=>{
  const at=new Matrix4().makeTranslation(2,0,4),shade=createShopShade({changed:1,active:new Map([['a',{props:{userData:{parked:[{at,half:[.9,2.2]}]}}}]])})
  shade.gather({})
  assert.equal(shade.before(...cafe)![5]!.length,1)
  const much=(fars:readonly number[])=>new Map(nearest(fars.map((far,one)=>({far,one})),2))
  assert.equal(much([1,2]).get(1),1)
  assert.ok(much([1,2,2.01]).get(1)===undefined||much([1,2,2.01]).get(1)!<.05,'one that is about to lose its place has faded')
})

test('a long front is one lamp, and a square of a busy street keeps its street lamp',()=>{
  const row={wall:[0,0,40,0],doors:[],shops:[{x:6,y:0,width:10,kind:'cafe',name:'Kahvila',id:'s1'}]} as unknown as Parameters<typeof frontLights>[0]
  assert.equal(frontLights(row,row.shops[0]).length,1)
  const lamps=new Lamplight()
  lamps.begin({x:0,y:1.5,z:0})
  lamps.add(4,8,10,30,60,1,1,1,0,undefined,undefined,-1.5)
  for(let i=0;i<40;i++){
    const side=i%2,[x,y,z,reach,watt,r,g,b,ahead,pane]=window(-40+i*2,1.5,side?20:0,0,side?-1:1,4,.4)
    lamps.add(x,y,z,reach,watt*1.65,r,g,b,0,ahead,pane)
  }
  assert.ok(lamps.end())
  const {data,corner}=lamps.list,cell=(Math.floor(10/8)-corner.y)*48+Math.floor(4/8)-corner.x,ids=Array.from({length:MOST},(_,i)=>{
    const both=data[cell*MOST/2+(i>>1)]
    return i%2?Math.floor(both/1024):both%1024
  })
  assert.ok(ids.includes(0))
})
