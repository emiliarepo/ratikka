import {ruts,rutCentre,rutDepth,rutFresh} from '../web/render/ruts.js'
import {wheelTracks} from '../web/town/ground/ruts.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,Mesh} from 'three'
import type {Tile} from '../web/town/ground/spatial.js'
import {readBarriers,readStreets} from '../web/town/streets/roads/record.js'
import {dashes,edgeLines,kerbed,lanes,marked} from '../web/town/streets/roads/layout.js'
import {streetScene} from '../web/scene/street.js'

const LINK=1,ONEWAY=2,FAST=4,LIT=8,UNMARKED=16
// A straight 100 m street running south, x and z in centimetres.
const row=(kind:number,flags:number,count:number,forward:number,speed:number,left:number,right:number,...rest:unknown[])=>
  [kind,flags,count,forward,speed,0,[9000,2000,left,right,0,10000,0,0],...rest]
const one=(...args:Parameters<typeof row>)=>readStreets([row(...args)])[0]
const near=(a:readonly number[],b:readonly number[])=>
  assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<.011),`${a} is not ${b}`)

function tile(extra:object,surface=7):Tile{
  return {version:1,i:0,k:0,edgePixels:null,buildings:[],plants:[],key:'0_0',x:0,z:0,dim:194,factor:1,
    h:new Int16Array(193**2).fill(320),ground:new Uint8Array(194**2).fill(surface),
    blocked:new Uint8Array(4657),walls:[],rails:[],props:[],...extra}
}
function points(value:Tile,level:number,name:string){
  const out:[number,number,number][]=[]
  streetScene(value,level)?.traverse(mesh=>{
    if(!(mesh instanceof Mesh)||mesh.name!==name)return
    const p=mesh.geometry.getAttribute('position')
    assert.ok(p instanceof BufferAttribute)
    for(let i=0;i<p.count;i++)out.push([p.getX(i),p.getY(i),p.getZ(i)])
  })
  return out
}

test('street records unpack to metres and reject damaged rows',()=>{
  const street=one(6,ONEWAY,2,2,50,400,400,[100,300,4],[0,900,1])
  const p=street.at(50)
  near([p.x,p.z,p.nx,p.nz,p.left,p.right,street.length],[90,70,-1,0,4,4,100])
  assert.deepEqual(street.cuts,[[10,30,4]])
  assert.deepEqual(street.marks,[[0,90,1]])
  assert.deepEqual(readStreets(undefined),[])
  assert.throws(()=>readStreets([row(99,0,2,1,50,400,400)]),/Bad RC street/)
  assert.throws(()=>readStreets([[6,0,2,1,50,0,[1,2,3]]]),/Bad RC street/)
  assert.throws(()=>readBarriers([[0,75,[1,2,3]]]),/Bad RC barrier/)
})

test('lanes follow the class, direction and width of the road',()=>{
  const motorway=one(8,ONEWAY|FAST|LIT,3,3,80,670,670)
  const {lines,centre}=lanes(motorway,motorway.at(50))
  near(lines,[-5.9,-2.4,1.1,4.6].map(v=>v+(lines[0]+5.9)))
  assert.ok(lines[0]+6.7<6.7-lines[3],'the hard shoulder is on the right')
  assert.equal(centre,undefined)
  const uneven=one(5,LIT,3,1,50,520,520)
  assert.equal(lanes(uneven,uneven.at(50)).centre,2)
  assert.deepEqual(dashes(motorway),[3,9])
  assert.deepEqual(dashes(uneven),[1,3])
  assert.ok(edgeLines(motorway)&&!edgeLines(uneven))
  assert.ok(kerbed(uneven)&&!kerbed(motorway))
  assert.ok(!marked(one(2,LIT,2,1,30,295,295)))
  assert.ok(!marked(one(0,0,1,1,0,200,200)))
  assert.ok(!marked(one(4,UNMARKED,2,1,40,350,350)))
  assert.ok(marked(one(7,LINK|ONEWAY,1,1,60,250,250)))
})

test('markings lie on the carriageway and leave out other surfaces',()=>{
  const road={streets:[row(8,ONEWAY|FAST,2,2,80,500,500)]}
  const paint=points(tile(road),0,'crosswalks')
  assert.ok(paint.length>100)
  assert.ok(paint.every(([x,y,z])=>Math.abs(x-90)<5&&Math.abs(y-3.222)<.002&&z>=19.9&&z<=120.1))
  assert.equal(points(tile(road,1),0,'crosswalks').length,0)
  assert.ok(points(tile(road),2,'road markings').length>0)
  assert.equal(streetScene(tile({streets:[row(5,LIT,2,1,50,370,370)]}),2),null)
})

test('a cut keeps the lines out of a junction',()=>{
  const paint=points(tile({streets:[row(6,0,2,1,50,400,400,[400,600,7])]}),0,'crosswalks')
  assert.ok(paint.length&&paint.every(([,,z])=>z<=60.1||z>=79.9))
})

test('a kerb follows the street but never climbs a wall beside it',()=>{
  const value=tile({streets:[row(5,LIT,2,1,50,370,370)]})
  for(let i=0;i<value.ground.length;i++)if(Math.abs(i%194-90.5)>4)value.ground[i]=1
  const both=points(value,0,'street furniture')
  assert.ok(both.some(([x])=>x<87)&&both.some(([x])=>x>93))
  // Three metres up, right beyond the east edge.
  for(let i=0;i<value.h.length;i++)if(i%193>93)value.h[i]=620
  const left=points(value,0,'street furniture')
  assert.ok(left.length&&left.every(([x,y])=>x<87&&y<3.5))
})

test('a kerb leaves the bed of a tram that crosses it free, and stays beside a track that runs along it',()=>{
  const value=tile({streets:[row(5,LIT,2,1,50,370,370)]})
  for(let i=0;i<value.ground.length;i++)if(Math.abs(i%194-90.5)>4)value.ground[i]=1
  const near=(tracks:number[])=>points(Object.assign(value,{tracks:Float32Array.from(tracks)}),0,'street furniture').filter(([x,,z])=>x<87&&Math.abs(z-60)<3).length
  const across=Array.from({length:40},(_,i)=>[60+i*1.5,60,1,0]).flat(),beside=Array.from({length:80},(_,i)=>[84.4,i*1.5,0,1]).flat()
  assert.ok(near([])>0)
  assert.equal(near(across),0)
  assert.equal(near(beside),near([]))
})

test('both kerb tops face the street lamps',()=>{
  const value=tile({streets:[row(5,LIT,2,1,50,370,370)]})
  for(let i=0;i<value.ground.length;i++)if(Math.abs(i%194-90.5)>4)value.ground[i]=1
  const sides=new Set<number>()
  streetScene(value,0)?.traverse(mesh=>{
    if(!(mesh instanceof Mesh)||mesh.name!=='street furniture')return
    const p=mesh.geometry.getAttribute('position'),n=mesh.geometry.getAttribute('normal')
    for(let i=0;i<p.count;i++)if(Math.abs(n.getY(i))>.99){
      assert.ok(n.getY(i)>0,'A downward normal leaves the stone blue under a lamp')
      sides.add(Math.sign(p.getX(i)-90))
    }
  })
  assert.deepEqual(sides,new Set([-1,1]))
})

test('guard rails and noise walls stand on the ground or the deck',()=>{
  const line=[1000,1000,0,2000]
  const rail=points(tile({barriers:[[0,75,line]]}),0,'street furniture')
  assert.ok(Math.abs(Math.max(...rail.map(p=>p[1]))-3.95)<.02)
  const raised=points(tile({barriers:[[0,75,line,[900,900]]]}),0,'street furniture')
  assert.ok(Math.abs(Math.max(...raised.map(p=>p[1]))-9.75)<.02)
  assert.equal(streetScene(tile({barriers:[[0,75,line]]}),2),null)
  assert.ok(points(tile({barriers:[[1,300,line]]}),2,'street furniture').length>0)
})

test('a noise wall on a slope has upright ends with a post, and a level one keeps its size',()=>{
  const h=new Int16Array(193**2)
  for(let z=0;z<193;z++)for(let x=0;x<193;x++)h[z*193+x]=320+x*20
  const line=[1000,5000,1200,0]
  for(const slope of [{h},{}]){
    const p=points(tile({barriers:[[1,300,line]],...slope}),2,'street furniture')
    // Seen along the wall nothing leans past its ends, and both ends are a full wall high.
    assert.ok(Math.min(...p.map(q=>q[0]))>9.99&&Math.max(...p.map(q=>q[0]))<22.01)
    for(const x of [10,22]){
      const end=p.filter(q=>Math.abs(q[0]-x)<.01).map(q=>q[1])
      assert.ok(Math.abs(Math.max(...end)-Math.min(...end)-3.2)<.02,String(end))
    }
    const posts=points(tile({barriers:[[1,300,line]],...slope}),0,'street furniture')
    for(const x of [10,16,22])assert.ok(posts.some(q=>Math.abs(q[0]-x+.1)<.01),`no post at ${x}`)
  }
})

function finishTracks(tiles:Map<string,Tile>,at:{x:number;z:number}){
  for(let i=0;i<100;i++)if(wheelTracks(tiles,at))return
  assert.fail('tracks did not finish')
}

test('tyres compress two paths per lane, leaving a ridge and no marks under a deck',()=>{
  const at={x:90,z:70},tiles=new Map<string,Tile>()
  const depth=(x:number)=>ruts.image.data![rutDepth*(256*512+Math.floor(256+4*(x-at.x)))]
  finishTracks(tiles,at)
  tiles.set('0_0',tile({streets:[row(6,0,2,1,50,320,320)]}))
  finishTracks(tiles,at)
  for(const centre of [88.4,91.6]){
    assert.equal(depth(centre),0)
    for(const x of [centre-.78,centre+.78])assert.ok(depth(x)>100&&depth(x)<245)
  }
  assert.equal(depth(90),0)
  // Both outer lanes get the through traffic even when the street is two-way.
  assert.ok(depth(90.82)>140)
  tiles.set('0_0',tile({streets:[row(6,32,2,1,50,320,320)]}))
  finishTracks(tiles,at)
  assert.ok(ruts.image.data!.every(v=>v===0))
})

test('few cars leave a faint and broken path on bare asphalt, and many a clear one',()=>{
  const at={x:90,z:70}
  const along=(kind:number)=>{
    finishTracks(new Map([['0_0',tile({streets:[row(kind,0,2,1,40,320,320)]})]]),at)
    return Array.from({length:80},(_,i)=>Math.max(...[-1,0,1].map(o=>ruts.image.data![rutDepth*((176+2*i)*512+Math.floor(256+4*.82)+o)])))
  }
  const mean=(v:readonly number[])=>v.reduce((a,b)=>a+b,0)/v.length,yard=along(0),home=along(2),second=along(5),main=along(6)
  assert.ok(mean(yard)<mean(home)&&mean(home)<mean(second)&&mean(second)<mean(main)*.75,[yard,home,second,main].map(mean).join())
  assert.ok(Math.max(...yard)<35)
  // The path of a side street comes and goes, and that of a main road goes on.
  assert.ok(Math.min(...home)<Math.max(...home)*.6)
  assert.ok(Math.min(...main)>Math.max(...main)*.5)
})

test('all tracks are there in the first picture after a cut, and later ones appear in more than a second',()=>{
  const at={x:90,z:70},far={x:2000,z:70},street=()=>tile({streets:[row(4,0,2,1,50,320,320)]})
  const tiles=new Map<string,Tile>([['0_0',street()],['10_0',{...street(),key:'10_0',i:10,x:1920}]])
  /** What the eye sees of the wheels at a place. See `rutAt`. */
  const seen=(x:number)=>{
    const k=rutDepth*(256*512+Math.floor(256+4*(x-rutCentre.value.x))),data=ruts.image.data!
    return data[k]*(1-data[k+3]/255*(1-rutFresh.value))
  }
  const walk=(eye:{x:number;z:number},options:{step?:number;whole?:boolean})=>wheelTracks(tiles,eye,true,undefined,undefined,undefined,options)
  assert.ok(walk(at,{whole:true}),'a cut waits for the whole map')
  const near=seen(90.82)
  assert.ok(near>150)
  // A ride goes on from a map that is still being drawn, and another cut comes in the middle of it.
  for(let x=92;x<=104;x+=4)walk({x,z:70},{step:1/60})
  assert.ok(walk(far,{step:1/60}),'a change of camera waits for it too')
  assert.equal(rutFresh.value,1)
  assert.ok(seen(2010.82)>100)
  assert.ok(walk(at,{whole:true}))
  assert.equal(seen(90.82),near)
  // The next street arrives while the tram goes on.
  tiles.set('0_0',tile({streets:[row(4,0,2,1,50,320,320),[4,0,2,1,50,0,[12000,2000,320,320,0,10000,0,0]]]}))
  for(let i=0;i<400;i++)walk({x:Math.min(104,90+i/4),z:70},{step:0})
  assert.ok(rutCentre.value.x>90,'the map has moved on')
  assert.ok(Math.abs(seen(90.82)-near)<2,'what was there stays as it is')
  assert.equal(seen(120.82),0)
  const steps:number[]=[]
  for(let i=0;i<120;i++){
    walk({x:104,z:70},{step:1/60})
    steps.push(seen(120.82))
    assert.ok(Math.abs(seen(90.82)-near)<2)
  }
  const whole=steps[119]
  assert.ok(whole>100)
  assert.ok(steps[59]<whole*.9,'a second is not enough')
  assert.ok(steps.every((v,i)=>v-(steps[i-1]??0)<whole*.03),'and it never jumps')
  // A cover comes down while another street is being drawn.
  tiles.set('0_0',street())
  assert.ok(!walk({x:104,z:70},{step:1/60}))
  assert.ok(walk({x:104,z:70},{whole:true}))
  assert.equal(seen(120.82),0,'the street that is gone leaves no tracks')
})

test('brake dust follows both rails and leaves the winter footpath channel clear',()=>{
  const at={x:360,z:70},tiles=new Map<string,Tile>()
  const rails=()=>[{a:{x:360,z:60},b:{x:360,z:80},s:0}]
  const tread=(offset:number)=>ruts.image.data![rutDepth*(256*512+256+offset)+1]
  for(let i=0;i<100&&!wheelTracks(tiles,at,false,rails);i++){}
  for(const side of [-1,1]){
    const sample=(n:number)=>tread(side>0?n:-1-n)
    assert.ok(sample(1)>sample(0)+45)
    assert.ok(sample(2)>sample(3)+45)
    assert.equal(sample(5),0)
  }
  for(let i=0;i<100&&!wheelTracks(tiles,at,true,rails);i++){}
  assert.ok(ruts.image.data!.every((v,i)=>i%rutDepth%3===0||v===0))
  const pressure=(n:number)=>ruts.image.data![rutDepth*(256*512+256+n)]
  for(const n of [-3,-2,1,2])assert.ok(pressure(n)>48,`${pressure(n)} beside the rail`)
  for(const n of [-5,-1,0,4])assert.ok(pressure(n)<16)
  for(let n=-4;n<4;n++)assert.ok(pressure(n)/255>.021,'no loose powder between the rails')
  assert.equal(pressure(5),0)
})

test('a siding outside the routes keeps the same winter grooves and no boot prints between them',()=>{
  const at={x:90,z:70},tiles=new Map([['0_0',tile({rails:[['siding',[[90,3.2,68],[90,3.2,70],[90,3.2,72]]]]},11)]])
  for(let i=0;i<100&&!wheelTracks(tiles,at,true);i++){}
  const pressure=(n:number)=>ruts.image.data![rutDepth*(256*512+256+n)]
  for(const n of [-3,-2,1,2])assert.ok(pressure(n)>48,`${pressure(n)} beside the rail`)
  for(const n of [-1,0])assert.ok(pressure(n)/255>.021&&pressure(n)<16)
  assert.equal(pressure(5),0)
  for(let i=0;i<100&&!wheelTracks(tiles,at,false);i++){}
  assert.ok(ruts.image.data!.every(v=>v===0))
})

test('a grass bed keeps two worn shoulders without the joints of a paved track',()=>{
  const at={x:90,z:70},tiles=new Map<string,Tile>()
  // A concrete joint falls exactly at the middle texel, 13.5 m along the track.
  const rails=()=>[{a:{x:90,z:60},b:{x:90,z:80},s:3.375}]
  const tread=(offset:number)=>ruts.image.data![rutDepth*(256*512+256+offset)+1]
  function bed(surface:number){
    tiles.set('0_0',tile({},surface))
    for(let i=0;i<100;i++)if(wheelTracks(tiles,at,false,rails))return
    assert.fail('track bed did not finish')
  }
  bed(13)
  const stone=tread(0)
  assert.ok(tread(1)>stone+45)
  bed(7)
  assert.ok(tread(0)>stone&&tread(0)<tread(1)-45)
  bed(1)
  assert.ok(tread(-2)>tread(-1)+140&&tread(1)>tread(0)+140)
  assert.ok(tread(0)<20&&tread(-1)<20)
  assert.equal(tread(4),0)
  const stripe=(n:number)=>ruts.image.data![rutDepth*(256*512+256+n)]
  assert.ok(stripe(0)>stripe(2)&&stripe(2)===0)
})

/** The mean wear in snow of a street that runs south at the middle of the map, between two distances from its line and two places along it. */
function snowed(street:ReturnType<typeof row>,channel=0){
  const at={x:90,z:70},tiles=new Map([['0_0',tile({streets:[street]})]])
  for(let i=0;i<200&&!wheelTracks(tiles,at,true);i++){}
  const data=new Uint8Array(ruts.image.data!)
  return (left:number,right:number,from=-40,to=40)=>{
    let sum=0,count=0
    for(let j=256+from*4;j<256+to*4;j++)for(let i=256+left*4;i<256+right*4;i++){sum+=data[rutDepth*(j*512+i)+channel];count++}
    return sum/count
  }
}

test('in snow the traffic wears one lane each way and leaves the others mostly white',()=>{
  const wear=snowed(row(5,LIT,4,2,50,700,700))
  for(const side of [-1,1]){
    const lane=(middle:number)=>wear(Math.min(side*(middle-1.5),side*(middle+1.5)),Math.max(side*(middle-1.5),side*(middle+1.5)))
    assert.ok(lane(5)>90,`${lane(5)} in the busy lane`)
    assert.ok(lane(5)>1.8*lane(1.75),`${lane(5)} beside ${lane(1.75)}`)
  }
  assert.equal(wear(8,12)+wear(-12,-8),0,'no wheels beyond the kerb')
})

test('worn lanes wander and fade along a street, so none is a straight stripe',()=>{
  const wear=snowed(row(5,LIT,4,2,50,700,700)),places=Array.from({length:8},(_,i)=>i*10-40)
  const strength=places.map(z=>wear(3,7,z,z+10))
  assert.ok(Math.max(...strength)>1.3*Math.min(...strength),strength.join(' '))
  // The balance of the lane between its left and its right half.
  const middle=places.map(z=>{
    const cells=Array.from({length:16},(_,i)=>3+i*.25),weights=cells.map(x=>wear(x,x+.25,z,z+10))
    return cells.reduce((sum,x,i)=>sum+x*weights[i],0)/weights.reduce((a,b)=>a+b,0)
  })
  assert.ok(Math.max(...middle)-Math.min(...middle)>.15,middle.join(' '))
})

test('snow stays between the two directions of a narrow street, and people tread a path beyond each kerb',()=>{
  const street=row(4,0,2,1,50,320,320),wear=snowed(street),tread=snowed(street,1)
  const across=Array.from({length:16},(_,i)=>wear(i*.25-2,i*.25-1.75))
  assert.ok(Math.min(...across)<.55*Math.max(...across),across.map(v=>v.toFixed()).join(' '))
  assert.equal(tread(0,.25,0,.25),0)
  for(const side of [-1,1]){
    assert.ok(tread(side*4.5,side*4.5+.25,0,.25)>150)
    assert.ok(tread(side*3.25,side*3.25+.25,0,.25)<30)
  }
})

test('snow keeps clear tracks on a street with few cars too',()=>{
  const at={x:90,z:70}
  const deepest=(winter:boolean)=>{
    const tiles=new Map([['0_0',tile({streets:[row(0,0,2,1,50,320,320)]})]])
    for(let i=0;i<100&&!wheelTracks(tiles,at,winter);i++){}
    const middle=rutDepth*256*512
    return Math.max(...ruts.image.data!.slice(middle,middle+rutDepth*512).filter((_,i)=>i%rutDepth===0))
  }
  assert.ok(deepest(false)<70)
  assert.ok(deepest(true)>110)
})

test('winter paths reach crossings, platform ends and doors that arrive after the street',()=>{
  const t=tile({streets:[],props:[['zebra',70,0,70,0,8,'crossing']]},6),tiles=new Map([[t.key,t]]),at={x:90,z:70}
  const entrances=new WeakMap<Tile,{x:number;z:number;nx:number;nz:number}[]>()
  const walks:NonNullable<Parameters<typeof wheelTracks>[4]>={entrances,fronts:new WeakMap(),stops:[
    {d:{side:1,width:3.3,points:[[80,0,74,1,0],[100,0,74,1,0]]}}
  ]}
  const draw=(winter:boolean)=>{
    for(let i=0;i<100;i++)if(wheelTracks(tiles,at,winter,undefined,walks))return
    assert.fail('wear map did not finish')
  }
  const path=(x:number,z:number)=>ruts.image.data![rutDepth*((256+4*(z-at.z))*512+256+4*(x-at.x))+1]
  draw(true)
  assert.ok(path(70,65)>125&&path(70,75)>125)
  assert.equal(path(70,70),0)
  assert.ok(path(78,77)>125&&path(102,77)>125)
  assert.equal(path(90,77),0)
  assert.equal(path(90,65),0)
  for(let x=85;x<95;x++)t.ground[68*t.dim+x+1]=7
  entrances.set(t,[{x:90,z:64,nx:0,nz:1}])
  draw(true)
  assert.ok(path(90,65)>125)
  assert.equal(path(90,69),0)
  walks.fronts.set(t,[{wall:[80,83,100,83],entries:[10]}])
  draw(true)
  assert.ok(path(81,85)>120&&path(90,84)>135&&path(99,85)>120)
  assert.equal(path(90,82),0)
  draw(false)
  assert.equal(path(90,65)+path(78,77),0)
})

test('turns fade at a crossing while the main tyre paths pass through',()=>{
  const at={x:90,z:70},tiles=new Map<string,Tile>()
  const depth=(x:number,z:number)=>ruts.image.data![rutDepth*((256+4*(z-at.z))*512+Math.floor(256+4*(x-at.x)))]
  const along=row(4,0,2,1,50,320,320)
  const across=[6,0,2,1,50,0,[4000,7000,320,320,10000,0,0,0]]
  const mark=(...streets:unknown[])=>{
    tiles.set('0_0',tile({streets}))
    finishTracks(tiles,at)
  }
  mark(along)
  const straight=depth(87.62,70)
  assert.ok(depth(87.62,20)<depth(87.62,23)&&depth(87.62,23)<straight)
  mark(row(2,0,2,1,50,320,320))
  assert.ok(depth(87.62,70)<straight*.7)
  mark(across)
  const main=depth(90,71)
  assert.ok(main>0)
  mark(along,across)
  assert.equal(depth(90,71),main)
  assert.ok(depth(87.62,70)<straight*.25)
})

test('streets outside the rut window are skipped without changing marks inside it',()=>{
  const at={x:90,z:70},tiles=new Map<string,Tile>()
  const near=row(4,0,2,1,50,320,320)
  const far=[6,0,2,1,50,0,[1000,1000,320,320,0,4000,0,0]]
  tiles.set('0_0',tile({streets:[near]}))
  finishTracks(tiles,at)
  const expected=new Uint8Array(ruts.image.data!)
  tiles.set('0_0',tile({streets:[near,far]}))
  tiles.set('1_0',{...tile({streets:[far]}),key:'1_0',i:1,x:192})
  finishTracks(tiles,at)
  assert.deepEqual(ruts.image.data,expected)
})

test('iron covers stay on asphalt and saw cuts follow the concrete bed',()=>{
  const road=(flags:number)=>({streets:[row(2,flags,2,1,30,320,320)]})
  const cast=(id:number,flags=0)=>points(tile(road(flags),id),0,'crosswalks')
  assert.ok(cast(7).some(([x])=>Math.abs(x-90)>1))
  assert.ok(cast(25).some(([x])=>Math.abs(x-90)<.5))
  assert.equal(cast(1).length,0)
  assert.equal(cast(7,32).length,0)
})

test('surveyed parking kerbs rise on the pavement side and stop at the bay ends',()=>{
  const value=tile({kerbRuns:[[2000,4000,11,150,0,0,150,0,0],[9000,9000,11,800,0,-12]]})
  for(const level of [0,1]){
    const kerb=points(value,level,'street furniture')
    assert.ok(kerb.some(([,y,z])=>Math.abs(y-3.31)<.001&&z>40.19))
    assert.ok(kerb.every(([x,,z])=>x>=20&&x<=23&&z>39.97&&z<40.24))
  }
  assert.equal(points(value,2,'street furniture').length,0)
})

test('the line between the cycle lane and the carriageway is paint, with no raised stone',()=>{
  const value=tile({cycleDashes:[[2000,4000,0,100,0,0]]})
  assert.equal(points(value,0,'street furniture').length,0)
  const paint=points(value,0,'crosswalks')
  assert.ok(paint.length&&paint.every(([x,y,z])=>x>=20&&x<=21&&Math.abs(y-3.224)<.001&&Math.abs(z-40)<.051))
})
