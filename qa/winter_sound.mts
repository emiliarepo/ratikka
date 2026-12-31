/** A winter night on the pavement and high over the roofs, heard without a browser:
 * node qa/winter_sound.mjs STAGE OUT [street|above ...] [--web OLD] [--from SECONDS] [--seconds N] [--seed N]
 * It writes a wav for each place, and prints how loud each band is before the moment when the own district falls still, and half a second and three seconds after it.
 * --web takes another build of the client. */
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {open,play,weighted,level} from './arrival.mjs'
import {wav} from './replay.mjs'

const RATE=48000,HZ=30,HOUR=23.2
/** Edges of the bands in Hz. */
const BANDS=[20,60,125,250,500,1000,2000,4000,8000] as const
/** Metres over the street, as the view from above has them. */
const HIGH=700
const args=process.argv.slice(2),take=(name:string)=>{const at=args.indexOf('--'+name);return at<0?undefined:args.splice(at,2)[1]}
const web=take('web')??'web',from=Number(take('from')??0),seconds=Number(take('seconds')??100),seed=Number(take('seed')??4),[stage,to,...names]=args
const load=<T,>(name:string)=>import(pathToFileURL(resolve(web,name)).href) as Promise<T>
const world=await open(stage,web),{createHush}=await load<typeof import('../web/scene/hush/index.js')>('scene/hush/index.js'),{Happenings}=await load<typeof import('../web/scene/ears/happenings.js')>('scene/ears/happenings.js')
const {startGraphics}=await load<typeof import('../web/render/levels.js')>('render/levels.js')
startGraphics(5)
mkdirSync(to,{recursive:true})

/** The steps of one place, as `src/scene/stage.ts` tells them. */
function scene(above:boolean){
  const route=world.route('3-1'),stop=route.stops.find(({name})=>name==='Iso Roobertinkatu')
  if(!stop)throw Error('No such stop')
  const p=route.pose(stop.s-14,4*(stop.side??1)),{tx,tz}=p
  world.around(p.x,p.z)
  const ground=world.surface(p.x,p.z).y||p.y,eye={x:p.x,y:ground+(above?HIGH:1.65),z:p.z},happenings=new Happenings()
  // From above the eyes look down at the roofs ahead.
  const [ny,nz]=above?[-.8,.6]:[0,1],elements=[-tz,0,tx,0,-tx*ny,nz,-tz*ny,0,-tx*nz,-ny,-tz*nz,0,eye.x,eye.y,eye.z,1]
  const lamps=[-9,6,17].map((along,i)=>{const q=route.pose(stop.s-14+along,(i%2?-1:1)*6.5);return [[q.x,ground+2.6,q.z],i] as const})
  for(const row of world.active.values())Object.assign(row.house.userData,{shops:lamps.filter(([[x,,z]])=>Math.floor(x/192)===row.tile.x/192&&Math.floor(z/192)===row.tile.z/192)})
  const at=route.pose(stop.s,4*(stop.side??1)),life={roadUsers:[] as object[],people:[] as object[],wildlife:{visible:[]},lights:{rows:[]}}
  const ears=world.createEars({city:{active:world.active,horizon:null,ground:{tiles:world.tiles,surface:world.surface}},fleet:{visible:[],player:null},life,stops:[{d:{side:1,width:3,points:[[at.x,ground,at.z]],code:'x'}}],fronts:undefined,happenings} as unknown as Parameters<typeof world.createEars>[0])
  const hush=(createHush as (happen:unknown)=>ReturnType<typeof createHush>)(happenings.add),ctx={season:'winter',weather:'clear',hour:HOUR,night:1} as unknown as Parameters<typeof hush.step>[0]
  hush.lots.fixed=from;(hush.lots as unknown as {number:number}).number=seed
  return {hush,eye,step(t:number){
    hush.step(ctx,eye as Parameters<typeof hush.step>[1],1/HZ,false,false)
    // One car, as so late.
    const car=(id:number,first:number,pace:number)=>{const s=((stop.s+first+pace*t-stop.s+260)%520+520)%520-260+stop.s,q=route.pose(Math.max(1,Math.min(route.length-1,s)),pace>0?1.7:-1.7);return {id,kind:'car',type:'car',x:q.x,y:q.y,z:q.z,yaw:0,speed:Math.abs(pace)}}
    life.roadUsers=above?[]:[car(21,-250,7.4)]
    const wind=above?.8:.12,place={dt:1/HZ,view:above?'exterior' as const:'walk' as const,weather:'clear' as const,hour:HOUR,season:'winter',fall:0,wind,doors:0,mains:ctx.mains}
    const heard=ears.listen({...place,game:{walking:true,clock:HOUR*3600+t},camera:{matrixWorld:{elements}},density:.55,watery:.04,below:0,hall:false,hush:hush.now} as unknown as Parameters<typeof ears.listen>[0])
    const city=(above?.95:.53)*('still' in heard?1:1-.65*(ctx.hush?.gone??0))
    return {...place,...heard,time:t,lying:.9,cold:.7,wet:0,city,dead:hush.dead,volume:above?.5:1}
  }}
}
/** Loudness in dB of each band between two moments. */
function bands(x:Float32Array,a:number,b:number){
  const n=16384,sums=BANDS.slice(1).map(()=>0),re=new Float64Array(n),im=new Float64Array(n)
  let count=0
  const first=Math.max(0,Math.round(a*RATE)),last=Math.min(x.length,Math.round(b*RATE)),hop=n/4
  for(let o=first;o<last-n/8;o+=hop,count++){
    for(let i=0;i<n;i++){const inside=o+i<last?x[o+i]:0;re[i]=inside*(.5-.5*Math.cos(2*Math.PI*i/Math.min(n,last-o)));im[i]=0}
    fft(re,im)
    for(let k=1;k<n/2;k++){const hz=k*RATE/n,at=BANDS.findIndex((edge,i)=>hz>=edge&&hz<(BANDS[i+1]??0));if(at>=0)sums[at]+=re[k]**2+im[k]**2}
  }
  return sums.map(sum=>10*Math.log10(sum/Math.max(1,count)+1e-9))
}
function fft(re:Float64Array,im:Float64Array){
  const n=re.length
  for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
  for(let size=2;size<=n;size*=2){
    const half=size/2,turn=-2*Math.PI/size
    for(let k=0;k<half;k++){
      const c=Math.cos(turn*k),s=Math.sin(turn*k)
      for(let i=k;i<n;i+=size){const j=i+half,a=re[j]*c-im[j]*s,b=re[j]*s+im[j]*c;re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b}
    }
  }
}
for(const name of names.length?names:['street','above']){
  const {hush,eye,step}=scene(name==='above'),{out}=play(world,seconds,step),plan=hush.now?.plan
  writeFileSync(`${to}/${name}.wav`,wav(out))
  const mono=Float32Array.from({length:out.length/2},(_,i)=>(out[2*i]+out[2*i+1])/2),all=weighted(mono)
  if(!plan)continue
  // The ears hear it later than the eyes see it.
  const own=plan.district(eye.x,eye.z),away=Math.hypot(own.x-eye.x,own.z-eye.z,name==='above'?HIGH:0),off=own.off-from+away/343,on=own.on-from
  const row=(label:string,a:number,b:number)=>console.log(label.padEnd(22),...bands(mono,a,b).map(v=>v.toFixed(0).padStart(5)),'  dB(A)',level(all,a*RATE,b*RATE).toFixed(1))
  console.log(`${name}: dark at ${(own.off-from).toFixed(2)} s, heard at ${off.toFixed(2)} s, light at ${on.toFixed(2)} s, peak ${out.reduce((m,v)=>Math.max(m,Math.abs(v)),0).toFixed(2)}`)
  console.log(' '.repeat(22),...BANDS.slice(1).map(hz=>String(hz).padStart(5)))
  row('at first',.8,2.6)
  row('1.5 s before',off-1.55,off-.05)
  row('the blow',off,off+.35)
  row('0.5 s after',off+.5,off+.85)
  row('3 s after',off+2.6,off+3.4)
  row('20 s after',off+18,off+21)
}
