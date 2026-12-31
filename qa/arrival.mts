/** A tram arrives at a stop of the real city, heard with the eyes shut and without a browser:
 * node qa/arrival.mjs STAGE OUT [names...] [--web OLD] [--only tram,thing,...] [--levels]
 * It writes a wav of 32 s for each place, as a computer would play it, and prints how loud every part of it is.
 * --web takes another build of the client. --levels measures each source alone at 1, 10 and 50 m. */
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {BoxGeometry,Group,Mesh} from 'three'
import type {Placed,SoundFrame} from '../web/audio/index.js'
import type {Tile} from '../web/town/ground/spatial.js'
import {wav} from './replay.mjs'

const RATE=48000,HZ=30,BLOCK=128,SIZE=192,SECONDS=32
/** When the tram rests, opens, begins to shut and leaves, in seconds, and how it drives. */
const TIMES=[15.5,16.4,21,23] as const,DRIVE=[9,1.1,1] as const
interface Scene {/** A bridge over the stop, which no stop of the city has: two walls and a deck of stone. */bridge?:boolean;/** When it rests, opens, shuts and leaves, and that somebody walks in its way then. */times?:readonly [number,number,number,number];/** Its speed, how hard it brakes and how hard it pulls. */drive?:readonly [number,number,number];seconds?:number;route:string;stop?:string;s?:number;aside?:number;/** Metres that the ears stand behind the front of the stop. */back?:number;season?:string;weather?:string;lying?:number;wet?:number;fall?:number;hour?:number;city?:number}
/** Places for the ears only. The game itself knows none of them. */
export const scenes:Record<string,Scene>={
  narrow:{route:'3-1',stop:'Iso Roobertinkatu'},
  square:{route:'10-1',stop:'Kolmikulma'},
  underpass:{route:'2-1',stop:'Auroran sairaala',bridge:true},
  park:{route:'2-1',stop:'Auroran sairaala'},
  snow:{route:'3-1',stop:'Iso Roobertinkatu',season:'winter',weather:'snow',lying:1,fall:.5},
  rain:{route:'3-1',stop:'Iso Roobertinkatu',season:'autumn',weather:'rain',wet:1,fall:.4,aside:2.9},
  // From far away to round the corner, in one piece.
  whole:{route:'5-1',stop:'Aleksanterinkatu',back:20,times:[26,26.7,30,32.6],drive:[8,1.3,1.3],seconds:46},
}

export async function open(stage:string,web:string){
  const load=<T,>(name:string)=>import(pathToFileURL(resolve(web,name)).href) as Promise<T>
  const [{Engine},{Packer},{createEars},{hydrate,localSurface},{skyline},{Route},{Trackbed},{carSpec},packet,{ownTram}]=await Promise.all([
    load<typeof import('../web/audio/engine/engine.js')>('audio/engine/engine.js'),load<typeof import('../web/audio/pack.js')>('audio/pack.js'),
    load<typeof import('../web/scene/ears/index.js')>('scene/ears/index.js'),load<typeof import('../web/town/ground/spatial.js')>('town/ground/spatial.js'),
    load<typeof import('../web/town/buildings/heights.js')>('town/buildings/heights.js'),load<typeof import('../web/core/route.js')>('core/route.js'),
    load<typeof import('../web/core/trackbed.js')>('core/trackbed.js'),load<typeof import('../web/vehicles/springs.js')>('vehicles/springs.js'),
    load<typeof import('../web/audio/engine/packet.js')>('audio/engine/packet.js'),load<typeof import('../web/audio/pack.js')>('audio/pack.js')])
  const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(`${stage}/city/${name}.rc`)).toString())
  const paths=rc('paths') as {routes:Record<string,ConstructorParameters<typeof Route>[1]>;bridges:ConstructorParameters<typeof Route>[2];platforms:unknown}
  const tiles=new Map<string,Tile>(),active=new Map<string,{tile:Tile;house:{userData:{skyline:Float32Array}}}>()
  /** The houses as the renderer would have them, without their trim. */
  function around(x:number,z:number,reach=260){
    for(let i=Math.floor((x-reach)/SIZE);i<=Math.floor((x+reach)/SIZE);i++)for(let k=Math.floor((z-reach)/SIZE);k<=Math.floor((z+reach)/SIZE);k++){
      const key=i+'_'+k
      if(tiles.has(key)||!existsSync(`${stage}/city/tiles/${key}.rc`))continue
      const tile=hydrate(rc('tiles/'+key)),pos:number[]=[],norm:number[]=[]
      for(const b of tile.buildings){
        const t=b.renderTri??b.tri
        for(let j=0;j+8<t.length;j+=9){
          const p=[0,1,2].map(n=>[t[j+n*3]*.01+tile.x+SIZE/2,t[j+n*3+1]*.01,t[j+n*3+2]*.01+tile.z+SIZE/2] as const),[a,b,c]=p
          const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],long=Math.hypot(...n)||1
          for(const q of p){pos.push(...q);norm.push(n[0]/long,n[1]/long,n[2]/long)}
        }
      }
      tiles.set(key,tile)
      active.set(key,{tile,house:{userData:{skyline:skyline(pos,norm,pos.length/3,tile.x,tile.z)}}})
    }
  }
  const route=(key:string)=>new Route(key,paths.routes[key],paths.bridges),at=(x:number,z:number)=>tiles.get(Math.floor(x/SIZE)+'_'+Math.floor(z/SIZE))
  const surface=(x:number,z:number)=>{const tile=at(x,z);return tile?localSurface(tile,x,z):{kind:'asphalt',y:0}}
  return {Engine,Packer,createEars,Trackbed,carSpec,packet,ownTram,paths,tiles,active,around,route,surface}
}
type World=Awaited<ReturnType<typeof open>>

/** What the driver does, and metres from where the tram stops. */
export function driven(t:number,[RESTS,OPENS,SHUTS,LEAVES]:Scene['times']&{}=TIMES,[PACE,BRAKE,PULL]:Scene['drive']&{}=DRIVE){
  const left=RESTS-t,braking=PACE/BRAKE
  if(left>braking)return {s:-(PACE*PACE/2/BRAKE+(left-braking)*PACE),speed:PACE,traction:.1,brake:0,doors:0}
  if(left>0)return {s:-BRAKE*left*left/2,speed:BRAKE*left,traction:0,brake:.7,doors:0}
  const gone=t-LEAVES
  if(gone<0)return {s:0,speed:0,traction:0,brake:1,doors:Math.max(0,Math.min(1,(t-OPENS)/1.4,1-(t-SHUTS)/1.4))}
  const up=Math.min(gone,PACE/PULL)
  return {s:PULL*up*up/2+(gone-up)*PACE,speed:PULL*up,traction:gone<PACE/PULL?.8:.1,brake:0,doors:0}
}
/** The engine turns down what the browser's own head makes louder. */
const TURN=.7
/** Turns a place to its side by delay and shade, in the way of the thread on a phone. The browser has a measured head for that. */
class Head{
  private readonly line=new Float32Array(BLOCK+64)
  private pan=0
  private back=0
  private near=0
  private far=0
  run(x:Float32Array,left:Float32Array,right:Float32Array,sx:number,sz:number){
    const flat=Math.hypot(sx,sz)+.15,{line}=this,k=1-Math.exp(-BLOCK/RATE/.04)
    this.pan+=(sx/flat-this.pan)*k
    this.back+=(Math.max(0,-sz/flat)-this.back)*k
    line.copyWithin(0,BLOCK)
    line.set(x,64)
    const p=Math.abs(this.pan),late=.0875/343*RATE*(Math.asin(Math.min(1,p))+p),n=Math.floor(late),u=late-n
    const low=(hz:number)=>1-Math.exp(-2*Math.PI*hz/RATE),bright=16e3-10e3*this.back,a=low(bright),b=low(Math.max(1400,bright*(1-.88*p)))
    const [close,away]=this.pan>0?[right,left]:[left,right]
    for(let i=0;i<BLOCK;i++){
      this.near+=a*(x[i]-this.near)
      this.far+=b*(line[64+i-n]*(1-u)+line[63+i-n]*u-this.far)
      close[i]+=(.72+.28*p)/TURN*this.near
      away[i]+=.72*(1-.62*p)/TURN*this.far
    }
  }
}
/** Plays steps through the engine as a computer does. */
export function play({Engine,Packer,packet:{S,VOICE,VOICE_AT}}:World,seconds:number,step:(t:number)=>SoundFrame){
  const engine=new Engine(RATE,false),packer=new Packer(16),heads=engine.straight.map(()=>new Head()),n=Math.floor(seconds*RATE/BLOCK),out=new Float32Array(n*BLOCK*2),volume=new Float32Array(n)
  const left=new Float32Array(BLOCK),right=new Float32Array(BLOCK)
  let steps=0,row=new Float32Array(0)
  for(let b=0;b<n;b++){
    for(;steps/HZ<=b*BLOCK/RATE;steps++)engine.take(row=packer.pack(step(steps/HZ)) as Float32Array<ArrayBuffer>)
    engine.render()
    left.set(engine.left)
    right.set(engine.right)
    for(const [i,x] of engine.straight.entries())heads[i].run(x,left,right,row[VOICE_AT+i*VOICE+S.x],row[VOICE_AT+i*VOICE+S.z])
    for(let i=0;i<BLOCK;i++){out[(b*BLOCK+i)*2]=left[i];out[(b*BLOCK+i)*2+1]=right[i]}
    volume[b]=engine['volume']
  }
  return {out,volume}
}
/** The curve of an ear, dB(A). */
export function weighted(x:Float32Array){
  const out=Float64Array.from(x),high=(hz:number)=>{const a=Math.exp(-2*Math.PI*hz/RATE);let y=0,before=0;for(let i=0;i<out.length;i++){const v=out[i];y=a*(y+v-before);before=v;out[i]=y}}
  const low=(hz:number)=>{const k=1-Math.exp(-2*Math.PI*hz/RATE);let y=0;for(let i=0;i<out.length;i++)out[i]=y+=k*(out[i]-y)}
  for(const hz of [20.6,20.6,107.7,737.9])high(hz)
  for(const hz of [12194,12194])low(hz)
  return out.map(v=>v*1.259)
}
/** Loudness in dB of what stands in `x`, where 100 fills the scale. */
export const level=(x:ArrayLike<number>,a=0,b=x.length)=>{let sum=0;for(let i=Math.round(a);i<b;i++)sum+=x[i]**2;return 100+10*Math.log10(sum/Math.max(1,b-a)+1e-14)}

/** The frames of an arrival: what the ears of the game find in each step. */
export function arrive(world:World,{route:key,stop,s,aside=4,season='summer',weather='clouds',lying=0,wet=0,hour=13,city=.5,fall=0,bridge,times=TIMES,drive=DRIVE,back=0}:Scene,hears:(sound:Placed)=>boolean=()=>true){
  const {createEars,Trackbed,carSpec,tiles,active,around,route:lineOf,surface}=world,route=lineOf(key),place=s??route.stops.find(({name})=>name===stop)?.s
  if(place===undefined)throw Error('No stop '+stop)
  const side=route.stops.find(({name})=>name===stop)?.side??1,rest=place-12,here=route.pose(place-4-back,side*aside)
  around(here.x,here.z)
  const ground=surface(here.x,here.z).y||here.y,eye={x:here.x,y:ground+1.65,z:here.z},{tx,tz}=here
  const stations:Group[]=[]
  // The scene before may have built one here.
  for(const tile of tiles.values())tile.buildings=tile.buildings.filter(({id})=>!String(id).startsWith('wall '))
  if(bridge){
    const p=route.pose(place-4),yaw=Math.atan2(p.tx,p.tz),deck=new Mesh(new BoxGeometry(17,1.2,26)),group=new Group()
    deck.position.set(p.x,p.y+5.2,p.z)
    deck.rotation.y=yaw
    deck.geometry.computeBoundingSphere()
    group.add(deck)
    group.updateMatrixWorld(true)
    stations.push(group)
    const at=(along:number,off:number)=>{const q=route.pose(place-4+along,off);return [q.x,q.z] as [number,number]},tile=tiles.get(Math.floor(p.x/SIZE)+'_'+Math.floor(p.z/SIZE))
    for(const off of [-8.5,7.5])tile?.buildings.push({id:'wall '+off,base:p.y,top:p.y+5.8,rings:[[[at(-13,off),at(13,off),at(13,off+1),at(-13,off+1)]]],tri:new Int32Array(0)})
  }
  // They look across the track.
  const ax=side>0?tz:-tz,az=side>0?-tx:tx,elements=[-az,0,ax,0,0,1,0,0,-ax,0,-az,0,eye.x,eye.y,eye.z,1]
  const spec=carSpec([8.2,11.2,8.2],[10.3,4.1,-4.1,-10.3],{axle:.87}),entry={uid:'t1',s:0,speed:0,doors:0,flip:false}
  const seen={entry,stock:'x54',train:{route,springs:{car:{spec}},sections:[{length:27}]},dist:0},life={roadUsers:[] as object[],people:[] as object[],wildlife:{visible:[] as object[]},
    lights:{rows:[{walk:'stop',signals:{walks:[spot(route.pose(place+7,side*3.4))]}}]}}
  function spot({x,y,z}:{x:number;y:number;z:number}){return {x,y,z}}
  const bed=new Trackbed(key),ears=createEars({city:{active,horizon:null,ground:{tiles,surface}},fleet:{visible:[seen],player:null},life,stations:()=>stations,stops:[],fronts:undefined,bed:()=>bed} as unknown as Parameters<typeof createEars>[0])
  const move=(id:number,at:number,off:number,speed:number,more:object)=>{const p=route.pose(Math.max(1,Math.min(route.length-1,at)),off);return {id,x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-p.tx,-p.tz)+(speed<0?Math.PI:0),speed:Math.abs(speed),...more}}
  return (t:number):SoundFrame=>{
    const now=driven(t,times,drive),p=route.pose(rest+now.s)
    Object.assign(entry,{s:rest+now.s,speed:now.speed,doors:now.doors})
    seen.dist=(p.x-eye.x)**2+(p.z-eye.z)**2
    // A car that comes when the tram has gone, somebody who walks by behind, and two who stand and talk.
    life.roadUsers=[move(21,place-235+8*t,-side*3.2,8,{kind:'car',type:'car'})]
    life.people=[move(31,place-24+1.35*t,side*(aside+1.6),1.35,{pose:'walk'}),move(33,place-back+3,side*(aside+.8),0,{pose:'stand'}),move(35,place-back+3.9,side*(aside+.9),0,{pose:'stand'})]
    if(times!==TIMES){
      life.roadUsers=[]
      life.people.push({...move(41,place+20,side*(5-1.2*(t-times[3])),1.2,{pose:'walk'})})
    }
    life.wildlife.visible=[{species:'pigeon',seed:.31,...spot(route.pose(place+9,side*(aside+3)))}]
    const place0={dt:1/HZ,view:'walk' as const,weather:weather as NonNullable<SoundFrame['weather']>,hour,season,fall,wind:.12,doors:0}
    const heard=ears.listen({...place0,game:{walking:true,clock:hour*3600+t},camera:{matrixWorld:{elements}},density:city,watery:0,below:0,hall:false} as unknown as Parameters<typeof ears.listen>[0])
    return {...place0,...heard,placed:heard.placed?.filter(hears),time:t,lying,wet,city}
  }
}
/** Everything that sounds in a street, and how it is asked to. */
const sources:Record<string,Partial<Placed>&{kind:Placed['kind']}>={
  'tram at 32 km/h':{kind:'tram',type:'x54',speed:9,power:.1},'tram at rest':{kind:'tram',type:'x54',speed:0},'tram over a joint':{kind:'tram',type:'x54',speed:9,power:.1,knocks:[]},'rails':{kind:'thing',type:'rails',pace:9},
  'car at 30 km/h':{kind:'road',type:'car',speed:8.3,power:.35,seed:3},'bus at 30 km/h':{kind:'road',type:'bus',speed:8.3,power:.35,seed:3},'bicycle':{kind:'road',type:'cycle',speed:5,seed:4},
  'step on stone':{kind:'steps',type:'stone'},'talk':{kind:'talk',seed:3,amount:.5},'crowd':{kind:'crowd',seed:5,amount:.6},'crossing, red':{kind:'thing',type:'beeper',pace:0},'crossing, green':{kind:'thing',type:'beeper',pace:1},
  'stick':{kind:'thing',type:'stick'},'wings':{kind:'thing',type:'wings',long:1.5,pace:5},'bicycle brake':{kind:'thing',type:'brake',long:.8},
  'pigeon':{kind:'bird',type:'pigeon',amount:.6,seed:.3},'tit':{kind:'bird',type:'tit',amount:.6,seed:.3},'gull':{kind:'bird',type:'gull',amount:.6,seed:.3},'crow':{kind:'bird',type:'crow',amount:.6,seed:.3},'magpie':{kind:'bird',type:'magpie',amount:.6,seed:.3},
  'front door':{kind:'door'},'fan in a wall':{kind:'vent',seed:7},
}
/** Loudness of one source alone in the open: over the whole time, in its loudest eighth of a second, and its loudest sample. The ears do not get used to it here. */
export function measured(world:World,source:typeof sources[string],r:number,seconds=source.kind==='bird'?24:5){
  const room={tail:.1,echo:0,dull:4e3,wide:40,leaves:0,walls:[]},parts=source.kind==='tram'?[0,1,2,3]:[0]
  let steps=0
  const {out,volume}=play(world,seconds,t=>{
    steps++
    const placed=parts.map(part=>{
      const along=source.kind==='tram'&&part<3?(1-part)*10:0
      return {id:part+1,x:along,y:0,z:r,gain:1,cut:2e4,machine:0,part,seed:1,...source,...source.kind==='steps'&&steps%16===8?{foot:0}:{},...source.knocks?{knocks:part<3&&steps%60===12+10*part?[.117,0,.117,.19]:undefined}:{}} as Placed
    })
    return {dt:1/HZ,time:t,view:'exterior',city:0,wind:0,placed:t<.2?[]:placed,room}
  })
  // What a source says at one metre, before the engine leaves room for the browser's head and this one turns it.
  const x=Float32Array.from({length:out.length/2},(_,i)=>(out[2*i]+out[2*i+1])/2/.72/Math.max(.05,volume[Math.floor(i/BLOCK)])),a=weighted(x),n=RATE/8
  let most=-99,peak=0
  for(let i=n;i+n<=a.length;i+=n/2)most=Math.max(most,level(a,i,i+n))
  for(const v of x.subarray(n))peak=Math.max(peak,Math.abs(v))
  return {mean:level(a,n),most,peak:100+20*Math.log10(peak+1e-9)}
}
export const isTram=({kind,type}:Placed)=>kind==='tram'||type==='rails'

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),flag=(name:string)=>{const at=args.indexOf('--'+name);return at>=0&&!!args.splice(at,1)},levels=flag('levels'),take=(name:string)=>{const at=args.indexOf('--'+name);return at<0?undefined:args.splice(at,2)[1]}
  const web=take('web')??'web',only=take('only')?.split(','),[stage,to='',...names]=args,world=await open(stage,web)
  if(levels){
    console.log('dB(A)'.padEnd(18),'mean and loudest 1/8 s at 1, 10 and 50 m, and the peak at 1 m')
    for(const [name,source] of Object.entries(sources)){
      const rows=[1,10,50].map(r=>measured(world,source,r))
      console.log(name.padEnd(18),...rows.map(({mean,most})=>`${mean.toFixed(0).padStart(5)} ${most.toFixed(0).padStart(3)}`),rows[0].peak.toFixed(0).padStart(6))
    }
    process.exit()
  }
  mkdirSync(to,{recursive:true})
  for(const name of names.length?names:Object.keys(scenes)){
    const step=arrive(world,scenes[name],only?sound=>only.includes(sound.kind)||only.includes(sound.type??''):undefined),{out}=play(world,scenes[name].seconds??SECONDS,step)
    writeFileSync(`${to}/${name}.wav`,wav(out))
    const mono=Float32Array.from({length:out.length/2},(_,i)=>(out[2*i]+out[2*i+1])/2),a=weighted(mono),of=(from:number,until:number)=>level(a,from*RATE,until*RATE).toFixed(1)
    console.log(name.padEnd(10),'far',of(1,4),'near',of(7,9),'draws in',of(11,14),'stands',of(18.5,20.5),'leaves',of(24,27),'gone',of(29,Math.min(31.5,out.length/2/RATE)),'peak',out.reduce((m,v)=>Math.max(m,Math.abs(v)),0).toFixed(2))
  }
}
