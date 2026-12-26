import {BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import type {Steps} from '../../../core/works.js'
import {drawnPicture} from '../../../render/drawn.js'
import {compassLiftGap,eastCompassHalf,eastCompassStart} from './compass-side-bank.js'
import {kompassPiers,kompassFronts,kompassShopEdge,retailEdge} from './kompass-atrium.js'
import type {ShopRoom} from '../../parts/passage/shops.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'

type Quality='light'|'high'
interface Layout {end:number; floor:number; quality:Quality;through?:boolean;openings?:readonly Point[][]}
export {kompassShopEdge,kompassFronts}

export function compassRooms(world:(p:Point)=>Point,end:number):ShopRoom[]{
  return kompassFronts.map(({side,start,end:stop,name,trade,tone})=>{
    const at=(s:number,depth:number):[number,number]=>{
      const [x,,z]=world([end+s,0,side*(kompassShopEdge+depth)])
      return [x,z]
    }
    const depth=trade==='cafe'?4.4:3.5
    return {name,trade,tone,open:true,front:[at(start,0),at(stop,0)],back:[at(stop,depth),at(start,depth)]}
  })
}
export const kompassFinishEdge=13.2
export const compactCompassCentre=11.15, compactCompassRing=2.94
const floorSkinRise=.007
const floorFrame={from:-9,run:eastCompassStart+9,half:13.2} as const
export const compassTiles=[floorFrame.run/.3,2*floorFrame.half/.3] as const
type Rect=readonly [number,number,number,number]
export function kompassFinishFloor(end:number):readonly Rect[]{
  return [[end+.005,end+eastCompassStart-.1,-13.1,13.1],[end-8.98,end+.005,-13.1,-3.7],[end-8.98,end+.005,3.7,13.1]]
}

function texture(w:number,h:number,high:boolean,paint:(c:CanvasRenderingContext2D)=>Steps|void){
  if(typeof document==='undefined')return
  const map=drawnPicture(w,h,paint)
  map.colorSpace=SRGBColorSpace;map.anisotropy=high?8:2
  return map
}
function paintCompass(c:CanvasRenderingContext2D,n:number){
  c.save()
  // Keep the stone round in world space, despite the non-square metres
  // of the existing UV. The underlying texture flip puts +d up.
  c.translate((compactCompassCentre-floorFrame.from)*n/floorFrame.run,n/2)
  c.scale(n/floorFrame.run,n/(2*floorFrame.half))
  const r=compactCompassRing
  const disc=(radius:number,colour:string)=>{
    c.fillStyle=colour;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill()
  }
  const point=(a:number,d:number)=>[Math.cos(a)*d,Math.sin(a)*d] as const
  const shape=(fill:string,...p:readonly (readonly [number,number])[])=>{
    c.beginPath();c.moveTo(...p[0]);for(const q of p.slice(1))c.lineTo(...q);c.closePath()
    c.fillStyle=fill;c.fill()
  }
  disc(r+.012,'#938571')
  disc(r-.013,'#c5c4c3')
  disc(2.31,'#858589')
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,b=a+Math.PI/8
    for(const sign of [-1,1]){
      shape(sign>0?'#625c52':'#81796e',point(b,2.18),point(b+sign*.085,2.30),point(b,r))
      shape(sign>0?'#3b3b40':'#626169',point(a,.63),point(a+sign*Math.PI/8,1.48),point(a,r))
    }
  }
  for(const sign of [-1,1]){
    shape('#585457',[0,sign*3.1],[-.20,sign*3.53],[0,sign*4.78])
    shape('#726d6b',[0,sign*3.1],[.20,sign*3.53],[0,sign*4.78])
    c.textAlign='center';c.font='.4px Arial';c.fillStyle='#7e7159'
    c.fillText(sign>0?'N':'S',0,sign*5.13+.14)
  }
  disc(1.13,'#cccac6')
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(0,0);c.arc(0,0,1.13,i*Math.PI/2,i*Math.PI/2+Math.PI/4)
    c.fillStyle='#89898e';c.fill()
  }
  disc(.074,'#635e57')
  disc(.056,'#ad9f88')
  c.restore()
}

function floorTexture(quality:Quality){
  const n=quality==='high'?1536:768
  return texture(n,n,quality==='high',function*(c){
    c.fillStyle='#8c8276';c.fillRect(0,0,n,n)
    const a=n/compassTiles[0],b=n/compassTiles[1]
    for(let i=0;i<Math.ceil(n/a);i++)for(let j=0;j<Math.ceil(n/b);j++){
      if(!j&&i%8===7)yield
      const v=185+Math.round(4*Math.sin(1+i*31+j*6)*Math.cos(1+i*17-j*29))
      c.fillStyle=`rgb(${v+2},${v+1},${v-2})`
      c.fillRect(i*a,j*b,a-.39,b-.39)
    }
    yield
    paintCompass(c,n)
    for(let i=0;i<n*n/36;i++){
      if(i%6000===0)yield
      const x=(i*721+grain(i))%n,y=(i*111+grain(i*73))%n
      c.fillStyle=i%2?'#43372936':'#fff9ee37'
      c.fillRect(x,y,1,1)
    }
    function grain(i:number){return ((i^i>>>7)*165667)%10427}
    const glow=(x:number,y:number,rx:number,ry:number,color:string)=>{
      c.save();c.translate(x*n,y*n);c.scale(rx*n,ry*n)
      const g=c.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)')
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
    }
    const spill=(s:number,d:number,r:number,w:number,colour:string)=>
      glow((s-floorFrame.from)/floorFrame.run,.5-d/(2*floorFrame.half),r/floorFrame.run,w/(2*floorFrame.half),colour)
    for(const k of [-1,1]){
      spill(11,k*13,15,5.6,'rgba(32,23,21,.64)')
      spill(13,k*12.3,8,2.4,'rgba(255,215,119,.44)')
      spill(4.5,k*12.5,4,2.8,'rgba(253,246,217,.35)')
      spill(.9,k*10.15,3.8,2.55,'rgba(36,178,147,.35)')
      spill(20,k*4,3.92,1.27,'rgba(58,38,19,.49)')
      spill(1.7,k*4.8,1.22,2.27,'rgba(91,156,244,.52)')
      for(const {x:s,d,seat} of kompassPiers){
        const r=seat?2.55:1.75
        spill(s,k*d,r*1.35,r,'rgba(21,24,32,.58)')
        spill(s,k*d,r*.79,r*.78,'rgba(21,21,24,.87)')
      }
      for(const u of [4,7,10,13,16,19])
        spill(u,k*6.8,2.2,1.62,'rgba(255,241,222,.17)')
    }
    spill(-5,0,12,15,'rgba(17,14,20,.52)')
    spill(1.42,0,3.1,5.7,'rgba(213,234,243,.33)')
    spill(11,0,8.5,6.7,'rgba(45,41,49,.24)')
    spill(6,0,6.5,5,'rgba(145,182,251,.26)')
    spill(17,0,3,3.7,'rgba(255,238,203,.27)')
    for(const d of [-3.63,-1.8,0,1.8,3.63]){
      spill(1.86,d,.54,.35,'rgba(14,14,19,.87)')
      spill(.87,d,1.32,.14,'rgba(7,12,20,.85)')
    }
    const rect=(s:number,d:number,l:number,w:number,colour:string)=>{
      c.fillStyle=colour
      c.fillRect((s-floorFrame.from)*n/floorFrame.run,n*(.5-(d+w)/26.4),l*n/floorFrame.run,w*n/26.4)
    }
    rect(18.96,-3.16,1.04,6.32,'#978f82')
    for(let i=0;i<11;i++)rect(18.96,-3.16+i*.62,1.04,.012,'#756d63')
    for(const d of [-4.78,3.21]){
      rect(18.91,d,1.09,1.57,'#9b9686')
      for(let i=0;i<35;i++)rect(18.93+i*.031,d+.012,.011,1.54,'#736d67')
    }
    rect(18.06,-4.73,.79,1.48,'#474748')
    rect(2.32,-3.78,.09,7.56,'#787066')
    for(const d of [-2.7,-.9,.9,2.7]){
      rect(2.44,d-.29,.38,.58,'#56728b')
      for(let j=0;j<4;j++)rect(2.6,d-.15+j*.083,.038,.045,'#d6d3c3')
      spill(4.16,d,2.37,.64,d>0?'rgba(234,94,83,.37)':'rgba(9,220,149,.28)')
    }
  })
}
export function kompassPanels([a,b,l,r]:Rect,openings:readonly Point[][]=[]):Point[][]{
  const outside:Point[]=[[a,0,l],[b,0,l],[b,0,r],[a,0,r]]
  const holes=openings.filter(([p])=>p[0]>a&&p[0]<b&&p[2]>l&&p[2]<r)
  if(holes.length===2){
    const [west,east]=holes.sort((u,v)=>u[0][0]-v[0][0])
    const split=(Math.max(...west.map(p=>p[0]))+Math.min(...east.map(p=>p[0])))/2
    return [...kompassPanels([a,split,l,r],[west]),...kompassPanels([split,b,l,r],[east])]
  }
  const [hole]=holes
  return hole?outside.map((p,i)=>[p,outside[(i+1)%4],hole[(i+1)%4],hole[i]]):[outside]
}
function lowerFloor(group:Group,world:(p:Point)=>Point,end:number,floor:number,map?:CanvasTexture,openings?:readonly Point[][]){
  const p:number[]=[],uv:number[]=[],index:number[]=[]
  for(const rect of kompassFinishFloor(end))for(const panel of kompassPanels(rect,openings)){
    const i=p.length/3
    for(const [s,,d] of panel){
      p.push(...world([s,floor+floorSkinRise,d]))
      uv.push((s-end-floorFrame.from)/floorFrame.run,(d+floorFrame.half)/(2*floorFrame.half))
    }
    index.push(i,i+1,i+2,i,i+2,i+3)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new Float32BufferAttribute(new Float32Array(p.length).fill(1),3))
  geo.setIndex(index)
  const mat=new MeshBasicMaterial({map:map??null,color:map?0xffffff:0xd5cec0,side:DoubleSide,fog:false})
  mat.userData.platformFloor=true
  const mesh=new Mesh(geo,mat);mesh.name='Kompassitaso · terrazzo skin';group.add(mesh)
  return ()=>{geo.dispose();mat.dispose()}
}

export function createKompassFinish(world:(p:Point)=>Point,{end,floor,quality,through,openings}:Layout){
  const group=new Group()
  group.name='Rautatientori · Kompassitaso lower finish (visual only)'
  const stoneMap=floorTexture(quality)
  const disposeFloor=lowerFloor(group,world,end,floor,stoneMap,openings)
  const skin=new Batch(world),edge=kompassFinishEdge
  const pan=(a:number,b:number,y:number,top:number,k:number,tone:number)=>{
    const d=k*(edge-.099)
    skin.quad([a,y,d],[b,y,d],[b,top,d],[a,top,d],tone,[.70,.73,1,1])
  }
  for(const k of [-1,1]){
    const gaps:[number,number][]=kompassFronts.filter(f=>f.side===k).map(({start,end})=>[start,end])
    if(through)gaps.unshift([...compassLiftGap])
    let from=-8.84
    for(const [to,next] of [...gaps,[eastCompassStart-.14,eastCompassStart]]){
      const count=Math.ceil((to-from)/1.22)
      for(let i=0;i<count;i++){
        const a=end+from+i*(to-from)/count,b=a+(to-from)/count
        pan(a+.006,b-.006,floor+.09,floor+3.16,k,i%2?0x91857c:0x93867d)
        pan(a,b,floor+.01,floor+.09,k,0x514c48)
      }
      from=next
    }
    if(!through)skin.box(end+2,floor+.018,k*(edge-.103),21.84,.095,.028,0x534b47)
    skin.box(end+11.32,floor+3.20,k*(edge-.141),17.02,.035,.086,0xe6d7bd)
  }
  for(let j=0;j<(through?8:11);j++)for(let i=0;i<42;i++){
    const a=-13.01+i*.624,b=a+.613,s=end+eastCompassStart-.099
    if(through&&a<retailEdge&&b>-eastCompassHalf)continue
    const y=floor+.08+j*.416
    skin.quad([s,y,a],[s,y,b],[s,y+.405,b],[s,y+.405,a],
      [0x938579,0x938174,0x938278,0x9a8b7b][(i*3+j)%4],[.74,.81,1,.95])
  }
  if(!through)for(const row of [0,3,6,9])for(let i=-6;i<6;i++){
    const x=end+.325+1.11*row,d=(i+.5)*1.05,y=floor+4.606
    skin.quad([x-.38,y,d-.44],[x+.38,y,d-.44],[x+.38,y,d+.44],[x-.38,y,d+.44],0xe8dbbe,
      [.6,.73,.75,.66])
    skin.quad([x-.17,y-.005,d-.435],[x+.17,y-.005,d-.435],[x+.17,y-.005,d+.435],[x-.17,y-.005,d+.435],
      0xfff0cc,[1.36,1.58,1.58,1.36])
  }
  if(!through)for(const dx of [2.1,4.32,6.54,8.76,10.98])for(const d of [-6.30,6.30]){
    const s=end+dx,y=floor+4.509
    skin.quad([s-.51,y,d-.17],[s+.51,y,d-.17],[s+.51,y,d+.17],[s-.51,y,d+.17],
      0xc5c0ae,[.86,.97,1,.94])
    skin.quad([s-.464,y-.003,d-.102],[s+.464,y-.003,d-.102],[s+.464,y-.003,d+.102],[s-.464,y-.003,d+.102],
      0xfff5dc,[1.11,1.22,1.19,1.07])
  }
  const disposeSkin=skin.finish(group)
  return {group,dispose(){disposeSkin();disposeFloor();stoneMap?.dispose();group.removeFromParent();group.clear()}}
}
