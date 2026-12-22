import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import type {Surface} from '../web/core/spatial.js'
import {clearing,crosses,crown,plot,reach,type Land,type Way} from '../web/hetki/clearing.js'
import {createHetki} from '../web/hetki/index.js'
import {lawns,programme} from '../web/hetki/popups.js'

type Pair=[number,number]
interface Site {x:number;z:number;base:number;kinds:string;heights:number[];plants:[number,number,number][];props:Pair[];ways:Way[];buildings:Pair[][]}
// The real ground around every lawn, cut from the published city by qa/lawn_fixture.mjs.
const {half,grid,legend,sites}=JSON.parse(readFileSync('tooling/tests/fixtures/lawns.json','utf8')) as {half:number;grid:number;legend:string[];sites:Site[]}
const side=2*half+1,posts=2*half/grid+1

function land(site:Site){
  const kinds=[...site.kinds.matchAll(/(\d+)(\D)/g)].flatMap(([,n,c])=>Array<number>(+n).fill(c.charCodeAt(0)-97))
  assert.equal(kinds.length,side*side)
  assert.equal(site.heights.length,posts*posts)
  const surface=(x:number,z:number):Surface=>{
    const i=Math.round(x-site.x+half),k=Math.round(z-site.z+half)
    if(i<0||k<0||i>=side||k>=side)return {x,z,y:0,tile:'t',kind:'water',blocked:true}
    const name=legend[kinds[k*side+i]],blocked=name.startsWith('!')
    const a=Math.min(posts-2,Math.floor(i/grid)),b=Math.min(posts-2,Math.floor(k/grid)),u=i/grid-a,v=k/grid-b
    const h=(m:number,n:number)=>site.heights[n*posts+m]
    const y=(h(a,b)*(1-u)+h(a+1,b)*u)*(1-v)+(h(a,b+1)*(1-u)+h(a+1,b+1)*u)*v
    return {x,z,y:(site.base+y)/100,tile:'t',kind:blocked?name.slice(1):name,blocked}
  }
  const tile={
    plants:site.plants.map(([x,z,h],n):[number,number,number,number,string,number]=>[site.x+x/100,0,site.z+z/100,h/100,'birch',n]),
    props:site.props.map(([x,z],n):[string,number,number,number,number,number,string]=>['bench',site.x+x/100,0,site.z+z/100,0,1,'p'+n])
  }
  const ways=site.ways.map(([a,b,c,d]):Way=>[site.x+a/100,site.z+b/100,site.x+c/100,site.z+d/100])
  // One tile stands in for the four that can meet here.
  let first=''
  const ground:Land={surface,tiles:{get:key=>{first||=key;return key===first?tile:undefined}}}
  return {ground,tile,ways}
}
function settle(ground:Land,ways:readonly Way[],x:number,z:number){
  const steps=clearing(ground,()=>ways,x,z)
  for(let n=0;n<200;n++){const step=steps.next();if(step.done)return step.value}
  throw Error('The search never ends')
}
const inside=(x:number,z:number,ring:Pair[])=>ring.reduce((odd,[a,b],i)=>{
  const [c,d]=ring[(i||ring.length)-1]
  return b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a?!odd:odd
},false)
/** Everything in the way of an event at one spot, worked out without the search. */
function faults(site:Site,{ground,tile,ways}:ReturnType<typeof land>,x:number,z:number){
  const found=new Set<string>(),y=ground.surface(x,z).y
  for(let i=-plot.side;i<=plot.side;i++)for(let k=-plot.back;k<=plot.front;k++){
    const p=ground.surface(x+i,z+k)
    if(p.blocked||p.kind!=='meadow')found.add(p.kind)
    if(Math.abs(p.y-y)>.61)found.add('slope')
    if(site.buildings.some(r=>inside((x+i-site.x)*100,(z+k-site.z)*100,r)))found.add('building')
  }
  const near=(u:number,v:number)=>Math.abs(u-x)<plot.side&&v-z>-plot.back&&v-z<plot.front
  if(tile.plants.some(p=>near(p[0],p[2])))found.add('tree')
  if(tile.props.some(p=>near(p[1],p[3])))found.add('furniture')
  for(const [a,b,c,d] of ways)for(let n=0;n<=40;n++)if(near(a+(c-a)*n/40,b+(d-b)*n/40))found.add('walking route')
  return [...found]
}

test('every event lawn puts its event on clear ground, or skips it',t=>{
  assert.deepEqual(sites.map(s=>[s.x,s.z]),lawns.map(l=>[...l]),'run qa/lawn_fixture.mjs after changing a lawn')
  const before:string[]=[],skipped:string[]=[]
  for(const site of sites){
    const here=land(site),name=`${site.x} ${site.z}`
    if(faults(site,here,site.x,site.z).length)before.push(name)
    const spot=settle(here.ground,here.ways,site.x,site.z)
    if(!spot){skipped.push(name);continue}
    assert.deepEqual(faults(site,here,spot.x,spot.z),[],name)
    assert.ok(Math.hypot(spot.x-site.x,spot.z-site.z)<=reach)
    assert.equal(spot.y,here.ground.surface(spot.x,spot.z).y)
  }
  // Trees or a walking route used to stand in the middle of these.
  for(const name of ['-306 -1332','624 -1680','1842 -3114','7134 -4572','3492 -1434'])assert.ok(before.includes(name),name)
  // Woodland, with no gap wide enough.
  assert.deepEqual(skipped,['624 -1680'])
  t.diagnostic('not clear in the middle: '+before.join(', '))
})

const meadow=(kind=(_x:number,_z:number)=>'meadow'):Land=>({surface:(x,z)=>({x,z,y:4,tile:'t',kind:kind(x,z),blocked:false})})
test('the search avoids each kind of obstacle and takes the nearest clear spot',()=>{
  assert.deepEqual(settle(meadow(),[],0,0),{x:0,y:4,z:0})
  for(const kind of ['water','asphalt','tracks','cycle','platform']){
    const spot=settle(meadow(x=>x>3?kind:'meadow'),[],0,0)
    assert.deepEqual(spot,{x:-4,y:4,z:0},kind)
    assert.equal(settle(meadow(()=>kind),[],0,0),null)
  }
  const wall:Land={surface:(x,z)=>({x,z,y:4,tile:'t',kind:'meadow',blocked:x>3})}
  assert.equal(settle(wall,[],0,0)?.x,-4)
  const way:Way=[-80,0,80,0],moved=settle(meadow(),[way],0,0)!
  assert.ok(!crosses(way,moved.x,moved.z)&&Math.hypot(moved.x,moved.z)<=9)
  const tree=(height:number):Land=>({...meadow(),tiles:{get:key=>key==='0_0'?{plants:[[1,4,1,height,'birch',1]],props:[]}:undefined}})
  assert.deepEqual(settle(tree(.6),[],0,0),{x:0,y:4,z:0},'grass may stay')
  const clear=settle(tree(9),[],0,0)!
  assert.ok(Math.abs(clear.x-1)>=plot.side+crown(9)||clear.z-1>=plot.back+crown(9)||1-clear.z>=plot.front+crown(9))
})
test('an event waits for the ground and the walking routes, then keeps its spot',t=>{
  let missing=true,ways:readonly Way[]|undefined
  const ground:Land={surface:(x,z)=>({x,z,y:4,tile:'t',kind:'meadow',blocked:false,missing})}
  const seed=0,i=lawns.findIndex((_,n)=>programme(n,21,seed)==='rave'),[x,z]=lawns[i]
  const h=createHetki({paths:{platforms:[]},routes:{},ground,visitSeed:seed,ways:()=>ways})
  t.after(()=>h.dispose())
  const update=()=>{h.update({season:'summer',hour:21,time:21*3600},{x,y:6,z:z+14});return h.rave}
  assert.equal(update(),undefined)
  missing=false
  assert.equal(update(),undefined)
  ways=[[x-90,z,x+90,z]]
  let rave=update()
  for(let n=0;n<60&&!rave;n++)rave=update()
  assert.ok(rave&&!crosses(ways[0],rave.x,rave.z))
  ways=[]
  assert.deepEqual(update(),rave)
})
