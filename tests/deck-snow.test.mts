import test from 'node:test'
import assert from 'node:assert/strict'
import {ruts,rutDepth,rutSide} from '../web/render/ruts.js'
import {wheelTracks} from '../web/town/ground/ruts.js'
import {Levels,type LevelPaths,type Tile} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {layBanks,railMap} from '../web/life/winter/banks.js'

const DECK=32,ONEWAY=2
type Streets=unknown[][]
function tile(streets:Streets):Tile{
  return {version:1,i:0,k:0,edgePixels:null,buildings:[],plants:[],key:'0_0',x:0,z:0,dim:194,factor:1,
    h:new Int16Array(193**2).fill(300),ground:new Uint8Array(194**2).fill(7),
    blocked:new Uint8Array(4657),walls:[],rails:[],props:[],streets}
}
/** A street that runs south at x = 90 with its kerbs 3.2 m to either side, from one z to another. */
const south=(from:number,to:number,flags=0,y?:number)=>
  [4,flags,2,1,50,(from-20)*10,[9000,from*100,320,320,0,(to-from)*100,0,0],[],[],[],...y===undefined?[]:[[y*100,y*100]]]
const at={x:90,z:70}
/** A deck with a road 6.4 m wide and a pavement on either side, from z = 60. */
const crossing=(y:number,to=110)=>{
  const corners:[number,number][]=[[85,60],[95,60],[95,to],[85,to]]
  const face=(id:number,a:number,b:number)=>[id,'survey',[a,y,60,b,y,60,b,y,to,a,y,60,b,y,to,a,y,to]]
  return {way:'over',axis:[90,60,0,1,to-60,y,y,0],outline:corners,meshLevels:true,faces:[face(7,86.8,93.2),face(19,85,86.8),face(19,93.2,95)],rim:[[85,y,60,1],[85,y,to,1]]}
}
const levelsOf=(paths:{crossings?:ReturnType<typeof crossing>[];bridges?:LevelPaths['bridges']})=>new Levels({bridges:[],platforms:[],...paths},section)
function map(streets:Streets,y:number,levels?:Levels,here=at){
  const tiles=new Map([['0_0',tile(streets)]])
  for(let i=0;i<400;i++)if(wheelTracks(tiles,{...here,y},true,undefined,undefined,levels)){
    const data=new Uint8Array(ruts.image.data!)
    return (x:number,z:number,channel=0)=>data[rutDepth*(Math.floor((z-here.z+64)*4)*rutSide+Math.floor((x-here.x+64)*4))+channel]
  }
  assert.fail('the map did not finish')
}

test('the tracks of a street run on over a deck, as if the joint were not there',()=>{
  const whole=map([south(20,120)],20),split=map([south(20,60),south(60,120,DECK,3)],20,levelsOf({crossings:[crossing(3)]}))
  let worn=0
  for(let z=30;z<100;z+=.25)for(let x=84;x<96;x+=.25)for(const channel of [0,1]){
    const a=whole(x,z,channel)
    if(a>100)worn++
    assert.ok(Math.abs(split(x,z,channel)-a)<3,`${split(x,z,channel)} is not ${a} at ${x}, ${z}`)
  }
  assert.ok(worn>1000)
})

test('the map holds the deck for an eye above it, and the street without snow for an eye below',()=>{
  const across=[4,0,2,1,50,0,[2000,8500,320,320,13000,0,0,0]],levels=levelsOf({crossings:[crossing(9)]})
  const streets=[south(20,60,DECK,9),south(60,120,DECK,9),across]
  const above=map(streets,20,levels),below=map(streets,5,levels)
  const wheels=(read:typeof above,z:number)=>Math.max(...Array.from({length:12},(_,i)=>read(87+i*.5,z)))
  assert.ok(wheels(above,75)>120,'tracks on the deck')
  for(let x=86;x<94;x+=.5)assert.ok(above(x,75)<255||above(x,75,1)<255)
  for(let z=62;z<108;z+=4)for(let x=86;x<94;x++)assert.deepEqual([below(x,z),below(x,z,1)],[255,255],'a roof lies over it')
  // Beside the deck the street below keeps its own tracks for either eye.
  for(const read of [above,below])assert.ok(Math.max(...Array.from({length:24},(_,i)=>read(110,81.6+i*.25)))>120)
})

test('a bridge of the tram line takes over the lanes of the street that reaches it',()=>{
  const bridge:LevelPaths['bridges'][number]={way:'b',kind:'granite',a:0,b:60,left:12,right:12,points:Array.from({length:7},(_,i)=>[90,3,60+10*i,0,1])}
  const read=map([south(20,63)],20,levelsOf({bridges:[bridge]}))
  const line=(z:number)=>Array.from({length:80},(_,i)=>read(80+i*.25,z))
  for(let z=40;z<112;z+=.5)assert.ok(line(z).filter(v=>v>110).length>=4,`no wheel tracks at ${z}`)
  // Follow the deepest track on the right across the joint. It never jumps.
  let x=line(50).reduce((best,v,i,all)=>i>40&&v>all[best]?i:best,41)
  for(let z=50;z<100;z+=.25){
    const now=line(z),next=[-1,0,1].map(d=>x+d).reduce((a,b)=>now[b]>now[a]?b:a)
    assert.ok(now[next]>70,`the track breaks off at ${z}`)
    x=next
  }
})

test('where a street loses a lane, the worn lane runs on without a break',()=>{
  const part=(from:number,to:number,count:number,half:number)=>[5,ONEWAY,count,count,50,(from-20)*10,[9000,from*100,half,half,0,(to-from)*100,0,0]]
  const read=map([part(20,70,3,540),part(70,120,2,360)],20)
  const wear=(z:number)=>{
    let sum=0
    for(let x=80;x<90;x+=.25)sum=Math.max(sum,Math.min(...[0,.25,.5].map(d=>read(x+d,z))))
    return sum
  }
  for(let z=40;z<100;z++)assert.ok(Math.abs(wear(z)-wear(z+1))<40&&wear(z)>50,`${wear(z)} then ${wear(z+1)} at ${z}`)
})

test('a plough leaves banks along the kerb of a deck and none on the ground below',()=>{
  const levels=levelsOf({crossings:[crossing(9,185)]}),raised=(x:number,z:number,y:number)=>levels.at(x,z,y)??levels.secondary(x,z,y)
  const t=tile([south(20,60),south(60,185,DECK,9)])
  // The street below runs west to east in front of a pavement.
  for(let k=0;k<192;k++)for(let i=0;i<192;i++)t.ground[(k+1)*194+i+1]=k>=80&&k<88?7:6
  const heaps=layBanks(t,railMap({}),raised),over=(h:{x:number;z:number})=>h.x>85&&h.x<95&&h.z>60&&h.z<185
  assert.ok(heaps.some(h=>!over(h)))
  const deck=heaps.filter(over)
  assert.ok(deck.length>8)
  for(const h of deck){
    assert.ok(h.y>8.6,'no bank below the deck')
    assert.ok(Math.abs(Math.abs(h.x-90)-3.5)<.2,'beside the kerb')
  }
})
