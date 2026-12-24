import * as T from 'three'
import {batch} from '../laiturikatos/frame.js'
import type {TrackSigns} from './index.js'

/** Pictures of the wide screens, in the order they are shown. Each is in web/adverts with `laaja` before its name. */
export const wide=['huomio','makkara','kotiin','pulut','jalkijuna','viikonloppu','laukku','tyhjaa'] as const
export type Wide=(typeof wide)[number]
/** One picture says how long it stays, so keep the two alike. */
export const SECONDS=10
export const wideAt=(clock:number):Wide=>wide[((Math.floor(clock/SECONDS)%wide.length)+wide.length)%wide.length]

/** Three screens in front of the main entrance, between the first columns of the platform roof. The middle one has the
 * departures of the station on the side of the trains. */
const bays=[-39.6,-55.6,-71.6],LINE=-65,Y=10.85,WIDE=10.4,HIGH=2.496
/** Which way the pictures face: 1 is towards the station building. */
export const faces=bays.flatMap((x,i)=>[1,-1].map(d=>({x,d,board:i===1&&d<0})))

const file=(name:Wide)=>new URL('../../../adverts/laaja'+name+'.webp',import.meta.url)
const ROWS=5,BOARD=[1600,384] as const

const minutes=(time:string)=>{const [h,m]=time.split(':').map(Number);return h*60+m}
/** The trains of all tracks in the order they leave from `now`, in seconds. A track can already show its first train of
 * tomorrow, and a late train keeps the time that has passed. */
export function departures(signs:TrackSigns,now:number){
  const wait=(time:string)=>((minutes(time)-now/60+120)%1440+1440)%1440
  return [...signs].map(([track,sign])=>({track,...sign}))
    .sort((a,b)=>wait(a.time)-wait(b.time)||a.track-b.track).slice(0,2*ROWS)
}

function paper(w:number,h:number){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')
  if(!c)throw Error('The station screens require a 2D canvas context')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return {c,map,w,h}
}

/** The advertising screens and the large departure board over the concourse of Helsinki Central. */
export function createConcourseScreens(){
  const group=new T.Group(),touch=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches
  group.name='Asemahallin näytöt'
  const show=paper(touch?800:1600,touch?192:384),board=paper(...BOARD)
  const casing=batch(group,new T.MeshLambertMaterial({vertexColors:true}))
  const lit=[show,board].map(({map})=>batch(group,new T.MeshBasicMaterial({map,toneMapped:false})))
  for(const x of bays){
    casing.box(x,Y,LINE,WIDE+.3,HIGH+.3,.5,0x15181b)
    casing.box(x,Y+HIGH/2+.2,LINE,WIDE+.42,.1,.6,0x345765)
    for(const d of [-3.6,3.6])for(const k of [-.18,.18])casing.box(x+d,(Y+HIGH/2+13.4)/2,LINE+k,.09,13.4-Y-HIGH/2,.09,0x345765)
    // The girder that carries them runs from column to column.
    for(const y of [12.75,13.35])casing.box(x,y,LINE,15.3,.14,.2,0x345765)
    for(let i=0;i<8;i++)casing.tube([x-7.6+i*1.9,i%2?13.35:12.75,LINE],[x-5.7+i*1.9,i%2?12.75:13.35,LINE],.08,0x97b1b8)
  }
  for(const {x,d,board} of faces){
    const z=LINE+d*.256,a=x-d*WIDE/2,b=x+d*WIDE/2
    lit[board?1:0].quad([a,Y-HIGH/2,z],[b,Y-HIGH/2,z],[b,Y+HIGH/2,z],[a,Y+HIGH/2,z],0,[0,0,1,0,1,1,0,1])
  }
  const meshes=[casing,...lit].map(b=>b.finish())
  const lights=meshes.slice(1).map(m=>m.material as T.MeshBasicMaterial)
  const loaded=new Map<Wide,ImageBitmap|undefined>()
  let shown='',wanted:Wide|undefined,gone=false
  const blank=()=>{show.c.fillStyle='#101c2c';show.c.fillRect(0,0,show.w,show.h);show.map.needsUpdate=true}
  function draw(){
    const image=wanted&&loaded.get(wanted)
    if(!image||shown===wanted)return
    shown=wanted!
    show.c.drawImage(image,0,0,show.w,show.h)
    show.map.needsUpdate=true
  }
  function fetchPicture(name:Wide){
    if(loaded.has(name)||typeof createImageBitmap!=='function')return
    loaded.set(name,undefined)
    void fetch(file(name)).then(r=>r.ok?r.blob():Promise.reject(Error(r.statusText))).then(createImageBitmap).then(image=>{
      if(gone||!loaded.has(name))return image.close()
      loaded.set(name,image)
      draw()
    }).catch(()=>{/* The picture before it stays. */})
  }
  function update({clock=0,night=0}:{clock?:number,night?:number}){
    for(const light of lights)light.color.setScalar(1-.22*night)
    const now=wideAt(clock)
    if(now===wanted)return
    wanted=now
    const next=wideAt(clock+SECONDS)
    for(const [name,image] of loaded)if(name!==now&&name!==next){image?.close();loaded.delete(name)}
    fetchPicture(now)
    fetchPicture(next)
    draw()
  }
  /** Write the next trains of all tracks. */
  function trains(signs:TrackSigns,now:number){
    const {c,map}=board,[w,h]=BOARD,row=62
    c.fillStyle='#0b0f16';c.fillRect(0,0,w,h)
    c.fillStyle='#16357a';c.fillRect(0,0,w,66)
    const text=(label:string,x:number,y:number,size:number,ink:string,max:number,weight=600)=>{
      c.fillStyle=ink;c.font=weight+' '+size+'px Arial, sans-serif';c.fillText(label,x,y,max)
    }
    c.textAlign='left'
    for(const [i,label] of ['Lähtevät · Avgående','Departures'].entries())text(label,24+i*800,47,38,'#ffffff',740)
    for(const [i,{track,line,to:[fi],time,struck,notes}] of departures(signs,now).entries()){
      const x=24+Math.floor(i/ROWS)*800,y=66+(i%ROWS)*row
      if(i%2)c.fillStyle='#131a26',c.fillRect(x-24,y,800,row)
      text(time,x,y+45,40,struck?'#8fa0b8':'#ffffff',112)
      if(struck){c.fillStyle='#8fa0b8';c.fillRect(x,y+30,104,4);text(notes[0]??'',x+118,y+45,36,'#ffd25a',112)}
      text(line,x+246,y+45,40,'#ffd25a',100)
      text(fi,x+356,y+45,40,'#ffffff',300)
      text(String(track),x+690,y+45,40,'#ffffff',70)
    }
    map.needsUpdate=true
  }
  blank()
  trains(new Map(),0)
  return {group,update,trains,dispose(){
    gone=true
    for(const image of loaded.values())image?.close()
    show.map.dispose()
    board.map.dispose()
    for(const mesh of meshes){mesh.geometry.dispose();mesh.material.dispose()}
    group.removeFromParent()
    group.clear()
  }}
}
