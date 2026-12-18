import {exitBoard,stationName} from '../stations/wayfinding.js'
import {kulosaariSoffit} from '../east/platforms.js'
import {CanvasTexture,Group,Mesh,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace} from 'three'
import {Batch,stationFrame,type Station,type Point,type Obstacle} from '../stations/frame.js'

const iron=0x36454d,steel=0x91a0a5,concrete=0x747476,light=0xfff7dc
function paint(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void){
  if(typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d')!)
  const map=new CanvasTexture(canvas)
  map.wrapS=RepeatWrapping
  map.anisotropy=4
  map.colorSpace=SRGBColorSpace
  return map
}

// Four metres of granite paving. The outside edge is the bottom of the canvas.
function granite(c:CanvasRenderingContext2D){
  c.fillStyle='#726f68'
  c.fillRect(0,0,800,664)
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    const v=(j<6?153:202)+(i*7+j*3)%11
    c.fillStyle=`rgb(${v},${v-1},${v-5})`
    c.fillRect(i*100+1,j*83+1,98,81)
  }
  c.fillStyle='#ffbf27'
  c.fillRect(0,482,800,23)
  for(let j=0;j<4;j++){
    c.fillStyle='#918878'
    c.fillRect(0,516+j*16,800,9)
    c.fillStyle='#f6eee0'
    c.fillRect(0,516+j*16,800,6)
  }
  const shade=c.createLinearGradient(0,0,0,664)
  shade.addColorStop(0,'#141e2c70')
  shade.addColorStop(.58,'#141e2c41')
  shade.addColorStop(.76,'#141e2c00')
  c.fillStyle=shade
  c.fillRect(0,0,800,664)
  // Soft shadow under each transverse steel beam.
  const beam=c.createLinearGradient(0,0,800,0)
  beam.addColorStop(0,'#1b24333b')
  beam.addColorStop(.045,'#1b243300')
  beam.addColorStop(.955,'#1b243300')
  beam.addColorStop(1,'#1b24333b')
  c.fillStyle=beam
  c.fillRect(0,0,800,664)
}

export function createKulosaari(station:Station,quality:'light'|'high',nativeA=false){
  const group=new Group(),obstacles:Obstacle[]=[]
  group.name=station.fi
  const {world,length,half,centre}=stationFrame(station)
  const rows=['','2    Itäkeskus    Östra centrum','1    Keskusta    Centrum',
    '','','Hissi    Hiss','Ei kulkua    Ej genomgång']
  const atlas=paint(1024,128*rows.length,c=>{
    rows.forEach((text,i)=>{
      if(!i)return stationName(c,0,128,station.fi,station.sv)
      if(i===3||i===4)return exitBoard(c,i*128,128,['A','Ukko-Pekan porras','Ukko-Pekkas trappstig'],i===3?'↓':'↑')
      c.font='bold 76px Arial'
      c.textAlign='center'
      c.textBaseline='middle'
      c.fillStyle='#f5faff'
      c.fillRect(0,i*128,1024,128)
      c.fillStyle='#152e44'
      c.fillText(text,512,i*128+66,960)
    })
  })
  const floor=paint(800,664,granite)
  const solid=new Batch(world),glass=new Batch(world),deck=new Batch(world,floor),letters=new Batch(world,atlas)
  const box=solid.box.bind(solid)
  function label(x:number,y:number,z:number,dx:number,dz:number,w:number,h:number,row:number){
    const p=(u:number,v:number):Point=>[x+dx*u*w,y+h*v,z+dz*u*w]
    letters.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[1.35,1.35,1.35,1.35],
      1,.98/rows.length,1-(row+.99)/rows.length)
  }
  // The mapped outer edge stays at deck level. Recess the supporting concrete.
  box(length/2,-1.32,0,length,1.31,6.6,concrete)
  const west=-12,east=100,mid=(east+west)/2,span=east-west
  box(mid,3.54,0,span,.34,4.35,iron)
  kulosaariSoffit(solid,west,east,quality==='high')
  for(const s of [-1,1]){
    deck.quad([0,0,half(0)*s],[length,0,half(length)*s],[length,0,0],[0,0,0],0xffffff,undefined,23)
    box(length/2,-.18,s*3.23,length,.175,.18,0xc0bdb4)
    // The full-length windbreak stands beyond the conductor. Skylights project over it.
    const z=s*7.85
    box(mid,-3.6,z,span,3.57,.23,concrete)
    glass.quad([west,0,z],[east,0,z],[east,3.8,z],[west,3.8,z],0x8dbdc7,[.55,.55,1.2,1.2])
    glass.quad([west,3.85,s*2],[east,3.85,s*2],[east,3.85,s*8.6],[west,3.85,s*8.6],0xb0d2df)
    for(const h of [0,1.25,2.5,3.75])box(mid,h,z,span,.055,.12,steel)
    for(const d of [2.14,5.1,8.6])box(mid,3.74,s*d,span,.16,.09,steel)
    for(let x=west;x<=east;x+=4){
      box(x,-.06,z,.13,3.86,.15,iron)
      box(x,3.39,s*5.35,.15,.4,6.45,iron)
      box(x,3.32,s*2.35,.34,.12,.24,light)
      if(quality==='high'){
        if(x<east)box(x+2,3.79,s*5.35,.047,.07,6.48,steel)
        if(x<east)for(const h of [.64,1.9,3.1])box(x+2,h,z,4,.028,.05,steel)
      }
    }
    // Signs face the train across each track, leaving the glass visible between bays.
    for(const x of [10,34,58,82]){
      box(x,1.43,s*7.72,6,.83,.14,iron)
      label(x,1.47,s*7.64,-s,0,5.89,.75,0)
      for(const d of [-2.7,2.7])box(x+d,2.26,s*7.72,.05,1.5,.05,iron)
    }
  }

  // Paired uprights in the centre of the island, clear of the landing and both door aisles.
  for(let x=12;x<length;x+=8){
    for(const s of [-1,1])box(x,0,s*.14,.12,3.55,.085,iron)
    for(const y of [.12,1,2.42,3.3])box(x,y,0,.12,.115,.26,iron)
    const [px,,pz]=world([x,0,0])
    obstacles.push({stationId:station.id,x:px,z:pz,radius:.2})
    if((x-12)%24===0){
      box(x+3,2.34,0,5.96,.97,.18,iron)
      for(const s of [-1,1]){
        label(x+3,2.83,s*.1,s,0,5.86,.45,0)
        label(x+3,2.39,s*.1,s,0,5.86,.42,s>0?1:2)
      }
      for(const d of [1,5])box(x+d,3.31,0,.05,.23,.05,steel)
    }
  }
  for(const x of [5,27,51,75]){
    box(x,2.5,0,.16,.69,3.96,iron)
    for(const s of [-1,1]){
      label(x+s*.09,2.54,0,0,-s,3.86,.61,s<0?0:x===5?3:4)
      box(x,3.19,s*1.6,.04,.35,.04,steel)
    }
  }

  if(!nativeA){
  // Upper escalator mouths and adjacent lift. The transfer to street level is discrete.
  box(-6,-1.35,0,11.98,.14,6.25,iron)
  box(-6,2.61,0,11.98,.92,6.18,0xb6aea1)
  box(-11.94,-1.21,0,.12,3.82,6.18,0x21343d)
  box(-6,-1.21,2.21,11.98,3.82,1.76,0xb6aea1)
  box(-6,-1.21,-2.93,11.98,3.82,.32,0xb6aea1)
  for(const z of [-2.7,-1.32,.06,1.44,2.84])box(.04,0,z,.12,2.65,.095,steel)
  // Two escalators and a stair disappear behind the rail bed. Stop the visible run
  // above the shared formation and close the sightline with a dark return.
  box(-2.87,-1.21,-.65,.12,3.82,4.14,0x243741)
  for(const z of [-2,-.64,.74]){
    box(-1.51,2.55,z,2.95,.06,.12,light)
    for(let i=0;i<8;i++){
      box(-.17-i*.34,-.16-i*.15,z,.34,.15,1.25,steel)
      box(-.025-i*.34,-.023-i*.15,z,.05,.016,1.25,i?iron:0xfabf2e)
    }
    for(const d of [-.61,.61]){
      const a=z+d
      solid.quad([.12,0,a],[-2.8,-1.2,a],[-2.8,-.25,a],[.12,.95,a],steel,[.5,.2,.4,1])
      solid.quad([.12,.92,a],[-2.8,-.28,a],[-2.8,-.2,a],[.12,1,a],iron)
      box(.12,0,a,.13,.98,.08,steel)
      box(.19,.74,a,.02,.08,.05,0x71edb7)
    }
  }
  box(.015,.01,2.12,.05,2.53,1.45,iron)
  for(const z of [1.82,2.47])box(.056,.02,z,.04,2.2,.62,steel)
  label(.08,2.27,2.13,0,-1,1.25,.31,5)
  box(.03,2.67,0,.19,.76,5.92,iron)
  label(.14,2.72,0,0,-1,5.82,.66,4)
  }
  // Guard the east end in front of the mapped emergency stair.
  for(const z of [-3,-1,1,3])box(length-.1,0,z,.08,1.19,.08,steel)
  for(const h of [.15,.67,1.17])box(length-.1,h,0,.08,.06,6,steel)
  box(length-.1,.69,0,.1,.4,2.24,iron)
  label(length-.16,.72,0,0,1,2.18,.34,6)

  const release=[solid,deck,letters,glass].map(batch=>batch.finish(group))
  const panes=group.children.at(-1)
  if(panes instanceof Mesh&&panes.material instanceof MeshBasicMaterial){
    panes.material.transparent=true
    panes.material.opacity=.26
    panes.material.depthWrite=false
    panes.material.forceSinglePass=true
  }
  return {group,centre,obstacles,dispose(){
    group.removeFromParent()
    for(const free of release)free()
    group.clear()
    floor?.dispose()
    atlas?.dispose()
  }}
}
