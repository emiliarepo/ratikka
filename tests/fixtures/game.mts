import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {bePage,createCard} from './gpu-card.mjs'
import {root} from './baseline.mjs'
import type {StageSettings} from '../../web/scene/stage.js'

/** Starts the whole game in Node, with a city from disk and a graphics card that draws nothing. */
export async function startGame(){
  bePage()
  const noop=()=>{},base='http://city.test/',size={width:390,height:844}
  const revision=createHash('sha256').update(await readFile(join(root,'release.json'))).digest('hex')
  const producer=(await readFile('deploy/metro-release.sha256','utf8')).trim().split(/\s+/).at(-1)
  // Answers every question about the page with a function that does nothing.
  const vague=(own:object)=>new Proxy(own,{get:(t,k):unknown=>k in t?Reflect.get(t,k):k===Symbol.toPrimitive||k==='then'?undefined:noop})
  const paint=(canvas:object)=>vague({canvas,globalAlpha:1,
    measureText:(s:string)=>({width:s.length*8,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2}),
    createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),createPattern:()=>({setTransform:noop}),
    createImageData:(width:number,height:number)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    getImageData:(_x:number,_y:number,width:number,height:number)=>({width,height,data:new Uint8ClampedArray(width*height*4)})})
  const element=():object=>{
    const own:object=vague({width:300,height:150,style:vague({}),dataset:{},classList:vague({}),children:[],hidden:false,
      getContext:()=>paint(own),toDataURL:()=>'',querySelectorAll:()=>[]})
    return own
  }
  let over=false
  const store=()=>({getItem:()=>null,setItem:noop,removeItem:noop})
  Object.assign(globalThis,{innerWidth:size.width,innerHeight:size.height,devicePixelRatio:3,window:globalThis,
    location:Object.assign(new URL(base),{reload:noop}),localStorage:store(),sessionStorage:store(),addEventListener:noop,removeEventListener:noop,
    matchMedia:()=>({matches:false,addEventListener:noop,removeEventListener:noop}),
    requestAnimationFrame:(paintNow:(time:number)=>void)=>{if(!over)setTimeout(()=>{paintNow(performance.now())},0);return 1},
    // Three reports file reads even when the caller has no progress listener.
    ProgressEvent:globalThis.ProgressEvent??class extends Event{
      constructor(type:string,init:ProgressEventInit){super(type,init);Object.assign(this,init)}
    },
    HTMLElement:class{},HTMLCanvasElement:class{},HTMLImageElement:class{},
    Image:class{addEventListener(kind:string,done:()=>void){if(kind==='load')queueMicrotask(done)}decode(){return Promise.resolve()}},
    createImageBitmap:()=>Promise.resolve({width:64,height:64,close:noop})})
  Object.assign(document,{hidden:false,baseURI:base,visibilityState:'visible',addEventListener:noop,removeEventListener:noop,
    createElement:element,createElementNS:element,getElementById:()=>null,documentElement:element(),body:element(),
    fonts:{ready:Promise.resolve(),load:()=>Promise.resolve([]),check:()=>true},querySelectorAll:()=>[],
    querySelector:(what:string)=>what.includes('ratikka-city-producer')?{content:producer}:what.includes('ratikka-city')?{content:revision}:null})
  const city='/city/r/'+revision+'/'
  globalThis.fetch=async from=>{
    const url=new URL(from instanceof Request?from.url:String(from),base),path=decodeURIComponent(url.pathname),at=path.indexOf(city)
    const name=path.slice(at+city.length)
    const file=at>=0?join(root,name==='release.json'?'':'city',name):url.protocol==='file:'?url:join('web',path)
    try{return new Response(await readFile(file))}catch{return new Response('',{status:404})}
  }
  const card=createCard()
  card.plug()
  Object.assign(card.canvas,{...size,clientWidth:size.width,clientHeight:size.height})
  const {makeStage}=await import('../../web/scene/stage.js')
  const {wholeMapNativeStreetRelease}=await import('../../web/stations/metro/admission/whole-map-native-roster.js')
  const settings:StageSettings={graphics:1,fov:66,season:'winter',weather:'clouds',time:null,touch:true,
    muted:true,volume:0,calls:false,voices:false,captions:false,speech:0,reduced:false}
  const stage=await makeStage(card.canvas,settings,noop,wholeMapNativeStreetRelease)
  // Without this the next picture would keep Node running.
  return {stage,stop(){over=true}}
}
