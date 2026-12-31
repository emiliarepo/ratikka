import {CanvasTexture,FrontSide,type Group,Mesh,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace} from 'three'
import {frontFacing,vec3} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import {initialLevel} from '../../../render/levels.js'
import {steady} from '../../../render/gpu/nodes.js'
import {HAKANIEMI} from '../../metro/hakaniemi/access.js'
import {platformStrip,exitBanks,exitBoard,fitText,stationName} from './wayfinding.js'
import {drawnPicture} from '../../../render/drawn.js'
import {Batch,type Point,type Station} from './frame.js'
import {gleam,type Finish} from './gleam.js'
import {complete,type Steps,type Work} from '../../../core/works.js'

export function ticketMachine(b:Batch,s:number,z:number){
  const box=b.box.bind(b)
  box(s,0,z,.89,1.88,.69,0x174989)
  box(s,.16,z+.354,.85,.58,.033,0xddd8c9)
  box(s,.26,z+.375,.32,.14,.02,0x26578d)
  box(s,.82,z+.36,.49,.108,.028,0x202c33)
  box(s-.141,1.12,z+.37,.41,.37,.056,0x202c33)
  box(s-.14,1.15,z+.41,.35,.29,.02,0x5ca7cc)
  box(s+.243,1.27,z+.383,.22,.21,.03,0xa9b4b8)
  box(s+.24,1.33,z+.407,.14,.07,.035,0x202c33)
  box(s,1.776,z+.339,.79,.095,.08,0xfff6d8)
}

/** Paint at once and keep the canvas. For pictures that share their random numbers with others, so that the order counts. */
export function paintNow(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d')!)
  return stationTexture(new CanvasTexture(canvas))
}

/** Painted for its upload. Most stations are far away and never need it. `draw` must give the same picture each time. */
export function paint(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  return stationTexture(drawnPicture(w,h,c=>{draw(c)}))
}
/** Like `paint`, a part at a time. */
export function batchArtwork(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>Steps|void){
  return stationTexture(drawnPicture(w,h,draw))
}

function stationTexture(map:CanvasTexture){
  map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  return map
}

export function terrazzoPainter(){
  let seed=43
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const draw=(c:CanvasRenderingContext2D)=>complete(drawing(c))
  function* drawing(c:CanvasRenderingContext2D):Steps{
    const pixels=c.createImageData(512,512)
    const luminance=new Float32Array(512*512).fill(192)
    for(let size=64;size>=1;size/=2){
      for(let x=0;x<512;x+=size)for(let y=0;y<512;y+=size){
        if(!y&&x%64===0)yield
        const shade=(noise()-.5)*(size===1?68:20)
        for(let i=y;i<y+size;i++)for(let j=x;j<x+size;j++)luminance[i*512+j]+=shade
      }
    }
    for(let i=0;i<luminance.length;i++){
      if(i%32768===0)yield
      const p=i*4
      pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=luminance[i]
      pixels.data[p+3]=255
    }
    // The stone is ground flat. Pale aggregate and darker chips sit
    // inside it, with no relief or shadows around the individual grains.
    for(let i=0;i<6800;i++){
      if(i%1024===0)yield
      const at=Math.floor(noise()*512*512),shade=noise()<.38?93:238
      for(const k of [at,at+1,at+512])if(k<luminance.length){
        const p=k*4
        pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=shade
      }
    }
    c.putImageData(pixels,0,0)
  }
  return {draw,drawing,noise}
}

interface SharedTexture {map:CanvasTexture;refs:number}
const sharedTextures=new Map<string,SharedTexture>()
/** Share an identical station finish texture across rooms, disposing only when the last caller releases it. */
function shareTexture(key:string,make:()=>CanvasTexture){
  let entry=sharedTextures.get(key)
  if(!entry){
    const map=make(),realDispose=map.dispose.bind(map)
    entry={map,refs:0}
    sharedTextures.set(key,entry)
    map.dispose=()=>{
      if(!entry||entry.refs<=0)return
      if(--entry.refs>0)return
      sharedTextures.delete(key)
      realDispose()
    }
  }
  entry.refs++
  return entry.map
}

export function terrazzo(){
  const {draw,noise}=terrazzoPainter()
  return {stone:shareTexture('terrazzo:stone',()=>paintNow(512,512,draw)),noise}
}

export function finishes(){
  const {stone,noise}=terrazzo()
  const floor=shareTexture('finishes:floor',()=>paintNow(512,512,c=>{
    c.fillStyle='#787772'
    c.fillRect(0,0,512,512)
    for(let x=0;x<512;x+=64)for(let y=0;y<512;y+=64){
      const v=Math.floor(224+noise()*31)
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(x,y,63,63)
      c.fillStyle='rgba(61,56,52,.24)'
      c.fillRect(x,y,63,1.6)
      c.fillRect(x,y,1.4,63)
      c.fillStyle='rgba(255,255,255,.62)'
      c.fillRect(x+1,y+61,62,2)
    }
    c.globalAlpha=.29
    c.drawImage(stone.image,0,0)
  }))
  const tactile=shareTexture('finishes:tactile',()=>paint(128,64,c=>{
    c.fillStyle='#ebba60'
    c.fillRect(0,0,128,64)
    for(let x=8;x<128;x+=16)for(let y=8;y<64;y+=16){
      c.fillStyle='#987042'
      c.fillRect(x-4,y-3,9,8)
      c.fillStyle='#ffe397'
      c.fillRect(x-4,y-4,8,7)
    }
  }))
  return {stone,floor,tactile}
}

// Direction signs name the HSL services rather than the artificial ends
// of the playable segment. The map below still shows only playable stops.
const termini=[
  [['Vuosaari','Nordsjö'],['Mellunmäki','Mellungsbacka']],
  [['Kivenlahti','Stensvik'],['Tapiola','Hagalund']]
] as const

export function polished(batch:Batch,group:Group,axis:readonly number[],finish:Finish,opacity=1){
  const dispose=batch.finish(group,opacity),mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)gleam(mesh.material,axis,finish)
  return dispose
}

/** Signs in groups with STOREY metres of height between them. */
const STOREY=3
function floors<S extends {edge:readonly Point[];h:number}>(signs:readonly S[]){
  const found:S[][]=[]
  let top=-Infinity
  for(const sign of [...signs].sort((a,b)=>a.edge[0][1]-b.edge[0][1])){
    if(sign.edge[0][1]>top+STOREY)found.push([])
    found[found.length-1].push(sign)
    top=Math.max(top,...sign.edge.map(p=>p[1]+sign.h))
  }
  return found
}

/** Who stands behind a sign sees the dark back of its case, and never the words the wrong way round. */
const plate=frontFacing.select(painted,vec3(.012,.014,.017))
function oneSided(material:MeshBasicMaterial){
  // A phone keeps the shader of plain paint and leaves the back out.
  if(initialLevel.compact)material.side=FrontSide
  else steady(dress(material,{colorNode:plate}))
}

export function signPanels<T>(draw:(c:CanvasRenderingContext2D,plate:T,h:number)=>void){
  const entries:{plate:T;edge:Point[];h:number}[]=[]
  function strip(edge:Point[],h:number,plate:T){entries.push({plate,edge,h})}
  function face(a:Point,b:Point,h:number,plate:T){strip([a,b],h,plate)}
  const finish=(group:Group,world?:(p:Point)=>Point,light?:number[])=>complete(finishing(group,world,light))
  function* finishing(group:Group,world:(p:Point)=>Point=p=>p,light?:number[]):Work<()=>void>{
    if(!entries.length||typeof document==='undefined')return ()=>{}
    const rows=new Map<string,{plate:T;index:number;height:number}>()
    const dist=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
    const signs=entries.map(({plate,edge:local,h})=>{
      const edge=local.map(world)
      const length=edge.slice(1).reduce((sum,p,i)=>sum+dist(edge[i],p),0)
      const height=Math.round(1024*h/length),key=JSON.stringify([plate,height])
      const index=rows.get(key)?.index??rows.size
      rows.set(key,{plate,index,height})
      return {edge,h,index,length}
    })
    const band=Math.min(192,Math.floor(4096/rows.size)),release:(()=>void)[]=[]
    // A platform and the street above it get sheets of their own, so that a sign at a door does not bring all others.
    for(const floor of floors(signs)){
      const own=[...rows.values()].filter(({index})=>floor.some(sign=>sign.index===index)),n=own.length
      const map=batchArtwork(1024,band*n,function*(c){
        for(const [index,{plate,height}] of own.entries()){
          c.save()
          c.translate(0,(n-index-1)*band)
          c.scale(1,band/height)
          c.beginPath()
          c.rect(0,0,1024,height)
          c.clip()
          draw(c,plate,height)
          c.restore()
          yield
        }
      })
      const panels=new Batch(p=>p,map)
      for(const {edge,h,index,length} of floor){
        const offset=(own.findIndex(row=>row.index===index)+1/band)/n
        let u=0
        for(let j=1;j<edge.length;j++){
          const a=edge[j-1],b=edge[j],end=u+dist(a,b)/length
          panels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,light,end,(1-2/band)/n,offset,u)
          u=end
        }
      }
      const before=new Set(group.children)
      release.push(yield* panels.finishing(group),()=>map.dispose())
      for(const mesh of group.children)if(!before.has(mesh)&&mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)oneSided(mesh.material)
    }
    return ()=>{for(const free of release)free()}
  }
  return {strip,face,finish,finishing}
}

function serviceBoard(c:CanvasRenderingContext2D,h:number,direction:number){
  c.fillStyle='#f6fafc'
  c.fillRect(0,0,1024,h)
  c.textAlign='left'
  c.textBaseline='middle'
  const size=Math.min(61,h*.37)
  termini[direction].forEach(([fi,sv],index)=>{
    const at=h*(.25+index*.5)
    c.fillStyle='#ce391b'
    c.fillRect(12,at-h*.21,107,h*.42)
    c.fillStyle='#fff'
    c.font='bold '+size+'px Arial'
    fitText(c,'M'+(index+1),22,at,88)
    c.fillStyle='#182a3d'
    fitText(c,fi,144,at,398)
    c.fillStyle='#34526c'
    c.font=size*.9+'px Arial'
    fitText(c,sv,560,at,446)
  })
}

export function signs(station:Station,line:readonly Station[]){
  const [first,second]=exitBanks(station)
  const shared=station.id===HAKANIEMI&&second
  const left=1+station.entrances.length,right=left+1
  const eastbound=right+1,westbound=eastbound+1,diagram=eastbound+2
  const combined=diagram+1,stripLeft=combined+1,stripRight=stripLeft+1
  const panels=signPanels<number>((c,row,h)=>{
    if(row===0)return stationName(c,0,h,station.fi,station.sv)
    if(row<left){
      const {label}=station.entrances[row-1],bank=second?.[0].includes(label)?second:first
      return exitBoard(c,0,h,[label,bank[1],bank[2]],'↑',0,1024,h,station.fi==='Aalto-yliopisto')
    }
    function landing(y:number,height:number,arrow:'←'|'→'|'↑'){
      if(!shared)return exitBoard(c,y,height,first,arrow)
      exitBoard(c,y,height,first,arrow,0,512,height,true)
      exitBoard(c,y,height,shared,arrow,512,512,height,true)
    }
    if(row===left||row===right||row===combined)return landing(0,h,row===combined?'↑':row===left?'←':'→')
    if(row===stripLeft||row===stripRight){
      const reverse=row===stripRight
      stationName(c,0,h/2,station.fi,station.sv)
      if(shared)landing(h/2,h/2,reverse?'→':'←')
      else platformStrip(c,h/2,h/2,first,second,reverse,1024,1024/h)
      return
    }
    if(row===eastbound||row===westbound)return serviceBoard(c,h,row===eastbound?0:1)
    c.fillStyle='#f7f9fa'
    c.fillRect(0,0,1024,h)
    c.fillStyle='#df4220'
    const margin=512/line.length
    c.fillRect(margin,h/2-4,1024-2*margin,8)
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='bold '+Math.min(h*.21,line.length>8?23:32)+'px Arial'
    line.forEach((stop,j)=>{
      const x=(j+.5)*1024/line.length,here=stop.id===station.id
      c.fillStyle=here?'#ba2713':'#24354a'
      c.beginPath()
      c.arc(x,h/2,here?13:9,0,Math.PI*2)
      c.fill()
      fitText(c,stop.fi,x,h*(j%2?.76:.24),Math.min(2048/line.length-10,2*Math.min(x,1024-x)-12))
      c.fillStyle='#faf9ed'
      c.fillRect(x-4,h/2-4,8,8)
    })
  })
  function ribbon(side:number,x:number,landing:number){
    const towardEnd=(!second||shared)&&x<landing
    return (side>0)!==towardEnd?stripRight:stripLeft
  }
  return {...panels,left,right,eastbound,westbound,diagram,combined,ribbon}
}
