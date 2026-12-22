import {CanvasTexture,type Group,Mesh,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace,type Texture} from 'three'
import {HAKANIEMI} from '../east/hakaniemi-access.js'
import {platformStrip,exitBanks,exitBoard,fitText,stationName} from './wayfinding.js'
import {Batch,type Point,type Station} from './frame.js'
import {complete,type Steps} from '../../view/works.js'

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

export function paint(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d')!)
  return stationTexture(canvas)
}

// Batch binds maps and reflections automatically. Standalone meshes need
// bindArtwork. Call paintPending before sampling a deferred map in another canvas or shader.
export function batchArtwork(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>Steps|void){
  if(typeof matchMedia!=='function')return paint(w,h,ctx=>{const steps=draw(ctx);if(steps)complete(steps)})
  const canvas=document.createElement('canvas'),map=stationTexture(canvas)
  Batch.paintOnFirstDraw(map,()=>{
    canvas.width=w
    canvas.height=h
    return draw(canvas.getContext('2d')!)
  })
  return map
}

function stationTexture(canvas:HTMLCanvasElement){
  const map=new CanvasTexture(canvas)
  map.wrapS=map.wrapT=RepeatWrapping
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  return map
}

export function destinationList(c:CanvasRenderingContext2D,y:number,w:number,h:number,lines:string[]){
  const pane=c.createLinearGradient(0,y,0,y+h)
  pane.addColorStop(0,'#1c3465');pane.addColorStop(.24,'#0c2255');pane.addColorStop(1,'#081638')
  c.fillStyle=pane;c.fillRect(0,y,w,h)
  c.fillStyle='#d7edff';c.textAlign='left';c.textBaseline='middle'
  const step=h/lines.length
  c.font='bold '+Math.round(step*.66)+'px Arial'
  lines.forEach((s,i)=>fitText(c,s,w*.025,y+(i+.5)*step,w*.94))
}

export function nameplate(fi:string,sv:string){
  if(typeof document!=='undefined')return paint(1024,96,c=>stationName(c,0,96,fi,sv))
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
    c.putImageData(pixels,0,0)
  }
  return {draw,drawing,noise}
}

export function terrazzo(){
  const {draw,noise}=terrazzoPainter()
  return {stone:paint(512,512,draw),noise}
}

export function finishes(){
  const {stone,noise}=terrazzo()
  const floor=paint(512,512,c=>{
    c.fillStyle='#b9b9b9'
    c.fillRect(0,0,512,512)
    for(let x=0;x<512;x+=64)for(let y=0;y<512;y+=64){
      const v=Math.floor(243+noise()*12)
      c.fillStyle='rgb('+v+','+v+','+v+')'
      c.fillRect(x,y,63,63)
    }
    c.globalAlpha=.11
    c.drawImage(stone.image,0,0)
  })
  const tactile=paint(128,64,c=>{
    c.fillStyle='#ebba60'
    c.fillRect(0,0,128,64)
    for(let x=8;x<128;x+=16)for(let y=8;y<64;y+=16){
      c.fillStyle='#987042'
      c.fillRect(x-4,y-3,9,8)
      c.fillStyle='#ffe397'
      c.fillRect(x-4,y-4,8,7)
    }
  })
  return {stone,floor,tactile}
}

// Direction signs name the HSL services rather than the artificial ends
// of the playable segment. The map below still shows only playable stops.
const termini=[
  [['Vuosaari','Nordsjö'],['Mellunmäki','Mellungsbacka']],
  [['Kivenlahti','Stensvik'],['Tapiola','Hagalund']]
] as const

export function polished(batch:Batch,group:Group,axis:readonly number[],body:string,opacity=1,reflection?:Texture){
  const dispose=batch.finish(group,opacity,reflection),mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial&&mesh.material.map){
    mesh.material.customProgramCacheKey=()=>body
    mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.stationAxis={value:axis}
      if(reflection)shader.uniforms.stationSign={value:reflection}
      shader.vertexShader='uniform vec2 stationAxis; varying vec3 eyeRay;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 delta = position + modelViewMatrix[3].xyz * mat3(modelViewMatrix);
        eyeRay = vec3(dot(delta.xz,stationAxis),delta.y,dot(delta.zx,stationAxis*vec2(1.,-1.)));
        `)
      shader.fragmentShader=(reflection?'uniform sampler2D stationSign;':'')+'varying vec3 eyeRay;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',body+'\n#include <opaque_fragment>')
    }
  }
  return dispose
}

export function signPanels<T>(draw:(c:CanvasRenderingContext2D,plate:T,h:number)=>void){
  const entries:{plate:T;edge:Point[];h:number}[]=[]
  function strip(edge:Point[],h:number,plate:T){entries.push({plate,edge,h})}
  function face(a:Point,b:Point,h:number,plate:T){strip([a,b],h,plate)}
  const finish=(group:Group,world?:(p:Point)=>Point,light?:number[])=>complete(finishing(group,world,light))
  function* finishing(group:Group,world:(p:Point)=>Point=p=>p,light?:number[]):Steps<()=>void>{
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
    const n=rows.size
    const band=Math.min(192,Math.floor(4096/n))
    const map=batchArtwork(1024,band*n,function*(c){
      for(const {plate,index,height} of rows.values()){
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
    for(const {edge,h,index,length} of signs){
      const offset=(index+1/band)/n
      let u=0
      for(let j=1;j<edge.length;j++){
        const a=edge[j-1],b=edge[j],end=u+dist(a,b)/length
        panels.quad(a,b,[b[0],b[1]+h,b[2]],[a[0],a[1]+h,a[2]],0xffffff,light,end,(1-2/band)/n,offset,u)
        u=end
      }
    }
    const dispose=yield* panels.finishing(group)
    return ()=>{dispose();map.dispose()}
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
