import {complete,type Work} from '../../../core/works.js'
import {Mesh,MeshBasicMaterial,type Group,type Texture} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {paintAhead} from '../../../render/drawn.js'
import {batchArtwork,terrazzoPainter} from '../../parts/platforms/finishes.js'
import {initialLevel} from '../../../render/levels.js'
import {painted} from '../../../render/dress.js'
import {trodden} from '../../parts/platforms/surfaces.js'
import {gleam} from '../../parts/platforms/gleam.js'
import {busGleam,eastGleam,islandGleam,terminalGleam,westGleam} from './gleam.js'

type World=(p:Point)=>Point
type Surface='bus'|'island'|'west'|'east'|'terminal'

const ultra=initialLevel.passes===3

export function polishedFloor(group:Group,world:World,surface:Surface,exit?:Texture){
  const floor=group.children.at(-1)
  if(!(floor instanceof Mesh&&floor.material instanceof MeshBasicMaterial&&floor.material.map))return
  const [x,,z]=world([0,0,0]),[u,,v]=world([1,0,0])
  gleam(floor.material,[u-x,v-z],surface==='west'?westGleam(exit):{bus:busGleam,island:islandGleam,east:eastGleam,terminal:terminalGleam}[surface],ultra&&surface==='island'?trodden(painted,8,.1):painted)
}

let sharedShopImprint:{map:ReturnType<typeof batchArtwork>;refs:number}|undefined
function acquireShopImprint(){
  if(typeof document==='undefined')return undefined
  if(!sharedShopImprint){
    const n=6
    const map=batchArtwork(768,384*n,c=>{
      let seed=412
      const random=()=>(seed=Math.imul(seed,16807)>>>0)/4294967296
      const ink=['#234665','#d4cda3','#60788a','#f7f2de','#293439','#cb5537','#cba35b','#9db8a1','#bfc9ce']
      for(let i=0;i<n;i++){
        c.save();c.translate(0,(n-i-1)*384)
        const glow=c.createLinearGradient(0,0,0,384)
        glow.addColorStop(0,'#fffae7');glow.addColorStop(.21,i%2?'#727273':'#ded4ba')
        glow.addColorStop(.7,'#4c4540');glow.addColorStop(1,'#979282')
        c.fillStyle=glow;c.fillRect(0,0,768,384)
        for(let j=0;j<7;j++){
          c.fillStyle='#fffeed';c.fillRect(128*j,13,106,5)
          c.fillStyle='#fbefd7';c.fillRect(100*j+55,29,53,3)
        }
        const bays=[4,5,7,5,6,7][i],shelves=[5,3,4,4,3,5][i]
        const w=768/bays
        for(let j=0;j<bays;j++){
          const x=j*w
          if(i===2||i===4){
            c.fillStyle=i===2?'#724f3d':'#40404a';c.fillRect(x,55,w,60)
            c.fillStyle='#ffcb84';c.fillRect(x+6,108,w-12,7)
            c.fillStyle=i===2?'#e1ba8d':'#c5c6cf';c.fillRect(x,116,w,202)
            c.fillStyle='#28292d'
            if(i===2){
              c.fillRect(x+16,64,w-32,34)
              c.fillRect(x+33,160,w-58,68)
              c.fillStyle='#d9b795'
              for(let b=0;b<3;b++)c.fillRect(x+24,69+8*b,w-49-12*random(),3)
              c.fillStyle='#8b7b68';c.fillRect(x,232,w,86)
              c.fillStyle='#f3c683';c.fillRect(x,228,w,4)
              for(let b=0;b<4;b++){
                c.fillStyle='#e2d7ca';c.fillRect(x+5+b*33,207,17,20)
                c.fillStyle='#453026';c.fillRect(x+5+b*33,207,17,4)
              }
            }else{
              c.fillRect(x,138,w,4)
              const t=ink[(j+3)%ink.length]
              c.fillStyle=t
              c.beginPath()
              for(const [a,y] of [[.5,141],[.14,161],[.05,227],[.21,232],[.25,197],[.25,287],[.75,287],[.75,197],[.79,232],[.95,227],[.86,161]])
                c.lineTo(x+a*w,y)
              c.closePath();c.fill()
              c.fillStyle='#d5ccba';c.fillRect(x+w*.4,152,w*.2,13)
            }
            continue
          }
          if(i===3&&j%3===0){
            c.fillStyle='#22242d';c.fillRect(x,31,w,296)
            c.fillStyle='#a1b6bb';c.fillRect(x+7,41,w-14,277)
            c.fillStyle='#eee4bd';c.fillRect(x+12,44,3,267)
            continue
          }
          if((j+2*i)%5===1){
            c.fillStyle=i%2?'#343939':'#786d5a';c.fillRect(x,57,w,262)
            c.fillStyle='#e6dcc0';c.fillRect(x,60,w,7)
            for(let k=0;k<4;k++){
              c.fillStyle=ink[(i+k+j)%ink.length];c.fillRect(x+k*w*.24,102,w*.22,134+46*random())
            }
            continue
          }
          for(let l=0;l<shelves;l++){
            const bottom=317-251*l/shelves
            c.fillStyle='#302f2c';c.fillRect(x,bottom,w,10)
            c.fillStyle='#b7baa8';c.fillRect(x,bottom-5,w,5)
            for(let a=3;a<w-12;){
              const width=6+random()*(i%2?7:31),h=(.39+random()*.43)*251/shelves
              c.fillStyle=ink[Math.floor(random()*ink.length)]
              c.fillRect(x+a,bottom-h-5,Math.min(w-a,width),h)
              c.fillStyle='rgba(255,255,255,.55)';c.fillRect(x+a+1,bottom-h,Math.min(w-a,width)*.69,2)
              a+=width+1
            }
          }
          c.fillStyle='#635946';c.fillRect(x,56,3,270)
        }
        const light=c.createLinearGradient(0,0,768,218)
        for(const [a,b] of [[0,.22],[.26,.04],[.48,.21],[.53,.1],[.81,.03],[1,.4]])
          light.addColorStop(a,'rgba(207,227,233,'+b+')')
        c.fillStyle=light;c.fillRect(0,0,768,384)
        c.restore()
      }
    })
    sharedShopImprint={map,refs:0}
  }
  sharedShopImprint.refs++
  return sharedShopImprint.map
}
function releaseShopImprint(){
  if(!sharedShopImprint)return
  if(--sharedShopImprint.refs>0)return
  const {map}=sharedShopImprint
  sharedShopImprint=undefined
  map.dispose()
}

export function shopWindows(world:World,art:Batch,y:number){
  const n=6
  const imprint=acquireShopImprint()
  const window=new Batch(world,imprint)
  function bay(p:(t:number,h:number,inset:number)=>Point,index:number,width:number){
    const row=index%n,colour=[0x304147,0x211e21,0xc0ad8e,0x282f3e,0xeee9da,0x635b4d][row]
    const rect=(a:number,b:number,h:number,H:number,x:number,color:number)=>
      art.quad(p(a,h+y,x),p(b,h+y,x),p(b,H+y,x),p(a,H+y,x),color,[.69,.75,.98,1])
    window.quad(p(0,y+.11,.066),p(width,y+.11,.066),p(width,y+3.06,.066),p(0,y+3.06,.066),
      0xffffff,[.46,.65,1.08,.94],1,.992/n,(row+.004)/n)
    for(const t of [0,.333,.666]){
      const x=t*width
      rect(x,x+.049,0,3.07,.101,0x44494c)
      rect(x+.004,x+.016,.13,3.05,.112,0xa9aea9)
      rect(x+.046,x+.333*width,1.13,1.17,.094,0xa3afb1)
    }
    rect(0,width,0,.14,.118,0x5b5e5e)
    rect(0,width,3.04,3.65,.095,colour)
    rect(.06,width-.06,3.01,3.042,.125,0xfffeec)
  }
  return {bay,finish(group:Group){
    const release=window.finish(group)
    return ()=>{release();if(imprint)releaseShopImprint()}
  }}
}

export function hallMaterials(world:World,hall:Exclude<Surface,'island'>,incline=world){
  const stone=typeof document==='undefined'?undefined:batchArtwork(512,512,function*(c){
    yield* terrazzoPainter().drawing(c)
    c.fillStyle='rgba(184,180,171,.47)';c.fillRect(0,0,512,512)
    if(hall==='terminal'){
      c.fillStyle='rgba(65,62,54,.36)'
      for(let i=0;i<512;i+=64){
        c.fillRect(0,i,512,1.8)
        for(let j=i%128;j<512;j+=128)c.fillRect(j,i,1.8,64)
      }
    }
  })
  const {shadow,finishing:contact}=contactShadows(world)
  const grid=stone&&batchArtwork(512,512,function*(c){
    yield* paintAhead(stone)
    c.fillStyle=hall==='west'?'#fdfdfa':'#56594f';c.fillRect(0,0,512,512)
    for(let i=0;i<512;i+=256)for(let j=0;j<512;j+=256){
      c.fillStyle='#faf9f7';c.fillRect(i+2,j+2,252,252)
      c.globalAlpha=.33;c.drawImage(stone.image,i+5,j+5,246,246);c.globalAlpha=1
    }
    c.fillStyle=hall==='west'?'#373a42':'#707478'
    for(let i=6;i<512;i+=8)for(let j=6;j<512;j+=8)c.fillRect(i,j,3,hall==='west'?6:3)
  })
  const steel=hall==='west'&&stone?batchArtwork(256,256,c=>{
    c.fillStyle='#f9f8f6';c.fillRect(0,0,256,256)
    for(let x=0;x<256;x+=16)for(let y=0;y<256;y+=16){
      c.fillStyle='#85878b';c.fillRect(x+3,y+3,11,11)
      c.fillStyle='#343235';c.fillRect(x+4,y+4,9,9)
      c.fillStyle='#dad9d7';c.fillRect(x+3,y+14,11,1)
    }
  }):undefined
  const floor=new Batch(world,stone,undefined,([a,,b])=>[a/2,b/2])
  const ceiling=new Batch(world,grid,undefined,([a,,b])=>[a/1.6,b/1.6])
  const wave=new Batch(incline,steel,undefined,([a,,b])=>[a/.77,b/.74])
  function finish(group:Group,exit?:Texture){
    const cleanup=[floor.finish(group)]
    polishedFloor(group,world,hall,exit)
    cleanup.push(ceiling.finish(group))
    cleanup.push(complete(contact(group)))
    return ()=>{for(const drop of cleanup)drop();stone?.dispose();grid?.dispose();steel?.dispose()}
  }
  return {floor,ceiling,wave,finish,shadow}
}

export function pillar(batch:Batch,s:number,d:number,y:number,r:number){
  const at=(a:number,h:number,radius:number):Point=>[s+radius*Math.cos(a),y+h,d+radius*Math.sin(a)]
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,b=a+Math.PI/20
    const glint=(t:number)=>.23+.46*Math.cos(t)**2+1.38*Math.cos(4*t+.45)**22
    const plaster=(t:number)=>.67+.23*Math.cos(t)
    const panel=(low:number,top:number,radius:number,tint:number,light:(t:number)=>number,q:number,k:number)=>{
      batch.quad(at(a,low,radius),at(b,low,radius),at(b,top,radius),at(a,top,radius),tint,
        [light(a)*q,light(b)*q,light(b)*k,light(a)*k])
    }
    panel(0,.044,r+.02,0x777978,glint,.5,1.15)
    panel(.044,.92,r+.019,0xc0bfbb,glint,.92,1.12)
    panel(.92,.933,r+.02,0xcacbc7,glint,1.18,.79)
    panel(.933,2.82,r,0xe4e0d9,plaster,.89,1.22)
    panel(2.82,3.77,r,0xe4e0d9,plaster,1.22,.71)
  }
}

export function validator(batch:Batch,s:number,d:number,h:number){
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,b=a+Math.PI/8
    const point=(t:number,y:number,r:number):Point=>[s+r*Math.cos(t),h+y,d+r*Math.sin(t)]
    const steel=(t:number)=>.58+.29*Math.cos(t)+.77*Math.sin(3*t)**8
    for(const [lo,hi,r] of [[0,.033,.116],[.033,1.31,.077]]){
      batch.quad(point(a,lo,r),point(b,lo,r),point(b,hi,r),point(a,hi,r),0xc4c4bf,
        [steel(a)*.71,steel(b)*.71,steel(b),steel(a)])
    }
  }
  batch.box(s,h+1.303,d,.11,.015,.11,0xc0c0be)
  batch.box(s,h+.922,d,.194,.337,.207,0x07549c)
  for(const side of [-1,1]){
    const p=(u:number,y:number,z:number):Point=>[s+side*u,h+y,d+z]
    batch.box(s+.102*side,h+.983,d,.019,.214,.178,0x122135)
    batch.box(s+.114*side,h+1.11,d,.008,.035,.126,0x49a3df)
    batch.box(s+.114*side,h+1.167,d,.008,.012,.097,0x89ecbc)
    batch.box(s+.134*side,h+.931,d,.097,.04,.205,0x0061b0)
    batch.quad(p(.11,.992,-.091),p(.188,.956,-.091),p(.188,.956,.091),p(.11,.992,.091),0x127dcc)
    batch.box(s+.159*side,h+.968,d,.031,.009,.074,0xb7d2ef)
    for(const z of [-.107,.107])batch.box(s+.127*side,h+.953,d+z,.048,.29,.017,0x0764ac)
  }
}

let sharedShadow:{map:ReturnType<typeof batchArtwork>;refs:number}|undefined
function acquireContactShadow(){
  if(typeof document==='undefined')return
  if(!sharedShadow){
    sharedShadow={refs:0,map:batchArtwork(128,128,c=>{
      const radial=c.createRadialGradient(64,64,0,64,64,64)
      radial.addColorStop(0,'rgba(24,21,20,.75)')
      radial.addColorStop(.38,'rgba(28,26,27,.48)')
      radial.addColorStop(1,'rgba(24,21,20,0)')
      c.fillStyle=radial;c.fillRect(0,0,128,128)
    })}
  }
  sharedShadow.refs++
  const entry=sharedShadow
  let released=false
  return {map:entry.map,release(){
    if(released)return
    released=true
    if(--entry.refs>0)return
    if(sharedShadow===entry)sharedShadow=undefined
    entry.map.dispose()
  }}
}

export function contactShadows(world:(p:Point)=>Point){
  const shade=acquireContactShadow()
  const shadows=new Batch(world,shade?.map)
  const shadow=(s:number,d:number,h:number,w:number,r=w)=>{
    if(shade)shadows.quad([s-w,h,d-r],[s+w,h,d-r],[s+w,h,d+r],[s-w,h,d+r],0xffffff)
  }
  return {shadow,finish:(group:Group)=>complete(finishing(group)),finishing}
  function* finishing(group:Group):Work<()=>void>{
    const release=shade?yield* shadows.finishing(group,.86):undefined
    return ()=>{release?.();shade?.release()}
  }
}

export function blueGlass(){
  if(typeof document==='undefined')return
  const width=1792,height=224
  return batchArtwork(width,height,function*(c){
    const pixels=c.createImageData(width,height)
    let seed=21733
    const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
    const grain=Float32Array.from({length:65536},noise)
    const field=(u:number,v:number)=>{
      const x=Math.floor(u),y=Math.floor(v)
      const l=x&255,r=(x+1)&255,a=(y&255)*256,b=((y+1)&255)*256
      const t=u-x,s=v-y
      const f=t*t*(3-2*t),g=s*s*(3-2*s)
      return (grain[a+l]*(1-f)+grain[a+r]*f)*(1-g)+(grain[b+l]*(1-f)+grain[b+r]*f)*g
    }
    const sea=(u:number,v:number)=>{
      let sum=0,amp=1
      for(let j=0;j<6;j++){
        sum+=amp*field(u,v)
        const x=u*1.67-v*1.23
        v=u*1.23+v*1.67
        u=x
        amp*=.57
      }
      return sum
    }
    for(let i=0;i<width*height;i++){
      if(i%3584===0)yield
      const x=i%width,y=Math.floor(i/width)
      const u=x/75,v=y/77
      const a=sea(u*.91,v*.92),b=sea(u+.57,v+4)
      const ridge=sea(u*1.17+.59*a,v*1.76+b+.3*field(u*2.4,v*4))
      const surf=sea(u*1.62+b,v*3.65+ridge+.93*a)
      const tide=.5+.46*Math.cos(.82*u+v*.49+1.23*a)
      const crest=1.28-.38*Math.sin(1.7*u)-.8*a-.34*b-.12*surf
      const spray=Math.exp(-((v-crest)**2)*1.62)*(.36+.83*tide)
      const glint=Math.max(0,1-Math.abs(ridge-.26*surf)*11)
      const foam=Math.max(0,.52+.71*surf+.35*noise())
      const t=spray*(26+66*foam)+163*glint**3*foam*(spray+.21)+44*ridge+31*b+noise()*12
      pixels.data.set([6+t*1.17,25+t*1.54,57+t*1.97,255],i*4)
    }
    c.putImageData(pixels,0,0)
    for(let i=42;i<width;i+=128){
      const cone=c.createRadialGradient(i,7,0,i,25,48)
      cone.addColorStop(0,'rgba(189,224,255,.43)');cone.addColorStop(1,'rgba(72,144,238,0)')
      c.fillStyle=cone;c.fillRect(i-50,0,100,86)
    }
  })
}
