import test from 'node:test'
import assert from 'node:assert/strict'
import {Plane,Triangle,Vector3,type Mesh} from 'three'
import {Timetable} from '../web/travel/service.js'
import {createTrack} from '../web/town/track/index.js'
import {Route} from '../web/core/route.js'
import {Ground,platformHeight,stopPostAlong,stopPostInset,type Platform} from '../web/town/ground/spatial.js'
import {valmetSections,boardingPoints} from '../web/vehicles/valmet/spec.js'
import {createWalkers,type Tram} from '../web/life/walkers/index.js'
import {createStop} from '../web/town/stops/index.js'
import {clearOfStop} from '../web/town/stops/footprint.js'
import {createExchange,x54,valmet} from '../web/life/walkers/exchange.js'

const d:Platform & {code:string;s:number;side:1}={track:'3-0',code:'H0813',s:30,width:1.46,side:1,start:17.22,end:42.62,
  points:Array.from({length:17},(_,i)=>[17.22+i*25.4/16,5,0,1,0])}
const paths={bridges:[],platforms:[d]}
const ground=new Ground({cells:[]},paths)
const route=new Route(d.track,{length:60,first:0,last:60,stops:[d],points:Array.from({length:61},(_,x)=>[x,5,0]),speed:Array(61).fill(25)})

test('only the warning ribs rise above the platform, including on the ramps',()=>{
  for(const side of [1,-1] as const){
    const track=createTrack({'12-0':route},{platforms:[{...d,track:'12-0',side,name:'Test'}]},{nextAt:()=>[]})
    track.prepare({x:d.s,z:300},Infinity)
    const island=track.stops.getObjectByName('island Test') as Mesh
    const p=island.geometry.getAttribute('position'),uv=island.geometry.getAttribute('uv')
    assert.equal(p.count,uv.count)
    let raised=0
    for(let i=0;i<p.count;i++){
      const along=p.getX(i)-d.start,across=side*p.getZ(i)-1.35
      const lift=p.getY(i)-5-platformHeight(along,d.end-d.start)
      if(lift<.00001)continue
      assert.ok(across>=.23&&across<=.52,`extra face at ${along}, ${across}`)
      assert.ok(Math.abs(lift-.006)<.00001)
      raised++
    }
    assert.ok(raised>0)
  }
})

test('short kerb has five flat Valmet landings and a continuous walking strip',()=>{
  for(const p of boardingPoints(valmetSections(route,d.s))){
    const q=ground.surface(p.x,p.z+.35)
    assert.equal(q.object,d)
    assert.equal(q.blocked,false)
    assert.equal(q.y,5.27)
  }
  const p=ground.surface(d.start+.01,2)
  assert.ok(p.y<5)
  assert.ok(ground.move(p,25.38,0))
  assert.ok(p.y<5)
  assert.ok(ground.move(p,-25.38,0))
  assert.equal(ground.surface(d.s+stopPostAlong,1.35+d.width-stopPostInset).blocked,true)
  assert.equal(ground.surface(d.s,1.35+d.width+.01).object,undefined)
  assert.equal(platformHeight(2.3,40),.27)
  for(const width of [1.39,NaN,Infinity])assert.throws(()=>createStop({width}),RangeError)
})

test('shelter feet flare at the pavement and solids stay clear of glass',t=>{
  const pen:unknown=new Proxy(()=>pen,{get:(_,key)=>key==='width'?1:key===Symbol.toPrimitive?()=>1:pen,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({width:1,height:1,getContext:()=>pen})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  for(const width of [3,3.8])for(const code of ['H0813','H0872']){
    const {group,dispose}=createStop({width,code}),mesh=(name:string)=>group.children.find(o=>o.name===name) as Mesh|undefined
    const faces=(name:string)=>{
      const g=mesh(name)?.geometry;assert.ok(g?.index,name)
      const at=(i:number)=>new Vector3().fromBufferAttribute(g.getAttribute('position'),g.index!.getX(i))
      return Array.from({length:g.index.count/3},(_,i)=>new Triangle(at(i*3),at(i*3+1),at(i*3+2)))
    }
    const shadows=faces('shade')
    assert.ok(shadows.length>2)
    assert.ok(shadows.every(t=>t.getNormal(new Vector3()).y>.999))
    const underSeat=new Vector3(width-.15-.38,shadows[0].a.y,code==='H0872'?4.8:1.08)
    assert.ok(shadows.some(t=>t.containsPoint(underSeat)))
    const solid=faces('body').map(t=>({middle:t.getMidpoint(new Vector3()),normal:t.getNormal(new Vector3())}))
    const foot=solid.filter(({middle:p})=>Math.abs(p.x-(width-.15))<.125&&
      Math.abs(p.z-(code==='H0872'?3.3:0))<.125&&p.y>0&&p.y<.2)
    assert.ok(foot.some(({normal:n})=>n.y>.1&&n.y<.9),'a sloping collar meets the post')
    let shared=0
    for(const pane of faces('glass')){
      const plane=pane.getPlane(new Plane())
      for(const {middle,normal} of solid)if(Math.abs(plane.distanceToPoint(middle))<.002&&Math.abs(normal.dot(plane.normal))>.999&&pane.containsPoint(middle))shared++
    }
    assert.equal(shared,0,code+' '+width)
    if(code==='H0813'){
      // Adjacent panes of a curved return must reflect the same direction at their seam.
      const g=mesh('glass')!.geometry,position=g.getAttribute('position'),normal=g.getAttribute('normal')
      const byPoint=new Map<string,Vector3>()
      let joins=0
      for(let i=0;i<position.count;i++){
        const point=new Vector3().fromBufferAttribute(position,i)
        if(Math.abs(point.z)<=3.84||Math.abs(point.z)>=4.15)continue
        const key=point.toArray().join(','),n=new Vector3().fromBufferAttribute(normal,i),last=byPoint.get(key)
        if(last){
          assert.ok(last.dot(n)>.99999)
          joins++
        }
        byPoint.set(key,n)
      }
      assert.ok(joins>=36)
    }
    dispose()
  }
})

test('every part of a stop has a place, whatever the width of its platform',t=>{
  const pen:unknown=new Proxy(()=>pen,{get:(_,key)=>key==='width'?1:key===Symbol.toPrimitive?()=>1:pen,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({width:1,height:1,getContext:()=>pen})}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  // The poster case fills the end of a shelter from 3.23 to 3.44 m.
  for(let cm=300;cm<=360;cm++)for(const side of [1,-1] as const)for(const code of ['H0629','H0872']){
    const width=cm/100,{group,dispose}=createStop({width,side,code})
    group.traverse(o=>{
      const place=(o as Mesh).geometry?.getAttribute('position').array
      if(place)assert.ok(Array.from(place).every(Number.isFinite),`${o.name} of ${code} at ${width} m`)
    })
    dispose()
  }
})

test('short kerb queues follow Valmet openings',()=>{
  const walkers=createWalkers({version:1,loops:[]},ground,{[d.track]:route},paths)
  const people=walkers.update({clock:8*3600,focus:route.pose(10)})
  for(const p of boardingPoints(valmetSections(route,d.s))){
    assert.ok(people.some(a=>Math.abs(p.x-a.x)<2.9&&a.y===5.27))
  }
  walkers.dispose()
})

test('people at narrow stops spread out, leave the doors free and still get on',()=>{
  // Length, width and middle of H0861, H0606, H0863, H0611 and H0862 on lines 11 and 13.
  for(const [length,width,mid] of [[42.31,2.07,-1.16],[61.22,2.2,-10.61],[65.34,2.31,-12.67],[67.76,2.36,-13.88],[68.02,2.45,-14.01]]){
    const s=70,start=s+mid-length/2
    const p:Platform&{code:string;s:number;side:1}={...d,track:'13-0',s,width,start,end:start+length,
      points:Array.from({length:17},(_,i)=>[start+i*length/16,5,0,1,0])}
    const paths={bridges:[],platforms:[p]},ground=new Ground({cells:[]},paths)
    const line=new Route(p.track,{length:140,first:0,last:140,line:'13',stops:[p],
      points:Array.from({length:141},(_,x)=>[x,5,0]),speed:Array(141).fill(25)})
    for(const layout of [x54,valmet]){
      const exchange=createExchange({[p.track]:line},[p],ground,n=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1)
      exchange.begin(line.pose(s),1,layout)
      const people:{x:number;z:number}[]=[]
      exchange.platform((_,q)=>people.push(q),0)
      assert.equal(people.length,5)
      const depths=people.map(q=>q.z)
      assert.ok(Math.max(...depths)-Math.min(...depths)>.65,width+' m platform forms a row')
      const parts=layout===x54?line.sections(s,x54.lengths):valmetSections(line,s)
      for(const [i,q] of people.entries()){
        assert.ok(clearOfStop(width,p.code,q.z-1.35,q.x-s))
        for(const o of people.slice(i+1))assert.ok(Math.hypot(o.x-q.x,o.z-q.z)>1.1)
        for(const door of layout.doors.filter(o=>o.side===1)){
          const at=parts[door.section],x=at.x+Math.sin(at.yaw)*(door.z-layout.centres[door.section])
          assert.ok(Math.abs(q.x-x)>door.width/2+.3,'someone blocks a door')
        }
      }
    }
    for(const fps of [15,60]){
      const walkers=createWalkers({version:1,loops:[]},ground,{[p.track]:line},paths),riders=new Set()
      const trams:Tram[]=[{key:p.track,stock:'valmet',s,doors:1,doorSide:1,speed:0,player:true}]
      for(let i=0;i<8*fps;i++)
        for(const q of walkers.update({clock:28800+i/fps,focus:line.pose(s-9),trams}))if(q.aboard&&q.id<600000)riders.add(q.id)
      assert.equal(riders.size,5,'everyone gets on at '+fps+' Hz')
      walkers.dispose()
    }
  }
})

test('waiting passengers cross a 12 cm sill gap at low and high frame rates',()=>{
  const shifted:Platform={...d,points:d.points.map(([x,y,,tx,tz])=>[x,y,.12,tx,tz])}
  const paths={bridges:[],platforms:[shifted]}
  const ground=new Ground({cells:[]},paths)
  const trams:Tram[]=[{key:d.track,stock:'valmet',s:d.s,doors:1,doorSide:1,speed:0}]
  for(const fps of [20,80]){
    const walkers=createWalkers({version:1,loops:[]},ground,{[d.track]:route},paths)
    const riders=new Set()
    for(let i=0;i<5*fps;i++){
      const people=walkers.update({clock:28800+i/fps,focus:route.pose(10),trams})
      for(const p of people)if(p.aboard)riders.add(p.id)
    }
    for(let j=0;j<5;j++)assert.ok(riders.has(510000+j))
    walkers.dispose()
  }
})

test('Korkeasaari ramps meet the paving across both ends and stay flat at the outer doors',()=>{
  // Paving heights relative to rail at 3 and 5.5 m from the track centre.
  for(const [code,length,start,end,doors] of [
    ['H0872',76.16,[-.039,-.049],[-.034,.057],[32.888,62.202]],
    ['H0873',73.01,[-.038,-.038],[-.033,-.033],[33.472,62.782]],
  ] as const){
    const platform:Platform={track:'12',code,start:0,end:length,width:5,side:1,
      points:Array.from({length:49},(_,i)=>[length*i/48,5,0,1,0])}
    const ground=new Ground({cells:[]},{bridges:[],platforms:[platform]})
    for(const [x,dir,paving] of [[0,1,start],[length,-1,end]] as const){
      for(const [i,z] of [3,5.5].entries()){
        let y=ground.surface(x,z).y
        assert.ok(Math.abs(y-5-paving[i])<.002,`${code} at ${x},${z} meets paving`)
        for(let j=1;j<=100;j++){
          const next=ground.surface(x+dir*j/10,z).y
          assert.ok(Math.abs(next-y)<.004,`${code} ramp exceeds 4% relative to rail`)
          y=next
        }
      }
    }
    for(const x of doors)for(const edge of [-.7,.7])assert.equal(ground.surface(x+edge,2.1).y,5.27)
  }
})

test('signs group passenger departures by bilingual destination, excluding arrivals and empty extensions',()=>{
  function service(key:string,destination:string,destinationSV:string,codes:string[],serviceCount=codes.length){
    return new Route(key,{line:key.split('-')[0],destination,destinationSV,serviceCount,
      length:60,first:0,last:60,points:route.points,speed:Array<number>(61).fill(25),
      stops:codes.map((code,i)=>({code,s:i*20,side:1}))})
  }
  const routes={
    '9-0':service('9-0','Ilmala','Ilmala',['H0238','H0623','H0622'],2),
    '9-1':service('9-1','Länsisatama','Västra hamnen',['H0622','H0238']),
    '5T-0':service('5T-0','Katajanokan term.','Skatuddens term.',['H0238','end']),
    '5-0':service('5-0','Katajanokan term.','Skatuddens term.',['H0238','end']),
    '12-0':service('12-0','Laajasalo','Degerö',['H0342','end'])
  }
  const schedule=new Timetable(routes,{week:'2026-01-05',routes:Object.fromEntries(Object.keys(routes).map(k=>[k,[]]))})
  const platforms=Object.values(routes).flatMap(r=>r.stops.map(stop=>({
    ...d,track:r.key,code:stop.code!,name:'Test',s:stop.s
  })))
  const {furniture}=createTrack(routes,{platforms},schedule)
  const rows=(code:string,track:string)=>furniture.find(f=>f.d.track===track&&f.d.code===code)?.sign.rows
  assert.deepEqual(rows('H0622','9-0'),[{lines:['9'],destination:'Länsisatama',destinationSV:'Västra hamnen'}])
  assert.deepEqual(rows('H0238','9-1'),[
    {lines:['5','5T'],destination:'Katajanokan term.',destinationSV:'Skatuddens term.'},
    {lines:['9'],destination:'Ilmala',destinationSV:'Ilmala'}
  ])
  assert.deepEqual(rows('H0623','9-0'),[])
  assert.deepEqual(rows('H0342','12-0'),[{lines:['12'],destination:'Laajasalo',destinationSV:'Degerö'}])
})
