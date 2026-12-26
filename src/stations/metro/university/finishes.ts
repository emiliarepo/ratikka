import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Batch,finishEach,type Point} from '../../parts/platforms/frame.js'
import {paint,polished} from '../../parts/platforms/finishes.js'
import {signPaper} from '../../parts/platforms/symbols.js'
import {exitBoard,fitText,stationName,signSymbol,metroRed} from '../../parts/platforms/wayfinding.js'
import {universityBank as bank} from './public-fit.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import {brushed,landingCeiling,mirrorGleam,neonGlass,slabGleam,vitrineGleam} from './gleam.js'
import {dress} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'

type Draw=CanvasRenderingContext2D
function grating(c:Draw){
  c.fillStyle='#252427';c.fillRect(0,0,512,512)
  for(let i=0;i<512;i+=8){
    c.fillStyle='#646263';c.fillRect(i,0,1.9,512)
    c.fillStyle='#8c8a83';c.fillRect(0,i,512,1.1)
  }
  for(const [w,color] of [[8,'#1c1c1e'],[5,'#c7c1b6'],[2,'#efe6d4']] as const){
    c.fillStyle=color;c.fillRect(0,0,w,512);c.fillRect(0,0,512,w)
  }
}
function panels(c:Draw){
  c.fillStyle='#e2dfd8';c.fillRect(0,0,512,512)
  c.fillStyle='#46413f'
  for(let i=0;i<512;i+=6.4)for(let j=0;j<512;j+=6.4)c.fillRect(i,j,2.1,2.1)
  c.fillStyle='#968e85';c.fillRect(0,0,4,512);c.fillRect(0,0,512,4)
  c.fillStyle='#fffbec';c.fillRect(4,4,2,512);c.fillRect(4,4,512,2)
}
export const platformBoard={width:3.88,height:.636}
export const trackBoard={width:8,height:.62}
export const landingStrip={width:7.84,height:.619}

function boards(c:Draw){
  for(const [i,[fi,sv]] of [['Vuosaari/Mellunmäki','Nordsjö/Mellungsbacka'],['Tapiola/Kivenlahti','Hagalund/Stensvik']].entries()){
    const track=String(i+1)
    for(const landing of [false,true]){
      const y=160*(i+(landing?2:0)),left=i===1&&landing
      const {width,height}=landing?platformBoard:trackBoard
      const w=160*width/height,x=left?87:12
      c.save()
      c.translate(0,y)
      c.scale((landing?840:1536)/w,1)
      c.fillStyle=signPaper;c.fillRect(0,0,w,160)
      if(landing){
        c.fillStyle=metroRed;c.fillRect(0,0,w,79)
        c.fillStyle='white';c.font=(i?'650':'450')+' 61px Manrope,Arial'
        fitText(c,i?'Helsingin yliopisto':'Helsingfors universitet',18,61,w-36)
        signSymbol(c,left?'←':'→',left?0:w-79,81,79)
      }else stationName(c,0,79,'Helsingin yliopisto','Helsingfors universitet',w,2*width/height)
      c.fillStyle='#007ac9';c.fillRect(x,81,78,79)
      c.fillStyle='white';c.font='650 64px Manrope,Arial';c.fillText(track,x+20,144)
      c.fillStyle='#16171b';c.font='650 33px Manrope,Arial';c.fillText(fi,x+99,115)
      c.font='450 33px Manrope,Arial';c.fillText(sv,x+99,151)
      if(!landing){
        c.fillStyle=metroRed;c.fillRect(633,86,104,68);c.fillRect(747,86,104,68)
        c.fillStyle='#fff';c.font='650 52px Manrope,Arial'
        c.fillText('M1',643,139);c.fillText('M2',757,139)
      }
      c.restore()
    }
  }
  landingBoard(c,platformBoard,640)
}

export function landingBoard(c:Draw,{width,height}=landingStrip,y=0){
  const aspect=2*width/height
  stationName(c,y,79,'Helsingin yliopisto','Helsingfors universitet',1536,aspect)
  exitBoard(c,y+80,80,['A-G','Kaisaniemenkatu','Kajsaniemigatan',['tram','bus']],'↑',0,1536,1536/aspect,true)
}

function gallery(c:Draw){
  boards(c)
  for(const [i,[fi,sv,col,ink]] of [
    ['SAARISTO','Skärgården','#6094a7','#123450'],['Kesäyöt','Sommarnätter','#48294a','#e98367'],
    ['M E R I','Havet','#b8e4da','#385359'],['KASVIT','Växter','#eddfa7','#254635'],
  ].entries()){
    const x=i*384
    c.save()
    c.beginPath();c.rect(x,803,383,365);c.clip();c.translate(x,803)
    const light=c.createLinearGradient(0,0,0,365)
    light.addColorStop(0,col);light.addColorStop(.82,i%2?'#dca595':'#fff4c0')
    c.fillStyle=light;c.fillRect(0,0,384,365)
    c.fillStyle='#ffe5ad';c.beginPath();c.arc(253,168,75,0,Math.PI*2);c.fill()
    c.fillStyle=ink
    for(let j=0;j<20;j++){
      const n=(j*31)%20,u=n*21-25,h=145+Math.cos(j*11)*46
      c.beginPath()
      if(i===3)c.ellipse(u,h+41,13,91,Math.sin(j)*.81,0,Math.PI*2)
      else if(i===1)c.rect(u,h+49,23,230)
      else c.ellipse(u,h+153,116,48,Math.cos(j)*.082,0,Math.PI*2)
      c.fill()
    }
    if(i===1){
      c.fillStyle='#fff1bc'
      for(let j=0;j<81;j++)c.fillRect((j*44)%380,260+j*73%106,4,8)
    }else{
      c.fillRect(0,304,384,61)
      for(let j=0;j<70;j++){
        c.fillStyle=j%3?'#dff6ea81':ink;c.fillRect((j*91)%384,313+j*13%56,22+j%44,2)
      }
    }
    c.fillStyle=i===1?'white':ink;c.font='bold 54px Georgia';c.fillText(fi,24,71,338)
    c.font='italic 31px Georgia';c.fillText(sv,24,109)
    c.restore()
  }
  c.fillStyle='#10171b';c.fillRect(0,1168,1536,368)
  c.fillStyle='#ffe9b6';c.font='bold 108px Georgia';c.fillText('Helsinki',61,1312)
  c.font='italic 77px Georgia';c.fillText('Helsingfors',64,1410)
  c.fillStyle='#fad19c';c.fillRect(68,1451,538,3)
  for(let i=0;i<58;i++){
    const x=698+15*i,h=Math.floor(24+113*(1+Math.cos(i*.32)))
    c.fillStyle=i%4?'#5e8a91':'#a66e54';c.fillRect(x,1536-h,15,h)
    c.fillStyle='#ffecb6'
    for(let y=1551-h;y<1536;y+=22)c.fillRect(x+4,y,6,9)
  }
}
function safety(c:Draw){
  c.fillStyle='#171d1e';c.fillRect(0,0,512,768)
  c.fillStyle='#127453';c.fillRect(9,8,494,241)
  c.fillStyle='white';c.font='bold 198px Arial';c.fillText('↑',44,188)
  c.fillRect(304,42,121,170);c.fillStyle='#127453';c.lineWidth=18;c.strokeStyle='#127453'
  c.beginPath();c.arc(359,78,17,0,2*Math.PI);c.fill()
  c.beginPath();c.moveTo(332,90);c.lineTo(376,161);c.lineTo(347,206);c.stroke()
  c.beginPath();c.moveTo(292,134);c.lineTo(330,103);c.lineTo(400,136);c.lineTo(452,132);c.stroke()
  c.beginPath();c.moveTo(367,146);c.lineTo(331,165);c.lineTo(275,152);c.stroke()
  c.fillStyle='white';c.fillRect(8,264,496,496)
  c.fillStyle='#b42219';c.fillRect(18,274,238,238)
  c.fillStyle='#1153ac';c.fillRect(256,274,238,238)
  c.fillStyle='white';c.fillText('↓',317,453)
  c.fillRect(64,302,129,34);c.fillRect(79,345,96,74);c.fillRect(93,415,73,71)
  c.fillStyle='#182a41';c.textAlign='center'
  for(const [i,v] of ['Hätäpysäytys','Nödstopp','Emergency Stop'].entries()){
    c.font=(i?'':'bold ')+'58px Arial';c.fillText(v,256,582+i*71,468)
  }
}

export function finishes({frame:{world,half,length},maps,group}:PlatformInterior){
  const mesh=paint(512,512,grating),panel=paint(512,512,panels),pictures=paint(1536,1536,gallery)
  const emergency=paint(512,768,safety)
  const grid=new Batch(world,mesh),screen=new Batch(world,panel),art=new Batch(world,pictures)
  const safetySigns=new Batch(world,emergency)
  const [x,,z]=world([0,0,0]),[u,,v]=world([length,0,0])
  const dir=[(u-x)/length,(v-z)/length]
  const stone=Batch.platformFloor(world,maps.floor,([x,,z])=>[x/2.4,Math.sign(z)*(half(x)-Math.abs(z))/2.4])
  const glass=new Batch(world,maps.stone,undefined,([x,y,z])=>[Math.sign(z)*(1+x),y])
  function board(a:Point,b:Point,h:number,row:number){
    const t=(p:Point):Point=>[p[0],p[1]+h,p[2]]
    art.quad(a,b,t(b),t(a),0xffffff,undefined,row===2||row===3?840/1536:1,158/1536,(1377-160*row)/1536)
  }
  const mirror=new Batch(world,pictures,undefined,([x,,z])=>[x,z])
  const vitrine=new Batch(world,maps.stone,undefined,([,y,z])=>[z,y])
  return {grid,screen,art,safetySigns,stone,glass,mirror,vitrine,board,*finishing(centre:number){
    const slabs=polished(stone,group,dir,slabGleam)
    const panes=polished(glass,group,dir,neonGlass)
    const silver=polished(mirror,group,dir,mirrorGleam(centre))
    const display=polished(vitrine,group,dir,vitrineGleam(centre))
    const release=[slabs,panes,silver,display,...yield* finishEach([grid,screen,art,safetySigns],group)]
    return ()=>{release.forEach(f=>f());for(const m of [mesh,panel,pictures,emergency])m.dispose()}
  }}
}

export function mirrorCeiling(group:Group,axis:readonly number[],at:(s:number,w:number,h:number)=>Point,
  length:number,sign:number){
  const label=typeof document==='undefined'?undefined:paint(1536,160,landingBoard)
  const ceiling=new Batch(([s,h,w])=>at(s,w,h),label,undefined,([s,,w])=>[s,w])
  const {throat,wing,apronCentre,apronHalf}=bank
  const l=apronCentre-apronHalf,r=apronCentre+apronHalf,h=3.546
  ceiling.quad([0,h,l],[throat,h,l],[throat,h,r],[0,h,r],0xffffff)
  ceiling.quad([throat,h,l-wing],[length,h,l-wing],[length,h,r+wing],[throat,h,r+wing],0xffffff)
  const done=polished(ceiling,group,[...axis],landingCeiling(sign))
  return ()=>{done();label?.dispose()}
}

export function brushedSteel(group:Group){
  group.traverse(mesh=>{
    if(!(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)||mesh.material.transparent||mesh.material.map)return
    steady(dress(mesh.material,{colorNode:brushed}))
  })
}
