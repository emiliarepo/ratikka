import test from 'node:test'
import assert from 'node:assert/strict'
import {LINE_REACH,LINE_SCALE,LINE_SIDE,LOW,LOWERED,MAPPED,MOST,NOTHING,RAISED,linePicture,packLines,rowHeights,trace,withLines} from '../web/town/ground/edges/lines.js'
import {rounded} from '../web/town/ground/edges/corners.js'
import {cornered,kerbRuns} from '../web/town/ground/edges/runs.js'

const ROAD=7,SLABS=6,ASPHALT=23,N=194
/** A tile with one sample a metre, whose material follows from the place, with true crossings and distances beside a road. */
function tile(kind:(x:number,z:number)=>number,kerb=true){
  const ground=new Uint8Array(N*N),place=(i:number)=>i-.5
  for(let z=0;z<N;z++)for(let x=0;x<N;x++)ground[z*N+x]=kind(place(x),place(z))
  const cut=(x:number,z:number,dx:number,dz:number)=>{
    const first=kind(x,z)
    for(let s=1;s<=33;s++)if(kind(x+dx*(s-.5)/33,z+dz*(s-.5)/33)!==first)return s
    return 33
  }
  const across:number[]=[],down:number[]=[],near:number[]=[]
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
    const i=z*N+x
    if(x<N-1&&ground[i]!==ground[i+1])across.push(cut(place(x),place(z),1,0))
    if(z<N-1&&ground[i]!==ground[i+N])down.push(cut(place(x),place(z),0,1))
    const beside=[-1,0,1].some(a=>[-1,0,1].some(b=>ground[Math.min(N-1,Math.max(0,z+b))*N+Math.min(N-1,Math.max(0,x+a))]===ROAD))
    near.push(kerb&&beside?64:0,0)
  }
  const none=Array.from({length:Math.ceil(N*N/256)},(_,i)=>[0,Math.min(256,N*N-i*256)-1]).flat()
  return {factor:1,ground,edges:Uint8Array.from([...across,...down,...none,...near])}
}
const slant=(x:number,z:number)=>(x*.45-z)/Math.hypot(.45,1)
/** A street 8 m wide that crosses the tile askew. */
const street=(x:number,z:number)=>Math.abs(slant(x,z)+60)<4?ROAD:SLABS

test('a slanting kerb is a straight line, though the map has steps of a metre',()=>{
  const {kerbs,kinds}=trace(tile(street))
  assert.equal(kerbs.length,2)
  kerbs.forEach(({x,z},k)=>{
    for(let i=0;i<x.length;i++)assert.ok(Math.abs(Math.abs(slant(x[i],z[i])+60)-4)<.03)
    assert.ok(kinds[k].slice(2,-2).every(kind=>kind===RAISED))
  })
})

test('a kerb is lowered at the bars of a crossing alone, and ends beside tracks and platforms',()=>{
  const plain=tile(street,false),at=(x:number)=>[x,x*.45+60*Math.hypot(.45,1)] as const
  assert.ok(trace(plain).kinds.every(kind=>kind.every(k=>k===0)))
  const [x,z]=at(100),bars=[-3,-1,1,3].map(by=>{
    const u=x-.41*by,v=z+.91*by
    return [u-1.4,v-.7,u-1.2,v-.3,u+1.4,v+.7,u+1.2,v+.3].map(n=>Math.round(n*100))
  })
  const {kerbs,kinds}=trace({...tile(street),crosswalks:{one:['a','b',false,bars]}})
  kerbs.forEach((line,k)=>line.x.forEach((u,i)=>{
    const away=Math.hypot(u-x,line.z[i]-z)
    if(away<4.4)assert.equal(kinds[k][i],LOWERED)
    if(away>9&&away<60)assert.equal(kinds[k][i],RAISED)
  }))
})

test('a lone sample in the edge of two pavings makes no tooth, and a bed in the middle of one stays',()=>{
  const {rest,seams}=trace(tile((x,z)=>Math.floor(x)===100&&Math.floor(z)===59?11:Math.floor(x)===30&&Math.floor(z)===20?15:z<60?SLABS:ASPHALT))
  assert.ok(!rest.includes(11)&&rest.includes(15))
  const long=seams.reduce((a,b)=>a.x.length>b.x.length?a:b)
  assert.ok(long.z.every(z=>Math.abs(z-60)<.35))
})

test('the sharp corner of a bed is painted on neither side as the other',()=>{
  // Wedges of lawn and of flowers in slabs, and a lawn as narrow as a path.
  for(const slope of [.3,.45,.7])for(const bed of [1,14]){
    const {data}=linePicture(tile((x,z)=>x>60&&x<100&&Math.abs(z-60)<(100-x)*slope||x>120&&x<150&&Math.abs(z-60-(x-120)*slope)<1.2?bed:SLABS))
    for(let i=1;i<data.length;i+=2)if(data[i])assert.notEqual(data[i]>>>20&63,data[i]>>>26&63)
  }
})

test('a strip as narrow as a wall is not painted wide beyond its end',()=>{
  const STONE=12,GRAVEL=9
  for(const slope of [.15,.3,.45,.8]){
    const middle=(x:number)=>61+(x-60)*slope,{data}=linePicture(tile((x,z)=>x>60&&x<80&&Math.abs(z-middle(x))<.5*Math.hypot(1,slope)?STONE:GRAVEL))
    let seen=0
    for(let v=100;v<160;v++)for(let u=100;u<180;u++){
      const word=data[2*(v*LINE_SIDE+u)+1]
      if(!word)continue
      seen++
      const x=(u-.5)/LINE_SCALE,z=(v-.5)/LINE_SCALE,named=(word&1023)>511?word>>>26&63:word>>>20&63
      const on=Math.min(80,Math.max(60,60+((x-60)+(z-61)*slope)/(1+slope*slope)))
      if(named===STONE+1)assert.ok(Math.hypot(x-on,z-middle(on))<.75,`${slope} ${x} ${z}`)
    }
    assert.ok(seen>100)
  }
})

test('every texel beside a kerb knows its distance within 3 cm and the way to the pavement',()=>{
  const {data}=linePicture(tile(street))
  let seen=0
  for(let v=4;v<LINE_SIDE-4;v++)for(let u=4;u<LINE_SIDE-4;u++){
    const word=data[2*(v*LINE_SIDE+u)]
    if(!word)continue
    const x=(u-.5)/LINE_SCALE,z=(v-.5)/LINE_SCALE,away=((word&1023)/1023*2-1)*LINE_REACH,turn=(word>>>10&1023)*Math.PI/512
    if(Math.min(x,z)<3||Math.max(x,z)>189)continue
    assert.ok(Math.abs(Math.abs(slant(x,z)+60)-4-away)<.03)
    const out=Math.sign(slant(x,z)+60)/Math.hypot(.45,1)
    assert.ok(Math.cos(turn)*.45*out-Math.sin(turn)*out>.99)
    seen++
  }
  assert.ok(seen>1000)
})

test('packed lines come back whole below the map of edges',()=>{
  const picture=linePicture(tile(street)),packed=packLines(picture)
  assert.ok(packed.length<picture.data.length/4)
  const whole=withLines({data:new Uint8Array(N*N*4).fill(9),width:N},packed)
  assert.deepEqual(new Uint32Array(whole.data.buffer,N*N*4,picture.data.length),picture.data)
  assert.ok(whole.data.subarray(0,N*N*4).every(b=>b===9))
})

/** A straight street along x between z=60 and z=68. Its far side has the pavement at larger z. */
const straight=(_:number,z:number)=>z>60&&z<68?ROAD:SLABS
const far=({kerbs}:ReturnType<typeof trace>)=>kerbs.findIndex(({z})=>z[5]>66)

test('a kerb that the map brings takes the place of the traced one, and the traced one goes on at its end',()=>{
  // The map knows it 20 cm further out than its own steps of a metre do.
  const found=trace({...tile(straight),kerbRuns:[[4000,6820,11,2000,0,0]]}),k=far(found),{x,z}=found.kerbs[k],kinds=found.kinds[k]
  assert.ok(kinds.includes(MAPPED)&&kinds.includes(RAISED))
  x.forEach((at,i)=>{
    if(kinds[i]===MAPPED)assert.ok(at>=39.99&&at<=60.01&&Math.abs(z[i]-68.2)<1e-6)
    else{
      assert.ok(at<=40.01||at>=59.99,`own stone at ${at}`)
      if(at>2&&at<190)assert.equal(kinds[i],RAISED)
    }
  })
  for(const end of [40,60])assert.deepEqual([...new Set(kinds.filter((_,i)=>Math.abs(x[i]-end)<1e-6&&Math.abs(z[i]-68.2)<1e-6))].sort(),[RAISED,MAPPED],'both meet in one place')
  const near=found.kinds.findIndex((_,i)=>i!==k)
  assert.ok(!found.kinds[near].includes(MAPPED),'the other side of the street has no kerb from the map')
})

test('stones lie low between two kerbs that come down to a way in, and rise again behind a wide one',()=>{
  const runs=(gap:number)=>[[4000,6800,11,900,0,0,100,0,-10],[5000+gap,6800,1,100,0,10,900,0,0]]
  for(const [gap,middle] of [[500,LOWERED],[1500,RAISED]]){
    const found=trace({...tile(straight),kerbRuns:runs(gap)}),k=far(found),at=(want:number)=>{
      const {x}=found.kerbs[k]
      return found.kinds[k][x.reduce((best,v,i)=>Math.abs(v-want)<Math.abs(x[best]-want)?i:best,0)]
    }
    assert.equal(at(50.7),LOWERED)
    assert.equal(at(50+gap/200),middle)
    assert.equal(at(50+gap/100-.7),LOWERED)
    assert.equal(at(30),RAISED)
  }
})

test('a kerb from the map with a fault in it is left out whole',()=>{
  const good=[100,200,11,300,0,0]
  assert.deepEqual(kerbRuns([good,[100,200,11],[100,200,11,300,0],[100,200,11,.5,0,0],[100,200,12,300,0,0],[100,200,11,-300,0,0],[100,200,11,0,0,0],'kerb',[100,200,11,'3',0,0]]),[[[1,2,.11],[4,2,.11]]])
  assert.deepEqual(kerbRuns(undefined),[])
})

test('a kerb that ends below the next one stops at the front of its stone',()=>{
  const runs=kerbRuns([[1000,1000,11,500,0,0],[1500,500,11,0,520,0]]),[,down]=runs.map(run=>cornered(run,runs,0))
  assert.ok(Math.abs(down[1][1]-10)<1e-6)
})

test('the picture says where the map brings the stone, and which road lies before it',()=>{
  const {data}=linePicture({...tile(straight),kerbRuns:[[4000,6800,11,2000,0,0]]}),word=(x:number,z:number)=>data[2*(Math.round(z*LINE_SCALE+.5)*LINE_SIDE+Math.round(x*LINE_SCALE+.5))]>>>20
  assert.equal(word(50,68)>>2&3,0)
  assert.equal(word(50,68)&3,1)
  assert.equal(word(90,68)>>2&3,1)
  assert.equal(word(90,68)&3,RAISED)
})

test('the picture knows how high a stone of the map is, down to the street at a way in',()=>{
  const {data}=linePicture({...tile(straight),kerbRuns:[[4000,6800,11,1000,0,0,200,0,-10]]}),column=(x:number)=>Math.round(x*LINE_SCALE+.5)
  const high=(x:number)=>(data[2*(Math.round(68*LINE_SCALE+.5)*LINE_SIDE+column(x))]>>>24)/255*MOST,middle=(column(51)-.5)/LINE_SCALE
  assert.ok(Math.abs(high(45)-.11)<.001)
  assert.ok(Math.abs(high(51)-.11+(middle-50)*.05)<.001)
})

/** A block of paving with its corner at 60, 60 and streets on two sides. */
const block=(x:number,z:number)=>x>60&&z>60?SLABS:ROAD
const beside=(x:number,z:number)=>Math.max(60-x,60-z)

test('a sharp corner is one arc between two straight sides that do not swing out',()=>{
  const {kerbs}=trace(tile(block)),{x,z}=kerbs.reduce((a,b)=>b.x.length>a.x.length?b:a)
  let turned=0
  for(let i=0;i<x.length;i++){
    assert.ok(beside(x[i],z[i])<.04,`${x[i]}, ${z[i]} lies in the street`)
    if(Math.max(x[i],z[i])>61&&Math.max(x[i],z[i])<189)assert.ok(Math.abs(beside(x[i],z[i]))<.04)
    else if(Math.max(x[i],z[i])<60.55){
      turned++
      assert.ok(Math.abs(Math.hypot(x[i]-60.6,z[i]-60.6)-.6)<.05)
    }
  }
  assert.ok(turned>5)
})

test('a kerb of the map that ends at a corner goes round it in the same arc and meets the painted one without a kink',()=>{
  const found=trace({...tile(block),kerbRuns:[[6010,6000,1,90,0,10,1900,0,0]]}),runs=found.runs
  assert.equal(runs.length,1)
  const [tip]=runs[0]
  assert.ok(Math.abs(tip[0]-60)<.04&&Math.abs(tip[1]-60.6)<.06&&Math.abs(tip[2]-LOW*MOST)<1e-6)
  const k=found.kinds.findIndex(kinds=>kinds.includes(MAPPED)),{x,z}=found.kerbs[k]
  for(let i=1;i<x.length-1;i++){
    const a=[x[i]-x[i-1],z[i]-z[i-1]],b=[x[i+1]-x[i],z[i+1]-z[i]],m=Math.hypot(a[0],a[1])*Math.hypot(b[0],b[1])
    if(Math.hypot(x[i]-60,z[i]-60)<4&&m>1e-4)assert.ok((a[0]*b[0]+a[1]*b[1])/m>.9,`a kink at ${x[i]}, ${z[i]}`)
  }
})

test('a row that ends at a tiny ring ends there, however few points the ring has',()=>{
  const run=[[56,60,.1],[60,60,.1]] as const
  for(const [points,wide] of [[2,0],[3,.2],[5,.2],[9,.25]]){
    const turn=Array.from({length:points},(_,i)=>i%(points-1)/(points-1)*Math.PI*2)
    const ring={x:Float64Array.from(turn,a=>60.3+Math.cos(a)*wide),z:Float64Array.from(turn,a=>60+Math.sin(a)*wide),closed:true}
    for(const own of [run,run.slice().reverse()])assert.deepEqual(rounded([own],[ring],()=>true,LOW),[own])
  }
})

test('a row climbs steadily and stays low between two low places that are close',()=>{
  const z=new Float64Array(41),x=Float64Array.from(z,(_,i)=>i*.5),kinds=Uint8Array.from(x,s=>s<5?LOWERED:RAISED),high=rowHeights({x,z,closed:false},kinds)
  for(let i=1;i<high.length;i++)assert.ok(high[i]-high[i-1]>=-1e-6&&high[i]-high[i-1]<.35)
  assert.ok(Math.abs(high[0]-LOW)<1e-6&&high[20]===1)
  const bars=(at:number)=>[at-1,59.5,at+1,59.5,at-1,60.5,at+1,60.5].map(n=>Math.round(n*100))
  const kindsAt=(gap:number)=>{
    const {kerbs,kinds}=trace({...tile(straight),crosswalks:{one:['a','b',false,[bars(80),bars(80+gap)]]}}),k=kerbs.findIndex(line=>line.z[5]<64)
    return Array.from(kinds[k]).filter((_,i)=>Math.abs(kerbs[k].x[i]-80-gap/2)<.3)
  }
  assert.ok(kindsAt(6).every(kind=>kind===LOWERED))
  assert.ok(kindsAt(16).every(kind=>kind===RAISED))
})

test('low stones stay low where the row ends, and rise only towards a kerb of the map',()=>{
  const z=new Float64Array(9),x=Float64Array.from(z,(_,i)=>i*.5),line={x,z,closed:false},low=(high:Float32Array,i:number)=>Math.abs(high[i]-LOW)<1e-6
  for(const end of [NOTHING,MAPPED])for(const turned of [false,true]){
    const kinds=Uint8Array.from(x,(_,i)=>(turned?i>5:i<3)?end:LOWERED),high=rowHeights(line,kinds,new Float32Array(9).fill(MOST)),beside=turned?5:3,far=turned?0:8
    assert.equal(low(high,beside),end===NOTHING)
    assert.ok(low(high,far))
  }
})

/** An island 2 m wide along x that ends at 60, in the middle of a street, with the bars of a crossing `room` metres behind its end. */
const refuge=(room:number)=>{
  const bars=Array.from({length:8},(_,i)=>56+i).filter(z=>Math.abs(z-60)>1).map(z=>[60+room,z-.2,60+room,z+.2,63+room,z-.2,63+room,z+.2].map(n=>Math.round(n*100)))
  return {...tile((x,z)=>x>60&&x<120&&Math.abs(z-60)<1?SLABS:ROAD),crosswalks:{one:['a','b',false,bars]}}
}
test('an island ends in a half circle that stands high and comes down to the crossing',()=>{
  const {kerbs,kinds,highs}=trace(refuge(4)),k=kerbs.findIndex(line=>line.tips?.some(([x])=>x<62)),{x,z}=kerbs[k],high=rowHeights(kerbs[k],kinds[k],highs[k])
  let round=0,passage=0
  for(let i=0;i<x.length;i++){
    if(x[i]<60.9){round++;assert.ok(Math.abs(Math.hypot(x[i]-61,z[i]-60)-1)<.08,`${x[i]}, ${z[i]}`);assert.ok(high[i]>.95)}
    if(x[i]>64&&x[i]<67&&kinds[k][i]!==NOTHING){passage++;assert.ok(high[i]<.35)}
  }
  assert.ok(round>12&&passage>6)
})
test('a pointed island has stones all round its tip, though the road beyond is near',()=>{
  for(const [degrees,half,wider] of [[15,0,.45],[24,0,.3],[35,.35,.2],[45,.5,.1]]){
    const c=Math.cos(degrees*Math.PI/180),s=Math.sin(degrees*Math.PI/180)
    const {kerbs,kinds}=trace(tile((x,z)=>{
      const along=(x-60)*c+(z-60)*s,aside=Math.abs((z-60)*c-(x-60)*s)
      return along>0&&along<50&&aside<Math.min(1.2,half+wider*along)?SLABS:ROAD
    }))
    const k=kerbs.findIndex(line=>line.tips?.some(([x,z])=>Math.hypot(x-60,z-60)<3)),{x,z}=kerbs[k]
    const tip=[...x.keys()].filter(i=>Math.hypot(x[i]-60,z[i]-60)<2)
    assert.ok(tip.length>8)
    for(const i of tip)assert.equal(kinds[k][i],RAISED,`${degrees} degrees: ${x[i]}, ${z[i]}`)
  }
})
test('an island with little room before the crossing stays flat to its end',()=>{
  const {kerbs,kinds,highs}=trace(refuge(1)),k=kerbs.findIndex(line=>line.tips?.some(([x])=>x<62)),high=rowHeights(kerbs[k],kinds[k],highs[k])
  assert.ok(kerbs[k].x.every((x,i)=>x>63||high[i]<LOW+.01))
})
test('no kerb lies across rails, and one along them stays',()=>{
  const tracks=(x:number,z:number,dx:number,dz:number)=>Float32Array.from(Array.from({length:40},(_,i)=>[x+(i-20)*1.5*dx,z+(i-20)*1.5*dz,dx,dz]).flat())
  const crossed=trace({...tile(straight),tracks:tracks(90,64,0,1)}),along=trace({...tile(straight),tracks:tracks(90,61.3,1,0)})
  crossed.kerbs.forEach(({x},k)=>x.forEach((at,i)=>{
    if(Math.abs(at-90)<.95)assert.equal(crossed.kinds[k][i],NOTHING)
    if(Math.abs(at-90)>3&&at>5&&at<185)assert.equal(crossed.kinds[k][i],RAISED)
  }))
  assert.ok(along.kinds.every(kinds=>kinds.slice(4,-4).every(kind=>kind===RAISED)))
})
