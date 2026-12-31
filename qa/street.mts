/** One minute on foot in a street of the real city, heard with the eyes shut and without a browser:
 * node qa/street.mjs STAGE OUT [names...] [--web OLD] [--only steps,road,...] [--seconds N] [--others] [--count]
 * It writes a wav for each scene. --count makes no sound: it lists how often each voice begins in ten minutes, and how many are there at once.
 * --others leaves out your own shoes. Who walks and drives here is made up, but always the same. The ears and the houses are those of the game. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import type {Fixture} from '../web/scene/ears/fixtures.js'
import {level,open,play,weighted} from './arrival.mjs'
import {wav} from './replay.mjs'

const RATE=48000,HZ=30,PACE=1.3,STRIDE=.68
interface Scene {route:string;stop:string;hour:number;season:string;weather:string;/** How wet the street is, how hard it rains, and how much snow lies. */wet?:number;fall?:number;lying?:number;
  /** How many walk, drive and cycle within some 90, 220 and 150 m. */people:number;cars:number;cycles:number;city:number;wind?:number;watery?:number;/** The ears stand still. */rests?:boolean}
/** Streets for the ears only. The game itself knows none of them. */
export const scenes:Record<string,Scene>={
  evening:{route:'3-1',stop:'Iso Roobertinkatu',hour:19.2,season:'autumn',weather:'clouds',wet:.75,people:16,cars:3,cycles:2,city:.5,wind:.25},
  rain:{route:'3-1',stop:'Iso Roobertinkatu',hour:20.5,season:'autumn',weather:'rain',wet:1,fall:.5,people:10,cars:5,cycles:1,city:.45,wind:.3},
  noon:{route:'3-1',stop:'Iso Roobertinkatu',hour:12.5,season:'summer',weather:'clear',people:24,cars:6,cycles:3,city:.6,wind:.2},
  night:{route:'3-1',stop:'Iso Roobertinkatu',hour:2.2,season:'autumn',weather:'clouds',wet:.5,people:1,cars:0,cycles:0,city:.12,wind:.1},
  snow:{route:'3-1',stop:'Iso Roobertinkatu',hour:16.5,season:'winter',weather:'snow',lying:1,fall:.4,people:12,cars:4,cycles:0,city:.45,wind:.15},
  dawn:{route:'2-1',stop:'Auroran sairaala',hour:5.6,season:'summer',weather:'clear',people:2,cars:1,cycles:1,city:.2,wind:.1},
}
type World=Awaited<ReturnType<typeof open>>
const seeded=(seed:number)=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}

/** The steps of one scene, as the game would tell the sound. */
export function walk(world:World,fronts:unknown,{route:key,stop,hour,season,weather,wet=0,fall=0,lying=0,people,cars,cycles,city,wind=.12,watery=0,rests}:Scene,hears:(sound:Placed)=>boolean=()=>true,shod=true){
  const {createEars,tiles,active,around,route:lineOf,surface}=world,route=lineOf(key),at=route.stops.find(({name})=>name===stop)
  if(!at)throw Error('No stop '+stop)
  const side=at.side??1,start=at.s-60,random=seeded(77),between=(a:number,b:number)=>a+(b-a)*random(),here=route.pose(at.s,0),eye={x:0,y:0,z:0},elements=new Array<number>(16).fill(0)
  around(here.x,here.z)
  const life={roadUsers:[] as object[],people:[] as object[],wildlife:{visible:[] as object[]},lights:{rows:[]}}
  const walkers=Array.from({length:people},(_,i)=>({id:101+i*7,s:between(-90,90),off:(random()<.6?1:-1)*between(4.6,6.6),pace:(random()<.5?-1:1)*between(1.05,1.6)}))
  const drivers=Array.from({length:cars},(_,i)=>({id:900+i*11,s:between(-220,220),pace:i%2?-8:7.4,type:i%5===4?'van':'car'}))
  const riders=Array.from({length:cycles},(_,i)=>({id:1300+i*7,s:between(-150,150),pace:i%2?-4.6:5.2}))
  // The houses here have no trim, so pipes, poles and shop signs hang where the walls beside the street are.
  const hung:Fixture[]=[]
  for(let s=-20;s<160;s+=9.5)for(const w of [-1,1])for(let off=5;off<16;off+=.5){
    const p=route.pose(start+s,w*off),row=active.get(Math.floor(p.x/192)+'_'+Math.floor(p.z/192)),top=row?.house.userData.skyline[Math.floor((p.z-Math.floor(p.z/192)*192)/4)*48+Math.floor((p.x-Math.floor(p.x/192)*192)/4)]??-Infinity
    if(top<p.y+3)continue
    const n=Math.round(s/9.5)*2+(w>0?1:0)
    hung.push(n%3===0?{kind:'pipe',x:p.x,y:p.y+.1,z:p.z}:n%5===1?{kind:'sign',x:p.x,y:p.y+3.1,z:p.z}:{kind:'pole',x:p.x,y:p.y+4.2,z:p.z,flies:n%7===2})
    break
  }
  const gullies=[...tiles.values()].flatMap(({props})=>props.flatMap(([name,x,y,z]):Fixture[]=>name==='gully'?[{kind:'drain',x,y,z}]:[]))
  hung.push(...gullies.filter(({x,z})=>Math.hypot(x-here.x,z-here.z)<150))
  const ears=createEars({city:{active,horizon:null,ground:{tiles,surface}},fleet:{visible:[],player:null},life,stops:[],fronts,fixtures:()=>hung} as unknown as Parameters<typeof createEars>[0])
  const wrap=(v:number,half:number)=>((v+half)%(2*half)+2*half)%(2*half)-half
  let foot:-1|1=1,strides=0
  return (t:number):SoundFrame=>{
    const own=rests?60:PACE*t%150,p=route.pose(start+own,side*4),{tx,tz}=p
    Object.assign(eye,{x:p.x,y:(surface(p.x,p.z).y||p.y)+1.65,z:p.z})
    elements.splice(0,16,-tz,0,tx,0,0,1,0,0,-tx,0,-tz,0,eye.x,eye.y,eye.z,1)
    const place=(s:number,off:number,pace:number,half:number)=>{const along=wrap(s+pace*t-own,half),q=route.pose(start+own+along,off);return {x:q.x,y:surface(q.x,q.z).y||q.y,z:q.z,yaw:Math.atan2(-q.tx,-q.tz)+(pace<0?Math.PI:0),speed:Math.abs(pace)}}
    life.people=walkers.map(({id,s,off,pace})=>({id,pose:'walk',...place(s,off,pace,90)}))
    life.roadUsers=[...drivers.map(({id,s,pace,type})=>({id,kind:'car',type,...place(s,side*(pace>0?1.7:-1.7),pace,220)})),...riders.map(({id,s,pace})=>({id,kind:'cycle',type:'cycle',...place(s,side*(pace>0?2.7:-2.7),pace,150)}))]
    const steps=Math.floor(own/STRIDE),lands=!rests&&steps!==strides
    strides=steps
    if(lands)foot=foot>0?-1:1
    const place0={dt:1/HZ,view:'walk' as const,weather:weather as NonNullable<SoundFrame['weather']>,hour,season,fall,wind,doors:0}
    const heard=ears.listen({...place0,wet,lying,game:{walking:true,clock:hour*3600+t},camera:{matrixWorld:{elements}},density:city,watery,below:0,hall:false} as unknown as Parameters<typeof ears.listen>[0])
    return {...place0,...heard,placed:heard.placed?.filter(hears),time:t,lying,wet,city,footfall:lands&&shod?foot:0}
  }
}
const nameOf=({kind,type}:Placed)=>type&&kind!=='steps'?`${kind} ${type}`:kind

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),flag=(name:string)=>{const at=args.indexOf('--'+name);return at>=0&&!!args.splice(at,1)},count=flag('count'),others=flag('others'),take=(name:string)=>{const at=args.indexOf('--'+name);return at<0?undefined:args.splice(at,2)[1]}
  const web=take('web')??'web',only=take('only')?.split(','),seconds=Number(take('seconds')??(count?600:60)),[stage,to='',...names]=args
  const world=await open(stage,web),fronts:unknown=JSON.parse(readFileSync(stage+'/city/fronts.json','utf8'))
  if(!count)mkdirSync(to,{recursive:true})
  for(const name of names.length?names:Object.keys(scenes)){
    const step=walk(world,fronts,scenes[name],only?sound=>only.includes(sound.kind)||only.includes(sound.type??''):undefined,!others)
    if(count){
      const seen=new Map<number,number>(),begins:Record<string,number>={},lasted:Record<string,number>={}
      let many=0,most=0
      for(let i=0;i<seconds*HZ;i++){
        const {placed=[]}=step(i/HZ)
        for(const sound of placed){
          const voice=nameOf(sound)
          if((seen.get(sound.id)??-99)<i-HZ)begins[voice]=(begins[voice]??0)+1
          seen.set(sound.id,i)
          lasted[voice]=(lasted[voice]??0)+1/HZ
        }
        many+=placed.length
        most=Math.max(most,placed.length)
      }
      console.log(`${name}: ${(many/seconds/HZ).toFixed(1)} at once, ${most} at most`)
      for(const [voice,n] of Object.entries(begins).sort((a,b)=>b[1]-a[1]))console.log(' ',voice.padEnd(16),String(n).padStart(5),`${(lasted[voice]/seconds).toFixed(2)} of them at a time`)
      continue
    }
    const {out}=play(world,seconds,step)
    writeFileSync(`${to}/${name}.wav`,wav(out))
    const mono=Float32Array.from({length:out.length/2},(_,i)=>(out[2*i]+out[2*i+1])/2)
    console.log(name.padEnd(9),'dB(A)',level(weighted(mono),2*RATE).toFixed(1),'peak',out.reduce((m,v)=>Math.max(m,Math.abs(v)),0).toFixed(2))
  }
}
