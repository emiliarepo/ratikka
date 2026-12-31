import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {deflateSync} from 'node:zlib'
import {Scene,Vector3} from 'three'
import type {Node} from 'three/webgpu'
import {createSky,sunPosition,type SkyTime,type SkyUniforms} from '../web/render/weather.js'
import type {Display} from '../web/render/gpu/display.js'
import {WARM,kindOf,skyOf,type Air} from '../web/render/days.js'
import {startGraphics} from '../web/render/levels.js'
import {flat} from './flat/hooks.mjs'
import {picture} from './flat/pictures.mjs'
import {compile,type Drawn,type Flat,type Kernel} from './flat/tsl.mjs'

/* The whole sky as round pictures, without a browser or a graphics card: node qa/flat-skies.mjs SKIES.json OUT [PART OF].
 * SKIES.json lists {"name", "time": what the sky takes, "air": the air of `render/days.ts`, "seconds": how long its clouds have moved}. The south is at the bottom and the west on the left,
 * as on a map that hangs over one's head turned. It runs the shaders of the game on the processor, so what it shows is what the card gets, without the
 * city, the last pass and its lens. SIZE and ACROSS in the environment set the points of a picture and of the clouds in it. */
interface Job {name:string;time:Partial<SkyTime>;air?:Air;/** Where the view below looks, in degrees from the north by the east. */look?:number;seconds?:number}
const [list,out,part='0',parts='1']=process.argv.slice(2),size=Number(process.env.SIZE??420),across=Number(process.env.ACROSS??512),/** Coarser ice for a draft. */ROUGH=Number(process.env.ROUGH??1)
const jobs=(JSON.parse(readFileSync(list,'utf8')) as Job[]).filter((_,i)=>i%Number(parts)===Number(part))

startGraphics(5)
type Levels=typeof import('../web/render/levels.js')
;(await flat<Levels>('render/levels.js')).startGraphics(5)
const [weather,clouds,dome,film]=await Promise.all([flat<typeof import('../web/render/weather.js')>('render/weather.js'),flat<typeof import('../web/render/clouds.js')>('render/clouds.js'),
  flat<typeof import('../web/render/sky.js')>('render/sky.js'),flat<typeof import('../web/render/film.js')>('render/film.js')])
const {grit}=await flat<typeof import('../web/render/grit.js')>('render/grit.js')

/** Stands in for the card: it runs what the clouds hand it. */
function card(){
  const made=new Map<object,Drawn>()
  const ready=(key:object,node:unknown)=>{
    let run=made.get(key)
    if(!run)made.set(key,run=compile(node))
    run.load()
    return run
  }
  let target:{texture:object;width:number;height:number}|null=null
  return {api:'WebGPU',toneMappingExposure:0,shadowMap:{enabled:true},getRenderTarget:()=>target,setRenderTarget(to:typeof target){target=to},
    compute(node:Kernel,groups?:readonly number[]){
      const start=performance.now()
      const [w,h,d]=(groups??node.count??[1,1,1]).map((n,i)=>n*(node.size[i]??1)),{run,code}=ready(node,node.body)
      // What all clouds are cut from never changes, and takes the longest.
      const kept=node.name==='Cloud shapes'?`.cache/flat/${createHash('sha1').update(code).digest('hex').slice(0,12)}-${w}.bin`:'',map=kept?picture(own.shapes):undefined
      if(map&&existsSync(kept)){map.data.set(new Float32Array(new Uint8Array(readFileSync(kept)).buffer));return}
      for(let z=0;z<d;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++)run(x,y,z)
      if(map){mkdirSync('.cache/flat',{recursive:true});writeFileSync(kept,map.data)}
      if(process.env.TIMES)console.error(node.name,Math.round(performance.now()-start),'ms')
    },
    render({material}:{material:{fragmentNode:unknown}}){
      if(!target)return
      const w=target.width/ROUGH,h=target.height/ROUGH,{run,out}=ready(material,material.fragmentNode),start=performance.now(),map=picture(target.texture,[w,h])
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        run((x+.5)/w,(y+.5)/h,0)
        map.store(x,y,0,out[0],out[1]??0,out[2]??0,out[3]??1)
      }
      map.shrink()
      if(process.env.TIMES)console.error('Pass',w,Math.round(performance.now()-start),'ms')
    }}
}
picture(grit).shrink()
const u=weather.skyUniforms(),shown=card(),sky=createSky(new Scene(),{api:'WebGPU',toneMappingExposure:0,shadowMap:{enabled:true},compute(){},getRenderTarget:()=>null,setRenderTarget(){},render(){}} as unknown as Display)
const own=clouds.createClouds(shown as unknown as Display,u,{across,frames:1,cells:Number(process.env.CELLS??96)})
u.clouds.value=own
const seen=compile(dome.createDome(u,grit).material.fragmentNode)
const {vec3}=(await import('./flat/tsl.mjs')).all as {vec3(...x:unknown[]):Node<'vec3'>},{positionGeometry}=(await import('./flat/tsl.mjs')).all as {positionGeometry:Node<'vec3'>}
const tone=compile(film.develop(vec3(positionGeometry)) as unknown as Flat)
tone.load()

/** Takes over whatever the real sky has decided. */
function follow(from:SkyUniforms){
  for(const key of Object.keys(u) as (keyof SkyUniforms)[]){
    if(['clouds','storm','aloft','mirrored','streetSky'].includes(key))continue
    const to=u[key] as {value:unknown},{value}=from[key] as {value:unknown}
    if(value&&to.value&&typeof value==='object'&&'copy' in value)(to.value as {copy(x:unknown):void}).copy(value)
    else to.value=value
  }
}
const byte=(x:number)=>Math.round(255*(x<=.0031308?12.92*x:1.055*Math.max(x,0)**(1/2.4)-.055))
function png(w:number,h:number,pixels:Uint8Array){
  const crcs=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^c>>>1:c>>>1;return c>>>0})
  const chunk=(name:string,body:Uint8Array)=>{
    const all=Buffer.alloc(body.length+12)
    all.writeUInt32BE(body.length,0);all.write(name,4);all.set(body,8)
    let c=0xffffffff
    for(let i=4;i<body.length+8;i++)c=crcs[(c^all[i])&255]^c>>>8
    all.writeUInt32BE((c^0xffffffff)>>>0,body.length+8)
    return all
  }
  const head=Buffer.alloc(13),lines=Buffer.alloc(h*(1+3*w))
  head.writeUInt32BE(w,0);head.writeUInt32BE(h,4);head.set([8,2,0,0,0],8)
  for(let y=0;y<h;y++)lines.set(pixels.subarray(3*w*y,3*w*(y+1)),y*(3*w+1)+1)
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(lines)),chunk('IEND',new Uint8Array)])
}
const eye=new Vector3(0,3,0),ahead=new Vector3(0,0,-1),light={post:true,eye:true,cover:0,adaptation:0}
for(const {name,time,air,look=200,seconds=4000} of jobs){
  const start=performance.now(),state:SkyTime={time:100,hour:13,season:'summer',weather:'clear',wind:.5,...time,...time.date&&{date:new Date(time.date)}}
  if(air)state.heaven=skyOf(air,{height:sunPosition(state.hour,state.season,undefined,state.date).y,warm:WARM[state.season]},state.weather==='clear'||state.weather==='clouds'?state.weather:'overcast')
  // Every ride has another part of all clouds overhead.
  if(state.heaven)state.heaven.field=[...name].reduce((sum,c)=>sum*31+c.charCodeAt(0)|0,7)&255
  sky.u.cloudPhase.value=u.cloudPhase.value=0
  sky.update(state,{position:eye},ahead,light,seconds)
  follow(sky.u)
  own.update(eye,1,true)
  seen.load()
  const low=Math.round(size*.62),pixels=new Uint8Array(3*size*(size+low)),half=size/2,shot=(i:number,x:number,y:number,z:number)=>{
    seen.run(x,y,z)
    const [red,green,blue]=seen.out,film=sky.u.film.value
    tone.run(red*film,green*film,blue*film)
    for(let c=0;c<3;c++)pixels[i+c]=byte(tone.out[c])
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const e=(x+.5-half)/half,s=(y+.5-half)/half,r=Math.hypot(e,s),i=3*(y*size+x)
    if(r>1){pixels.fill(18,i,i+3);continue}
    const down=r*Math.PI/2,k=r?Math.sin(down)/r:0
    shot(i,e*k,Math.cos(down),s*k)
  }
  // The same sky as somebody sees it who looks over the roofs: 90 degrees wide, with the edge of the sky near the bottom.
  const turn=look*Math.PI/180
  for(let y=0;y<low;y++)for(let x=0;x<size;x++){
    const across=(x+.5-half)/half,up=(low*.93-y)/half,far=Math.hypot(1,across,up),i=3*((size+y)*size+x)
    if(up<0)pixels.fill(38,i,i+3)
    else shot(i,(Math.sin(turn)+across*Math.cos(turn))/far,up/far,(-Math.cos(turn)+across*Math.sin(turn))/far)
  }
  writeFileSync(`${out}/${name}.png`,png(size,size+low,pixels))
  console.log(name,Math.round(performance.now()-start),'ms, film',sky.u.film.value.toFixed(2),state.heaven?kindOf(state.heaven):'')
}
