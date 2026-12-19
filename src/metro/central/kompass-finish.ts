import {BufferGeometry,CanvasTexture,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial,SRGBColorSpace} from 'three'
import {compassLiftGap,eastCompassHalf} from './compass-side-bank.js'
import {Batch,type Point} from '../stations/frame.js'

type Quality='light'|'high'
interface Layout {end:number; floor:number; quality:Quality;through?:boolean;openings?:readonly Point[][]}
interface Front {side:-1|1; start:number; end:number; name:string; fascia:string; interior:string; stock:readonly string[]}

// Offsets from the main bank's upper comb. The HSL street routes and both
// short escalator wells are west of these wall-bound displays.
export const kompassFronts:readonly Front[]=[
  {side:-1,start:3.37,end:8.73,name:'HESBURGER',fascia:'#e8e3dc',interior:'#343533',stock:['#c03e29','#97999a','#4d3e35']},
  {side:-1,start:8.88,end:12.48,name:'R-kioski',fascia:'#e8bb39',interior:'#d1c5a1',stock:['#c05b39','#4e7481','#c4b272','#6d5440']},
  {side:1,start:4.15,end:12.45,name:'KARKKITORI',fascia:'#2a2633',interior:'#463545',stock:['#dc875a','#a7b532','#ad557a','#6e6c89']},
]
export const kompassFinishEdge=13.2,kompassShopEdge=10.14
// The compass sits in the clear lower aisle in the June 2026 operator
// photograph. It is a compact bordered inlay, not a wall-to-wall
// charcoal star. Use the same established floor centre and no collider.
export const compactCompassCentre=7.61, compactCompassRing=2.94
const floorSkinRise=.007
const floorFrame={from:-9,run:22,half:13.2} as const
type Rect=readonly [number,number,number,number]
export function kompassFinishFloor(end:number):readonly Rect[]{
  return [[end+.005,end+12.9,-13.1,13.1],[end-8.98,end+.005,-13.1,-3.7],[end-8.98,end+.005,3.7,13.1]]
}

function texture(w:number,h:number,high:boolean,paint:(c:CanvasRenderingContext2D)=>void){
  if(typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  paint(ctx)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace;map.anisotropy=high?8:2
  return map
}
function paintCompass(c:CanvasRenderingContext2D,n:number){
  c.save()
  // Keep the stone round in world space, despite the non-square metres
  // of the existing UV. The underlying texture flip puts +d up.
  c.translate((compactCompassCentre-floorFrame.from)*n/floorFrame.run,n/2)
  c.scale(n/floorFrame.run,n/(2*floorFrame.half))
  c.scale(.93,.93)
  const r=compactCompassRing
  const disc=(radius:number,colour:string)=>{
    c.fillStyle=colour;c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill()
  }
  const point=(a:number,d:number)=>[Math.cos(a)*d,Math.sin(a)*d] as const
  const shape=(fill:string,...p:readonly (readonly [number,number])[])=>{
    c.beginPath();c.moveTo(...p[0]);for(const q of p.slice(1))c.lineTo(...q);c.closePath()
    c.fillStyle=fill;c.fill()
  }
  disc(r+.012,'#726e6a')
  disc(r-.013,'#c7c4c0')
  disc(2.16,'#938f90')
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,b=a+Math.PI/8
    for(const sign of [-1,1]){
      shape(sign>0?'#69666b':'#807c80',point(b,1.66),point(b+sign*.085,2.13),point(b,r))
      shape(sign>0?'#4c4a51':'#68646b',point(a,.87),point(a+sign*Math.PI/8,1.04),point(a,r))
    }
  }
  disc(1.00,'#d7d4d1')
  for(let i=0;i<4;i++){
    c.beginPath();c.moveTo(0,0);c.arc(0,0,1,i*Math.PI/2,i*Math.PI/2+Math.PI/4)
    c.fillStyle='#959195';c.fill()
  }
  disc(.074,'#635e57')
  disc(.056,'#ad9f88')
  c.restore()
}

function floorTexture(quality:Quality){
  const n=quality==='high'?1536:768
  return texture(n,n,quality==='high',c=>{
    c.fillStyle='#a8a39d';c.fillRect(0,0,n,n)
    const a=n*.30/22,b=n*.30/26.4
    for(let i=0;i<Math.ceil(n/a);i++)for(let j=0;j<Math.ceil(n/b);j++){
      const v=193+Math.round(5*Math.sin(1+i*31+j*6)*Math.cos(1+i*17-j*29))
      c.fillStyle=`rgb(${v+1},${v},${v-4})`
      c.fillRect(i*a,j*b,a-.39,b-.39)
    }
    paintCompass(c,n)
    const glow=(x:number,y:number,rx:number,ry:number,color:string)=>{
      c.save();c.translate(x*n,y*n);c.scale(rx*n,ry*n)
      const g=c.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)')
      c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
    }
    // Warm shop/ceiling spill is baked into the surface, not another runtime light.
    for(const z of [.03,.97]){
      glow(.72,z,.27,.39,'rgba(47,32,28,.26)')
      glow(.83,z,.2,.24,'rgba(255,244,218,.36)')
    }
    glow(.04,.5,.75,.49,'rgba(52,47,45,.21)')
    glow(.72,.5,.34,.51,'rgba(240,235,222,.17)')
    // Surface-only contact shade under the extant corner supports, and
    // gentle rows of warm reflected light below the actual coffer bays.
    for(const [s,d] of [[.68,6.94],[.68,-6.94],[10.28,6.37],[10.28,-6.37],...[-3.63,-1.8,0,1.8,3.63].map(d=>[1.86,d])]){
      const x=(s-floorFrame.from)/floorFrame.run,z=.5+d/(2*floorFrame.half)
      const r=s>10?.078:s<1?.053:.018
      glow(x,z,r*1.75,r*1.41,'rgba(21,24,32,.58)')
      glow(x,z,r,r*.86,'rgba(21,21,24,.87)')
    }
    for(const k of [-1,1]){
      glow(.73,.5+k*.37,.42,.15,'rgba(19,22,30,.56)')
      glow(.43,.5+k*.39,.115,.09,'rgba(17,90,90,.32)')
      glow(.47,.5+k*.39,.07,.05,'rgba(78,241,192,.39)')
    }
    glow(.53,.5,.21,.23,'rgba(203,225,255,.35)')
    for(const s of [2.1,4.32,6.54,8.76,10.98])for(const d of [-6.3,6.3])
      glow((s-floorFrame.from)/floorFrame.run,.5+d/(2*floorFrame.half),.108,.061,'rgba(244,237,217,.20)')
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
  // One continuous-height visual skin replaces the previous stacked
  // mosaic patch. That patch drew a visible faint rectangular seam.
  // The authored slab, existing inlay contact and bank well stay intact.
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
  geo.setIndex(index)
  const mat=new MeshBasicMaterial({map:map??null,color:map?0xffffff:0xd5cec0,side:DoubleSide,fog:false})
  const mesh=new Mesh(geo,mat);mesh.name='Kompassitaso · terrazzo skin';group.add(mesh)
  return ()=>{geo.dispose();mat.dispose()}
}

function shopTexture(quality:Quality){
  const width=quality==='high'?1024:768,height=196,pad=4
  return texture(width,(height+pad*2)*kompassFronts.length,quality==='high',c=>{
    for(const [i,shop] of kompassFronts.entries()){
      c.save();c.translate(0,i*(height+pad*2)+pad)
      c.fillStyle=shop.interior;c.fillRect(0,-pad,width,height+pad*2)
      const n=i===1?4:8,step=width/n
      for(let j=0;j<n;j++){
        const x=step*j
        c.fillStyle=i===0?'#312d2f':i===2?'#4b3546':j%3===0?'#ead9b6':'#b0a18d';c.fillRect(x+step*.055,20,step*.89,168)
        c.fillStyle='#f7eacd';c.fillRect(x+step*.15,54,step*.69,3)
        if((i===0&&j>=2&&j<=4)||(i!==0&&j!==0)){
          const levels=i===0?[100,126]:[89,111,135,156]
          for(const [r,y] of levels.entries()){
            c.fillStyle='#63594e';c.fillRect(x+step*.10,y+11,step*.79,3)
            for(let k=0;k<8;k++){
              const ht=5+(k*7+j*3+r*5)%9
              c.fillStyle=shop.stock[(k+j+r)%shop.stock.length]
              c.fillRect(x+step*(.14+.089*k),y+11-ht,step*.066,ht)
            }
          }
        }
        if(i===2){
          c.fillStyle=j%2===0?'#bed341':'#e69b25'
          c.fillRect(x+step*.07,157,step*.86,29)
          c.fillStyle=j%2===0?'#d83230':'#588045'
          c.fillRect(x+step*.043,58,step*.90,23)
          c.fillStyle='#ffecb6'
          c.font='bold 14px sans-serif'
          c.textAlign='center'
          c.fillText('KarkkiTORI',x+step*.5,75,step*.81)
          for(let w=0;w<11;w++){
            c.fillStyle=shop.stock[(j+w)%shop.stock.length]
            c.fillRect(x+step*(.09+w*.075),152-w%4*3,step*.068,12)
          }
        }
        if(i===0&&(j===0||j===1||j===6||j===7)){
          c.fillStyle='#5e554d';c.fillRect(x+step*.11,117,step*.68,32)
          c.fillStyle='#ddd0b6';c.fillRect(x+step*.1,113,step*.72,6)
          c.fillStyle='#6b5144';c.fillRect(x+step*.36,149,step*.09,31)
          c.fillRect(x+step*.2,167,step*.41,4)
        }
        const reflection=c.createLinearGradient(x,151,x+step,91)
        reflection.addColorStop(0,'rgba(45,53,55,.38)')
        reflection.addColorStop(.58,'rgba(153,168,173,.075)')
        reflection.addColorStop(1,'rgba(227,230,218,.38)')
        c.fillStyle=reflection;c.fillRect(x+2,38,step-4,151)
        c.fillStyle='#424848';c.fillRect(x,36,Math.max(3,step*.029),156)
      }
      c.fillStyle='#514844';c.fillRect(0,187,width,9)
      c.fillStyle=shop.fascia;c.fillRect(0,1,width,35)
      c.fillStyle=['#a5231f','#19334e','#f6bc2b'][i]
      c.font='800 28px sans-serif';c.textAlign='center'
      const count=i===1?1:i===0?2:3
      for(let j=0;j<count;j++)c.fillText(shop.name,width*(j+.5)/count,29,width*.87/count)
      if(i===0){
        c.fillStyle='#271f1ce6';c.fillRect(0,128,width,43)
        c.fillStyle='#f9f0e2';c.font='bold 29px sans-serif'
        c.fillText(shop.name,width*.5,160,width*.71)
      }
      c.restore()
    }
  })
}

/** Independent visual attachment. Never feed this group into the hall's body/floor probe. */
export function createKompassFinish(world:(p:Point)=>Point,{end,floor,quality,through,openings}:Layout){
  const group=new Group()
  group.name='Rautatientori · Kompassitaso lower finish (visual only)'
  const stoneMap=floorTexture(quality),frontMap=shopTexture(quality)
  const disposeFloor=lowerFloor(group,world,end,floor,stoneMap,openings)
  const skin=new Batch(world),front=new Batch(world,frontMap),edge=kompassFinishEdge
  // Tile skin covers the existing solid outer walls; the actual doorway,
  // hall/enclosure footprints, stairs, and raised well remain unaltered.
  const pan=(a:number,b:number,y:number,top:number,k:number,tone:number)=>{
    const d=k*(edge-.099)
    skin.quad([a,y,d],[b,y,d],[b,top,d],[a,top,d],tone,[.70,.73,1,1])
  }
  for(const k of [-1,1]){
    for(let j=0;j<8;j++){
      const lo=floor+.1+j*.383
      for(let i=0;i<35;i++){
        const a=end-8.84+(i+(j%2)*.5)*.618
        const b=Math.min(a+.610,end+12.86)
        if(through&&a<end+compassLiftGap[1]&&b>end+compassLiftGap[0])continue
        if(b>a)pan(a,b,lo,lo+.375,k,[0x948175,0x89766b,0x8f7b70,0x938075][(i+j*3)%4])
      }
    }
    if(!through)skin.box(end+2,floor+.018,k*(edge-.103),21.84,.095,.028,0x534b47)
    skin.box(end+7.82,floor+3.20,k*(edge-.141),10.02,.035,.086,0xe6d7bd)
  }
  for(let j=0;j<(through?8:11);j++)for(let i=0;i<42;i++){
    const a=-13.01+i*.624,b=a+.613,s=end+12.901
    if(through&&a<eastCompassHalf&&b>-eastCompassHalf)continue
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
  for(const [i,shop] of kompassFronts.entries()){
    const k=shop.side,a=end+shop.start,b=end+shop.end,d=k*(kompassShopEdge-.027)
    skin.box((a+b)/2,floor+.035,d,b-a,2.77,.035,0x45413c)
    skin.box((a+b)/2,floor+2.82,d-k*.3,b-a,.32,.88,0x524c46)
    skin.box((a+b)/2,floor+2.79,d-k*.45,b-a,.03,.19,0xffedc5)
    for(const u of [a,b])skin.box(u,floor+.11,d+k*1.43,.056,2.63,2.91,0x574535)
    const face=d-k*.022
    const l=k<0?a+.067:b-.067,r=k<0?b-.067:a+.067
    const v=(196/(204*kompassFronts.length)),offset=(kompassFronts.length-i-1)/kompassFronts.length+4/(204*kompassFronts.length)
    front.quad([l,floor+.125,face],[r,floor+.125,face],[r,floor+2.743,face],[l,floor+2.743,face],
      frontMap?0xffffff:[0x8f695c,0xa39773,0x896e65][i],undefined,1,v,offset)
    const panels=i===1?4:8
    for(let j=1;j<panels;j++){
      const s=l+(r-l)*j/panels
      skin.box(s,floor+.116,face,.027,2.13,.038,0x444342)
      skin.box(s,floor+.137,face-k*.021,.014,2.09,.009,0xcac9c8)
    }
    skin.box((a+b)/2,floor+2.741,d,b-a,.055,.063,0x5d5653)
    for(const s of [a,b])skin.box(s,floor+.10,d,.053,2.67,.066,0x4c4946)
  }
  const disposeSkin=skin.finish(group),disposeFront=front.finish(group)
  return {group,dispose(){disposeSkin();disposeFront();disposeFloor();stoneMap?.dispose();frontMap?.dispose();group.removeFromParent();group.clear()}}
}
