import {CanvasTexture,LinearMipmapLinearFilter,MeshBasicMaterial,RepeatWrapping,SRGBColorSpace,BufferAttribute,type Group} from 'three'
import {Batch,group,paint,type Ink,type Point} from '../view/mesh.js'
import type {Berth} from './berths.js'
import {ROW,drawDial,status,timeOf,type Departure,type Departures} from './departures.js'
import type {Work} from './ground-cuts.js'
import {roomLight} from './hall-light.js'
import {glowing,type StationBatch} from './station-batch.js'

type Place=(u:number,v:number,h:number)=>Point
/** How far shops reach into the hall from its long walls. */
const DEPTH=2.9,WEST=-11.24,EAST=59.64
const pale=0xc3beb4,rib=0xaaa59b,black=0x1d2022,dark=0x505256,gold=0xb98a45,cream=0xf2e6cf

// The hall is 9.6 m to a tile: warm grey stone with broad diagonal bands.
const TILE=9.6
function stone(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d')
  if(!c)throw Error('The Pasila floor requires a 2D canvas context')
  c.fillStyle='#877f75'
  c.fillRect(0,0,512,512)
  let seed=7
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
  for(let j=0;j<32;j++)for(let i=0;i<16;i++){
    const band=(i*2+j)%16<6?0:1,n=(band?166:139)+random()*12-6
    c.fillStyle=`rgb(${Math.round(n)},${Math.round(n*.955)},${Math.round(n*.89)})`
    c.fillRect(i*32+1,j*16+1,31,15)
  }
  const map=new CanvasTexture(canvas)
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  return map
}

// Trades and colours are ours. The real shops change, and their names are trademarks.
const shops:[string,string,number][]=[
  ['KAHVILA · KAFÉ','#e9c77c',0x8a5a35],['LEIPOMO · BAGERI','#f2dfb8',0xb9794a],['KUKAT · BLOMMOR','#a9d98f',0x4f8a4a],
  ['LEHDET · TIDNINGAR','#f5d24a',0xc7a63a],['LOUNAS · LUNCH','#ff9d72',0xa8442f],['KIRJAT · BÖCKER','#9cc7ea',0x3c6488],
  ['KENGÄT · SKOR','#e4b4d4',0x7d4a6d],['MATKALIPUT · BILJETTER','#ffffff',0x2f7d56]
]
const BOARD=6,LINE=44,WIDE=1024,HIGH=LINE*(BOARD+1),NAMES=48

/** The shop names and the large departure board share one picture. */
function writing(){
  const canvas=document.createElement('canvas')
  canvas.width=WIDE;canvas.height=HIGH+NAMES*4+ROW
  const c=canvas.getContext('2d')
  if(!c)throw Error('The Pasila board requires a 2D canvas context')
  shops.forEach(([name,colour],i)=>{
    const x=i%2*WIDE/2,y=HIGH+Math.floor(i/2)*NAMES
    c.fillStyle='#17191b';c.fillRect(x,y,WIDE/2,NAMES)
    c.fillStyle=colour;c.font='700 34px Arial';c.textAlign='center'
    c.fillText(name,x+WIDE/4,y+36,WIDE/2-24)
  })
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  function row(y:number,cells:readonly [string,string,string,string],colour:string){
    c!.fillStyle=colour
    for(const [i,x] of [16,190,290,870].entries())c!.fillText(cells[i],x,y,[160,80,560,140][i])
  }
  return {map,height:canvas.height,draw(trains:readonly Departure[],clock:number){
    drawDial(c,0,HIGH+NAMES*4,clock)
    c.fillStyle='#0b1f45';c.fillRect(0,0,WIDE,HIGH)
    c.fillStyle='#123a7a';c.fillRect(0,0,WIDE,LINE)
    c.textAlign='left';c.font='600 25px Arial'
    row(31,['Aika · Tid','Juna','Määränpää · Destination','Raide · Spår'],'#cfe0f5')
    trains.slice(0,BOARD).forEach((train,i)=>{
      const {struck,notes}=status(train),y=(i+1)*LINE+33
      c.font='600 31px Arial'
      row(y,[timeOf(train.scheduled),train.line,train.to.join(' · '),train.track],'#fff')
      if(!struck)return
      c.fillRect(16,y-11,84,3)
      c.fillStyle=train.cancelled?'#ff9a86':'#ffd25a'
      c.fillText(notes[0],train.cancelled?700:104,y,train.cancelled?150:84)
    })
    map.needsUpdate=true
  }}
}

/**
 * The hall of Pasila above the tracks, from the photographs in docs/ring-stations.md.
 * `u` runs across the tracks and `v` along them; `top` is the floor.
 */
export function* pasilaHall(root:Group,lights:StationBatch,point:Place,top:number,berths:readonly Berth[]):Work<{
  blocked:(u:number,v:number)=>boolean,update:(clock:number,departures?:Departures)=>void,dispose:()=>void
}>{
  const details=group('Pasilan asemahalli'),m=new Batch(),floor=new Batch(),print=new Batch(),uv:number[]=[]
  const solid:[u0:number,u1:number,v0:number,v1:number][]=[]
  const text=writing()
  function box(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink){
    const a=point(u-w/2,v,h),b=point(u+w/2,v,h)
    ;(colour===glowing?lights:m).beam(a,b,d,t,colour)
  }
  // Seen from below.
  const disc=(u:number,v:number,h:number,r:number,colour:Ink)=>
    (colour===glowing?lights.glow:m).post(point(u,v,h),.01,.01,colour,r,28)
  /** A flat picture facing along the hall or across it. */
  function picture(u:number,v:number,h:number,w:number,t:number,face:'east'|'west'|'south'|'north',[x,y,width,height]:readonly number[]){
    const across=face==='south'?1:face==='north'?-1:0,along=face==='west'?1:face==='east'?-1:0
    const at=(s:number,k:number)=>point(u+across*s*w/2,v+along*s*w/2,h+k*t/2)
    print.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),0xffffff)
    const l=x/WIDE,r=(x+width)/WIDE,high=1-y/text.height,low=1-(y+height)/text.height
    uv.push(l,low,r,low,r,high,l,high)
  }
  // Stone floor of the hall and the gallery over the tracks.
  const paving:number[]=[]
  for(const [u0,u1,v0,v1] of [[WEST-.26,EAST+.26,-117,-62],[-31,68,-141.2,-117]]){
    floor.quad(point(u0,v1,top),point(u1,v1,top),point(u1,v0,top),point(u0,v0,top),0xffffff)
    for(const [u,v] of [[u0,v1],[u1,v1],[u1,v0],[u0,v0]])paving.push(u/TILE,v/TILE)
  }
  yield
  // Black ceiling slats, and light lines that scatter across them.
  for(let v=-116;v<=-63;v+=1.5)box(24.2,v,37.76,71,.05,.1,black)
  yield
  for(let v=-140;v<=-118;v+=1.5)box(18.5,v,36.9,98,.05,.1,black)
  yield
  for(let j=0;j<4;j++)for(let i=0;i<7;i++){
    const u=-5+i*9.7+(j%2)*4,v=-69-j*13,turn=(i*2+j)%3-1
    if(Math.hypot(u-24.2,v+76)<6)continue
    lights.beam(point(u-turn*2.4,v-4.6,37.66),point(u+turn*2.4,v+4.6,37.66),.11,.05,glowing)
  }
  for(let i=0;i<10;i++){
    const u=-26+i*10
    lights.beam(point(u-3.6,-129+(i%2?4:-4),36.8),point(u+3.6,-129+(i%2?-2:2),36.8),.11,.05,glowing)
  }
  yield
  // The white dish in the ceiling by the street doors.
  m.post(point(24.2,-76,37.35),4.8,.3,0xf4f1ea,4.4,28)
  disc(24.2,-76,37.34,4.7,0xf4f1ea)
  disc(24.2,-76,37.3,3.9,glowing)
  // Shops along both long walls: a lit room behind glass, under a name.
  for(const side of [-1,1]){
    const wall=side<0?WEST:EAST,front=wall-side*DEPTH
    for(let i=0;i<4;i++){
      yield
      const v=-70.5-i*13,[,,colour]=shops[(side<0?0:4)+i],n=(side<0?0:4)+i,mid=(wall+front)/2
      box(wall-side*.06,v,top+1.75,.1,12.2,3.5,cream)
      box(mid,v,top+.03,DEPTH-.1,12.2,.06,0xb3a994)
      for(const d of [-6.15,6.15])box(mid,v+d,top+1.75,DEPTH,.08,3.5,cream)
      box(mid,v,top+3.55,DEPTH-.1,12.2,.1,cream)
      // Shelves with goods, and a counter.
      for(const h of [.55,1.15,1.75,2.35]){
        box(wall-side*.36,v,top+h,.42,11.4,.05,0x9a7a56)
        for(let k=0;k<14;k++){
          const tall=.2+.23*((k*7+n*3+h*10|0)%5)/4
          box(wall-side*.36,v-5.3+k*.81,top+h+.03+tall/2,.26,.52,tall,[colour,0xe8dcc0,0xc25b45,0x5d8d9c,0xd9b04c][(k*3+n+(h*4|0))%5])
        }
      }
      box(front+side*1.15,v+2.6,top+.52,.6,3.6,1.04,colour)
      box(front+side*1.15,v+2.6,top+1.07,.7,3.8,.06,cream)
      // Window frames, a door gap in the middle, and the fascia.
      for(const d of [-6.1,-3.6,-1.1,1.1,3.6,6.1])box(front,v+d,top+1.55,.07,.07,3.1,black)
      for(const d of [-3.6,3.6])box(front,v+d,top+.12,.1,5,.24,black)
      // Closed double doors.
      box(front,v,top+1.2,.07,.09,2.4,black)
      for(const h of [.06,1.05,2.4])box(front,v,top+h,.07,2.2,h===1.05?.05:.12,black)
      box(front,v,top+3.42,.24,12.4,.7,black)
      picture(front-side*.13,v,top+3.42,5.6,.52,side<0?'east':'west',[n%2*WIDE/2,HIGH+Math.floor(n/2)*NAMES,WIDE/2,NAMES])
      box(front,v,(top+3.77+37.7)/2,.2,13,37.7-top-3.77,pale)
      lights.glow.beam(point(mid,v-5.6,top+3.47),point(mid,v+5.6,top+3.47),.16,.03,glowing)
      lights.lamp(point(front+side*.6,v,top+3.2),9,40)
    }
    solid.push(side<0?[WEST-1,front+.3,-116.5,-62]:[front-.3,EAST+1,-116.5,-62])
    yield
    // Stone columns with upright ribs stand between the fronts.
    for(let i=0;i<=4;i++){
      const v=-64-i*13,u=front-side*.12
      box(u,v,(top+37.6)/2,.72,.72,37.6-top,pale)
      for(const d of [-.24,0,.24]){
        box(u-side*.37,v+d,(top+37.6)/2,.03,.09,37.6-top,rib)
        for(const e of [-1,1])box(u+d,v+e*.37,(top+37.6)/2,.09,.03,37.6-top,rib)
      }
      solid.push([u-.55,u+.55,v-.55,v+.55])
    }
  }
  yield
  // Round kiosk under a golden dish.
  const [ku,kv]=[24.2,-107.5]
  m.post(point(ku,kv,top),2.5,1.05,0xd9d2c4,2.5,28)
  m.post(point(ku,kv,top+1.05),2.72,.03,0x6d4a31,1.7,28)
  m.post(point(ku,kv,top+1.12),.55,2.4,gold,.55,16)
  m.post(point(ku,kv,top+3.1),1.1,.62,gold,4.1,32)
  m.post(point(ku,kv,top+3.72),4.1,.1,cream,4.1,32)
  disc(ku,kv,top+3.05,1.5,glowing)
  lights.lamp(point(ku,kv,top+2.9),10,55)
  for(let i=0;i<9;i++){
    const a=i*Math.PI*2/9
    m.post(point(ku+1.9*Math.cos(a),kv+1.9*Math.sin(a),top+1.12),.13,.2+.1*(i%3),[0xc25b45,0xd9b04c,0x7aa06a][i%3],.1,8)
  }
  solid.push([ku-2.9,ku+2.9,kv-2.9,kv+2.9])
  yield
  // One large departure board with a clock hangs across the middle.
  const bv=-93,bh=top+4.15,bw=8.6,bt=bw*HIGH/WIDE
  box(24.2,bv,bh,bw+2.9,.3,bt+.24,black)
  for(const u of [-1,1])box(24.2+u*(bw/2+.7),bv,(bh+bt/2+37.7)/2,.07,.07,37.7-bh-bt/2,black)
  for(const face of ['south','north'] as const){
    const way=face==='south'?1:-1
    picture(24.2-way*1.25,bv+way*.16,bh,bw,bt,face,[0,0,WIDE,HIGH])
    picture(24.2+way*(bw/2+.05),bv+way*.16,bh,1.7,1.7,face,[0,HIGH+NAMES*4,ROW,ROW])
  }
  yield
  // Long dark benches, and ticket machines beside the way to the street.
  for(const u of [10,38])for(const v of [-82,-101]){
    box(u,v,top+.24,4.8,.75,.36,dark)
    box(u,v,top+.45,5,.85,.09,0x6a6c70)
    solid.push([u-2.75,u+2.75,v-.65,v+.65])
  }
  for(let i=0;i<4;i++){
    const u=15.5+i*1.05
    box(u,-66.5,top+.95,.8,.62,1.9,0x2f7d56)
    box(u,-66.17,top+1.32,.56,.05,.44,0xbfe3ea)
    box(u,-66.17,top+.82,.5,.05,.16,0x15382a)
  }
  solid.push([14.9,19.3,-67.1,-65.9])
  // Copper surrounds at the two street doors.
  for(const u of [1.2,45.2]){
    for(const e of [-1,1])box(u+e*2.35,-62.6,top+1.9,.9,.5,3.8,gold)
    box(u,-62.6,top+4.05,5.6,.5,.55,gold)
  }
  for(const e of [[-1.62,-.75],[3.12,4.1],[42.3,43.3],[47.1,48.1]])solid.push([e[0],e[1],-63.1,-62])
  yield
  const plain=roomLight(paint(),40),slabs=stone(),tiled=roomLight(paint({map:slabs}),40)
  const ink=new MeshBasicMaterial({map:text.map})
  m.add(details,plain,'Pasilan halli')
  floor.add(details,tiled,'Pasilan lattia')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(paving),2))
  print.add(details,ink,'Pasilan kyltit')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  root.add(details)
  let minute=-1,source:Departures|undefined
  function update(clock:number,departures?:Departures){
    const now=Math.floor(clock/60)
    if(now===minute&&departures===source)return
    minute=now;source=departures
    text.draw(berths.flatMap(berth=>departures?.(berth,clock,3)??[]).sort((a,b)=>a.scheduled-b.scheduled),clock)
  }
  update(12*3600)
  return {blocked:(u,v)=>solid.some(([a,b,c,d])=>u>a&&u<b&&v>c&&v<d),update,
    dispose(){for(const item of [plain,tiled,slabs,ink,text.map])item.dispose()}}
}
