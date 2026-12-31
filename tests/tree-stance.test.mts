import test from 'node:test'
import assert from 'node:assert/strict'
import {stance} from '../web/town/flora/stance.js'
import {formOf,LIFTED,reachOf,YOUNG_ONE} from '../web/town/flora/nursery.js'
import {lostBy,shedBy} from '../web/town/flora/leaves.js'
import {readFileSync} from 'node:fs'
import {species} from '../web/town/flora/crowns.js'
import {sizeOf} from '../web/town/flora/seasons.js'
import type {Plant} from '../web/town/flora/index.js'

const FACTOR=3,DIM=192*FACTOR+2,LAWN=1,ROAD=7,PAVEMENT=6
/** A tile, painted by the metre, with a height in centimetres at each. */
function tile(paint:(x:number,z:number)=>number,high:(x:number,z:number)=>number=()=>500){
  const ground=new Uint8Array(DIM*DIM),h=new Int16Array(193*193)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++)ground[j*DIM+i]=paint((i-.5)/FACTOR,(j-.5)/FACTOR)
  for(let j=0;j<193;j++)for(let i=0;i<193;i++)h[j*193+i]=high(i,j)
  return {key:'0_0',x:0,z:0,dim:DIM,factor:FACTOR,ground,h,blocked:new Uint8Array(193*193/8+1)}
}
const street=tile((x)=>x<60?ROAD:x<70?PAVEMENT:LAWN),row=Array.from({length:20},(_,i):Plant=>[64,5,8+i*8.5,12,'linden',i*7919+3])

test('a tree along a street shows the road the side that is cut for it, and is not the one beside it',()=>{
  const out=stance(street,row)
  assert.deepEqual(stance(street,row),out,'the same ones every time')
  assert.ok(out.every(([,,,,kind])=>kind==='linden'),'only the map makes a slim one of it')
  for(const [,,,,,,,,,turn=NaN] of out){
    // The road is at -x of the tree, and here at -x of the map as well.
    assert.ok(Math.cos(turn)>.89,`turned by ${turn}`)
  }
  const forms=out.map(([,,,,kind,seed])=>formOf(kind,seed)),tall=out.map(([,,,high,,seed],i)=>sizeOf(1,high,seed)[1]/sizeOf(1,12,row[i][5])[1]),later=tall.filter(share=>share<.9)
  assert.ok(forms.every((form,i)=>!i||form!==forms[i-1]||form===YOUNG_ONE),forms.join(' '))
  assert.ok(later.length>0&&later.length<6,`${later.length} were planted later`)
  assert.ok(tall.every((share,i)=>(share<.9)===(forms[i]===YOUNG_ONE)))
  // The saw takes the low boughs and leaves the crown as wide as the map has it.
  const wide=out.map(([,,,high,,seed,,,,,more=1],i)=>more*sizeOf(1,high,seed)[0]/sizeOf(1,12,row[i][5])[0])
  assert.ok(wide.every((share,i)=>forms[i]===YOUNG_ONE?share>.65:share>.94&&share<1.12),wide.map(v=>v.toFixed(2)).join(' '))
  assert.ok(new Set(wide.map(v=>v.toFixed(2))).size>6,'some are wider than others')
  assert.ok(forms.every(form=>form===YOUNG_ONE||form>=LIFTED))
  assert.ok(new Set(out.map(([,,,,,,,east=0,south=0])=>Math.hypot(east,south).toFixed(3))).size>8,'and lean more')
})

test('trees in a park stay as they are, and at the shore they lean over the water',()=>{
  const park=tile(()=>LAWN),alone:Plant=[90,5,90,12,'maple',5]
  assert.deepEqual(stance(park,[alone])[0].slice(0,5),[90,5,90,12,'maple'])
  const shore=tile(()=>LAWN,x=>x>96?-50:200),[,,,,,,,east=0,south=0]=stance(shore,[alone])[0]
  assert.ok(east>.04&&east<.2&&Math.abs(south)<east,`${east} ${south}`)
  const pine:Plant=[90,5,90,12,'pine',5]
  assert.deepEqual(stance(shore,[pine])[0].slice(0,6),pine)
})

test('no tree reaches further than the map has cleared for it',()=>{
  const known=JSON.parse(readFileSync(new URL('../compiler/crowns.json',import.meta.url),'utf8')) as Record<string,number[]>
  // Its size by the seed that the map knows, times how far its kind reaches at each height. The young one is lower, and its crown begins lower too.
  const reach=(kind:string,high:number,seed:number,wide:number,lean:number,at:number,cleared=false)=>{
    const id=(species as readonly string[]).indexOf(kind),[w,tall]=sizeOf(id,high,seed),y=at/tall
    const row=Math.min(19,Math.floor(y*20)),most=cleared?Math.max(...known[kind].slice(Math.max(0,row-1),row+2)):Math.max(...Array.from({length:24},(_,i)=>reachOf(id,formOf(kind,seed))(y,Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12))))
    return y>1?0:w*wide*(1-1.6*Math.min(.1,lean))*most+lean*at
  }
  const shore=tile(()=>LAWN,x=>x>96?-50:200)
  for(const kind of ['linden','maple','oak','birch','street linden','street maple'])for(const [ground,x] of [[street,64],[shore,90]] as const){
    const trees=Array.from({length:40},(_,i):Plant=>[x,5,8+i*4.4,12,kind,i*7919+3])
    stance(ground,trees).forEach(([,,,high,now,seed,,east=0,south=0,,wide=1],i)=>{
      const lean=Math.hypot(east,south)
      if(kind.startsWith('street '))assert.ok(high>9.8,'at the tracks none is low')
      // No train is higher than 4.4 m above the rail. The top of a leaning tree is over the water.
      for(let at=.5;at<=6;at+=.5)assert.ok(reach(now,high,seed,wide,lean,at)<=Math.max(.5,reach(kind,12,trees[i][5],1,0,at,true))+.5,`${kind} ${i} at ${at} m`)
    })
  }
})

test('a tree that is half bare has more leaves below it, and an oak keeps its own the longest',()=>{
  const lost=(kind:number)=>Array.from({length:60},(_,i)=>lostBy(kind,i*8.5,i*3)),mean=(all:readonly number[])=>all.reduce((a,b)=>a+b)/all.length,lime=lost(1),oak=lost(3)
  assert.ok(lime.every(v=>v>=0&&v<=1))
  assert.ok(lime.filter(v=>v>.6).length>5&&lime.filter(v=>v<.4).length>15,'bare and full ones side by side')
  assert.ok(mean(oak)<mean(lime))
  const [red,green,blue]=shedBy(2,.9),[r,g]=shedBy(1,.5)
  assert.ok(red>green*3&&green>blue,'a maple ends red')
  assert.ok(r<g*1.6,'a lime stays yellow')
})
