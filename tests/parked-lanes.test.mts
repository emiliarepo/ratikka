import {centreBays,keepsRoom} from '../web/life/traffic/flow/bays.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readdirSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createSite} from '../web/life/traffic/flow/site.js'
import {build} from '../web/life/traffic/flow/net.js'
import {course,laneLine,type Site} from '../web/life/traffic/flow/lanes.js'
import {hydrate,type Ground} from '../web/town/ground/spatial.js'

test('traffic does not count the road under parked cars as free',()=>{
  const dim=194,tile={x:0,z:0,factor:1,dim,ground:new Uint8Array(dim*dim).fill(7),
    props:[['parked_car',50,5,100,0,1,'bay:1.0:0'],['parked_car',150,5,60,0,1,'bay:3.0:2'],['parked_car',137.6,5,60,0,1,'bay:3.0:0'],['parked_car',150,5,64,0,1,'bay:4.0:0'],['parked_car',90,5,100,Math.PI/2,1,'bay:2.0:0'],['bin',70,5,100,0,1,'b'],['parked_car',120,5,100,0,1,'offroute-car:w1:12']]}
  const ground={tiles:new Map([['0_0',tile]])} as unknown as Ground
  const site=createSite(ground,{relief:()=>0})
  const free=(x:number,z:number)=>site.paving(x,z)===7
  assert.ok(!free(50,100)&&!free(52.5,100.5),'under a car and in front of it')
  assert.ok(site.parked?.(52.4,100.94)&&!free(50,101.11),'the longest bumper and the widest mirrors')
  assert.ok(free(50,101.5)&&free(54,100),'beside it and beyond')
  assert.ok(!free(90,102.5)&&free(92.5,100),'a car across the kerb')
  assert.ok(!free(143.8,60)&&free(143.8,64),'an empty bay between two cars of one row, and the road beside it')
  assert.ok(free(70,100),'a bin takes no road')
  assert.ok(free(120,100),'a guessed car, which can stand in the lane itself')
  assert.equal(site.paving(500,100),undefined)
  const fresh=createSite({tiles:new Map([['0_0',{...tile,kerbParking:true}]])} as unknown as Ground,{relief:()=>0})
  assert.ok(fresh.parked?.(120,100)&&fresh.paving(120,100)!==7,'a car placed on the surveyed kerb')
})

test('a lone parked car on a wide road does not end up in a lane, and other roads keep theirs',()=>{
  // Paved from 3 m on one side of the line to 9 m on the other, where one car stands by itself.
  const make=(car:boolean):Site=>{
    const at=(x:number,z:number)=>car&&Math.abs(x-100)<2.15&&Math.abs(z-103.6)<.875
    return {surface:(x,z)=>({y:0,kind:'asphalt'}),deck:()=>undefined,relief:()=>0,parked:at,
      paving:(x,z)=>at(x,z)?10:z>97&&z<109?7:10}
  }
  const net=build([{p:[0,100,200,100],rank:1,speed:8,daily:500,oneway:false,forward:1,back:1,bridge:false,ring:false}],[0,0,200,200])
  const off=(site:Site,back:boolean)=>{
    const line=laneLine(net,0,course(net,0,site),back,0,0,0)
    let near=Infinity
    for(let i=0;i<line.x.length-1;i++)for(let t=0;t<1;t+=.05){
      const x=line.x[i]+(line.x[i+1]-line.x[i])*t,z=line.z[i]+(line.z[i+1]-line.z[i])*t
      near=Math.min(near,Math.hypot(Math.max(0,Math.abs(x-100)-2.15),Math.max(0,Math.abs(z-103.6)-.875)))
    }
    return near
  }
  assert.ok(Math.min(off(make(false),false),off(make(false),true))<.5,'the case needs a lane that runs there')
  for(const back of [false,true])assert.ok(off(make(true),back)>.9,'half a car clear')
  const [a,b]=[make(false),{...make(false),parked:undefined}].map(site=>course(net,0,site))
  assert.deepEqual([...a.shift],[...b.shift])
})

type Prop=readonly [kind:string,x:number,y:number,z:number,yaw:number,scale:number,id:string,...unknown[]]
interface Lot {kerbParking?:boolean;x:number;z:number;factor:number;dim:number;ground:Uint8Array;props:readonly Prop[]}

/** Asks about a tile in thousands of places, and compares with a look at every parked car of it. */
function sameAsEveryCar(tile:Lot){
  const rows=new Map<string,[seat:number,x:number,z:number,yaw:number][]>()
  for(const [kind,x,,z,yaw,,id] of tile.props)if(kind==='parked_car'&&(id.startsWith('bay:')||tile.kerbParking===true&&id.startsWith('offroute-car:'))){
    const [,name,seat]=/^(.*):(\d+)$/.exec(id)??[]
    rows.set(name,[...rows.get(name)??[],[+seat,x,z,yaw]])
  }
  const cars=[...rows.values()].flatMap(row=>row.sort((a,b)=>a[0]-b[0]).flatMap(([,x,z,yaw],i)=>{
    const spots=[[x,z,yaw]],next=row.at(i+1),gap=next?Math.hypot(next[1]-x,next[2]-z):0
    if(next&&gap<20)for(let d=1.5;d<gap;d+=1.5)spots.push([x+(next[1]-x)*d/gap,z+(next[2]-z)*d/gap,yaw])
    return spots
  }))
  const near=(x:number,z:number,along:number,side:number)=>cars.some(([u,v,yaw])=>{
    const c=Math.cos(yaw),s=Math.sin(yaw)
    return Math.abs((x-u)*c+(z-v)*s)<along&&Math.abs((z-v)*c-(x-u)*s)<side
  })
  const site=createSite({tiles:new Map([[tile.x/192+'_'+tile.z/192,tile]])} as unknown as Ground,{relief:()=>0})
  let taken=0
  const ask=(x:number,z:number)=>{
    if(x<tile.x||z<tile.z||x>=tile.x+192||z>=tile.z+192)return
    const under=near(x,z,2.43,.95),beside=near(x,z,3.2,1.125)
    if(site.parked?.(x,z)!==under)assert.fail(`a car stands at ${x}, ${z}: ${String(under)}`)
    const material=tile.ground[(1+Math.floor((z-tile.z)*tile.factor))*tile.dim+Math.floor((x-tile.x)*tile.factor)+1]
    if(site.paving(x,z)!==(beside?10:material))assert.fail(`no room at ${x}, ${z}: ${String(beside)}`)
    if(beside)taken++
  }
  for(let u=.37;u<192;u+=2.9)for(let v=.53;v<192;v+=2.9)ask(tile.x+u,tile.z+v)
  // Close to every car: a grid across it, and a hair inside and outside each of its corners.
  for(const [x,z,yaw] of cars){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    for(let a=-4;a<=4;a+=.8)for(let b=-1.5;b<=1.5;b+=.3)ask(x+a*c-b*s,z+a*s+b*c)
    for(const [along,side] of [[2.43,.95],[3.2,1.125]])for(const e of [-1e-6,1e-6])for(const i of [-1,1])for(const j of [-1,1]){
      const a=i*(along+e),b=j*(side+e)
      ask(x+a*c-b*s,z+a*s+b*c)
    }
  }
  return {cars:cars.length,taken}
}

test('looking only at the parked cars close by gives the same answers as looking at all of them',()=>{
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647,dim=194
  for(const [x,z] of [[0,0],[-384,192]])for(let round=0;round<2;round++){
    const props=Array.from({length:120},(_,i):Prop=>['parked_car',x+random()*192,5,z+random()*192,random()*7-3.5,1,`bay:${i>>2}.0:${i%4*(1+round%2)}`])
    // Cars right on the lines between two squares, along them and across.
    for(let i=0;i<40;i++)props.push(['parked_car',x+4*(i+3),5,z+4*(i+2),i%4*Math.PI/4,1,`bay:line${i}:0`])
    assert.ok(sameAsEveryCar({x,z,factor:1,dim,ground:new Uint8Array(dim*dim).fill(7),props}).taken>1000)
  }
})

const city=process.env.RATIKKA_CITY??'web/city',tiles=city+'/tiles'
test('the same holds for tiles of the built city',{skip:!existsSync(tiles)&&'needs a city'},()=>{
  const names=readdirSync(tiles).filter(name=>name.endsWith('.rc')).sort(),every=Math.max(1,Math.floor(names.length/600))
  let seen=0,cars=0
  for(let i=0;i<names.length;i+=every){
    const text=gunzipSync(readFileSync(tiles+'/'+names[i])).toString()
    if(!text.includes('"bay:'))continue
    seen++
    cars+=sameAsEveryCar(hydrate(JSON.parse(text)) as unknown as Lot).cars
  }
  assert.ok(seen>5&&cars>200,`only ${seen} tiles with ${cars} parked cars`)
})

test('cars cross an underpass on its slab, and a road below a bridge stays below',()=>{
  const road=(p:number[])=>build([{p,rank:3,speed:13,daily:5000,oneway:true,forward:2,back:0,bridge:false,ring:false}],[0,0,200,200])
  // A trench 3.6 m deep with sloping banks and a paved floor, below a slab that reaches 3 m past it.
  const trench=(half:number)=>(x:number)=>10-3.6*Math.max(0,Math.min(1,(half-Math.abs(x-100))/6))
  const site=(slab:number,half:number,ground:(x:number)=>number,floor=10):Site=>{
    const over=(x:number)=>Math.abs(x-100)<half+3
    return {relief:ground,paving:x=>Math.abs(x-100)<half?floor:7,deck:x=>over(x)?slab:undefined,
      surface:(x,z,y)=>({y:over(x)&&Math.abs(slab-y)<Math.abs(ground(x)-y)?slab:ground(x),kind:'asphalt'})}
  }
  const level=(p:number[],half:number)=>{
    const c=course(road(p),0,site(10.1,half,trench(half)))
    assert.ok(c.y.length>9&&c.open&&c.y.every(y=>Math.abs(y-10)<.2),`${c.open} ${[...c.y].map(y=>y.toFixed(1)).join(' ')}`)
  }
  level([0,100,200,100],12)
  // Most of this road lies on the slab, and it starts in the middle of it.
  level([100,100,200,100],60)
  const under=course(road([0,100,200,100]),0,site(14.8,12,()=>10,7))
  assert.ok(under.open&&under.y.length>9&&under.y.every(y=>y===10))
})

test('a bridge section starting above the yard takes its height from the deck',()=>{
  const site:Site={paving:()=>7,relief:()=>15,surface:()=>({y:15}),roadDeck:()=>28,deck:()=>28}
  const net=build([{p:[0,0,70,0],rank:4,speed:8,daily:500,oneway:true,forward:1,back:0,bridge:true,ring:false}],[0,0,100,100])
  const line=laneLine(net,0,course(net,0,site),false,0,0,0)
  assert.ok(line.y.every(y=>y===28))
})

test('a narrow divider keeps the next carriageway out of both lanes',()=>{
  const net=build([{p:[0,100,200,100],rank:1,speed:8,daily:500,oneway:false,forward:1,back:1,bridge:false,ring:false}],[0,0,200,200])
  const road=(other:boolean,side:number):Site=>({
    surface:()=>({y:0,kind:'asphalt'}),deck:()=>undefined,relief:()=>0,
    paving:(_,z)=>Math.abs(z-100)<=4||other&&(z-100)*side>=5.25&&(z-100)*side<=13?7:4,
  })
  for(const side of [-1,1]){
    const alone=course(net,0,road(false,side)),divided=course(net,0,road(true,side))
    for(const back of [false,true]){
      assert.deepEqual(laneLine(net,0,divided,back,0,0,0).z,laneLine(net,0,alone,back,0,0,0).z)
    }
  }
})

test('a short refuge does not split a two-way road into two carriageways',()=>{
  const net=build([{p:[0,100,200,100],rank:1,speed:8,daily:500,oneway:false,forward:1,back:1,bridge:false,ring:false}],[0,0,200,200])
  const road=(refuge:boolean):Site=>({
    surface:()=>({y:0,kind:'asphalt'}),deck:()=>undefined,relief:()=>0,
    paving:(x,z)=>z<96||z>113?6:refuge&&Math.abs(x-100)<3&&z>104&&z<105.25?4:7,
  })
  const clear=course(net,0,road(false)),island=course(net,0,road(true))
  assert.deepEqual(island.width,clear.width)
  assert.deepEqual(island.shift,clear.shift)
})

test('the mapped centre holds at the end of a stone divider',()=>{
  const way={rank:1,speed:8,daily:500,oneway:false,forward:1,back:1,bridge:false,ring:false}
  const net=build([{...way,p:[0,100,100,100]},{...way,rank:2,p:[100,100,200,100]}],[0,0,200,200])
  const site:Site={
    surface:()=>({y:0,kind:'asphalt'}),deck:()=>undefined,relief:()=>0,
    paving:(x,z)=>x<100?z>=94&&z<=104?7:6:z>=96&&z<=113?z>104&&z<105.25?4:7:6,
  }
  assert.equal(course(net,0,site).shift.at(-1),0)
  assert.equal(course(net,1,site).shift[0],0)
})

test('both lanes centre between parking and the kerb, or stay together if either would lose clearance',()=>{
  const net=build([{p:[0,100,100,100],rank:1,speed:8,daily:500,oneway:false,forward:1,back:1,bridge:false,ring:false}],[0,0,200,200])
  function fit(pinch:boolean,parked=true){
    const site:Site={surface:()=>({y:0,kind:'asphalt'}),deck:()=>undefined,relief:()=>0,
      parked:(_,z)=>parked&&z>102.6&&z<104.5,
      paving:(x,z)=>z>(pinch&&Math.abs(x-42.5)<.3?97:96.5)&&z<102.625?7:10}
    const n=21,values=(v:number)=>new Float64Array(n).fill(v)
    const row={x:values(0).map((_,i)=>5*i),z:values(100),nx:values(0),nz:values(1),y:values(0),
      width:values(7),shift:values(0),rough:false,open:true,step:5}
    centreBays(net,0,row,[values(Infinity),values(2.75)],site,0,0,()=>1.28)
    return [false,true].map(back=>laneLine(net,0,row,back,0,0,0).z)
  }
  const ordinary=fit(false,false),clear=fit(false)
  assert.ok(clear[0][10]<101.34&&clear[1][10]>=97.78)
  assert.ok(clear[0][10]-clear[1][10]>=3)
  assert.deepEqual(fit(true),ordinary,'a short pinch between samples on the opposite side vetoes the whole move')
  assert.deepEqual(ordinary[0],Array(21).fill(101.75))
})

test('an existing narrow spot can improve, but cannot get worse',()=>{
  const site:Site={surface:()=>({y:0}),deck:()=>undefined,relief:()=>0,paving:(_,z)=>z>=0&&z<=6?7:10}
  const path=(z:number)=>({x:[0,5],z:[z,z],y:[0,0],v:[],length:5})
  assert.equal(keepsRoom(site,path(.5),path(1),1.28),true)
  assert.equal(keepsRoom(site,path(1),path(.5),1.28),false)
  assert.equal(keepsRoom(site,path(1.7),path(1.1),1.02),true)
  assert.equal(keepsRoom(site,path(1.7),path(1.1),1.28),false)
})
