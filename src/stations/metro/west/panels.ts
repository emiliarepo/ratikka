import {drawnPicture} from '../../../render/drawn.js'
import {random} from '../../../core/random.js'
import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute,
  Mesh, MeshBasicMaterial, SRGBColorSpace, type Group,
} from 'three'
import type {Point} from '../../parts/platforms/frame.js'
import {fitText} from '../../parts/platforms/wayfinding.js'
import {KOIVUSAARI, LAUTTASAARI, RUOHOLAHTI} from './layout.js'

// One sheet for the visible vestibule. The texture's top two panes are
// continuous panoramas, not a row of identical painted windows. Reflections
// are diffuse baked cues, not a live view of the street or departure data.
const regions={
  blade:[0,0,1024,84], glass:[0,84,512,428], view:[512,84,512,428],
  tile:[0,512,512,286], grid:[512,512,512,286],
  steel:[0,798,334,155],board:[0,953,334,71], slate:[334,798,356,226], map:[690,798,334,226],
}
type Finish=keyof typeof regions
interface Sheet {height:number; panels:Partial<typeof regions>}
const exitSheet:Sheet={height:370,panels:{blade:regions.blade,tile:[0,84,512,286]}}
const hallSheet:Sheet={height:1024,panels:regions}
// The client constructs every door at start-up. Pack only the finishes each
// uses, at the same texel density as the interior. Most doors use half a sheet.
// Street-facing glass does not need a second panorama of that same street.
function doorSheet(id:string,door:string):Sheet{
  const face={blade:regions.blade,glass:regions.glass}
  if(id===KOIVUSAARI)return {height:668,panels:{...face,
    map:[512,84,334,226],slate:[512,310,356,226],steel:[0,512,334,155]}}
  const common={...face,tile:[512,84,512,286],steel:[512,370,334,155]}
  if(id===LAUTTASAARI&&door==='B')return {height:824,panels:{...common,
    grid:[0,512,512,286],map:[512,526,334,226],board:[512,752,334,71]}}
  return {height:526,panels:common}
}
type StationNames={id:string;fi:string;sv:string}
type Shade=[number,number,number,number]

function artwork({id,fi,sv}:StationNames,door:string,high:boolean,sheet:Sheet){
  const sea=id===KOIVUSAARI,harbour=id===RUOHOLAHTI
  const map=drawnPicture(high?1024:512,high?sheet.height:sheet.height/2,(c,image)=>{
    c.scale(image.width/1024,image.width/1024)
    // Seed the stone, treeline and window pattern; no flicker on rebuild.
    const rand=random(Number(id))
    function region(key:Finish,draw:(w:number,h:number)=>void){
      const rect=sheet.panels[key]
      if(!rect)return
      const [x,y,w,h]=rect
      c.save();c.translate(x,y)
      c.beginPath();c.rect(0,0,w,h);c.clip();draw(w,h);c.restore()
    }
    function fill(color:string|CanvasGradient,x:number,y:number,w:number,h:number){
      c.fillStyle=color;c.fillRect(x,y,w,h)
    }
    function grad(colors:string[],x:number,y:number,w:number,h:number,horizontal=false){
      const g=c.createLinearGradient(x,y,x+(horizontal?w:0),y+(horizontal?0:h))
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
      fill(g,x,y,w,h)
    }
    function type(t:string,x:number,y:number,size:number,width:number,color='#fff',bold=true){
      c.font=(bold?'bold ':'')+size+'px Arial, sans-serif';c.fillStyle=color;fitText(c,t,x,y,width)
    }
    function grain(w:number,h:number,n:number){
      if(sheet!==hallSheet)n=Math.ceil(n/5)
      for(let i=0;i<n;i++)fill(i%2?'#ffffff18':'#1c1e2716',rand()*w,rand()*h,rand()*3+1,1+rand())
    }
    region('blade',(w,h)=>{
      if(sheet===exitSheet){
        fill('#f4f6f8',0,0,w,h);fill('#007ac9',0,0,w,9)
        fill('#ffe256',42,17,116,53)
        type('B',81,58,43,54,'#192834')
        type('Ulos  Utgång',180,55,42,630,'#192834')
        type('↑',883,65,57,95,'#007ac9')
        return
      }
      grad(['#cd101d','#ed1e22','#bc0d14'],0,0,w,h*.53)
      grad(['#dddfe3','#f9f8f6','#e1e2df'],0,h*.53,w,h*.47)
      type('M',10,38,43,51)
      type(fi,78,35,34,385)
      type(sv,470,35,33,370,'#fff',false)
      fill('#0767b2',0,45,77,39);fill('#0767b2',w-103,45,103,39)
      type('↕',12,78,36,22);type('♿︎',37,76,28,34)
      type('↘',w-96,77,35,30);type(door,w-39,78,37,32)
  })
  // Outside the outer glass: filtered sky, grouped tree crowns and nearby
  // apartment blocks. At Sotkatie keep the waterline visible across the bay.
  function street(){
    grad(['#b6d6ee','#e5eff6','#fffef7','#ccd6d2','#7e8d8a'],0,0,512,428)
    if(sea){
      grad(['#bac9cc','#cde4ef','#9fb7c1','#bcdbdf'],0,218,512,96)
      for(let i=0;i<110;i++)fill('#e1f4fa88',rand()*512,219+rand()*79,4+rand()*21,1)
      for(let i=0;i<14;i++){
        const x=rand()*512,h=7+rand()*37
        fill('#79706b',x,254-h,1,h);fill('#f1efeb',x-4,252,11,3)
      }
      grad(['#a5aa80','#7e8d66','#8e9769'],0,305,512,33)
      fill('#8a8f91',0,341,512,87)
    }else{
      for(let i=0;i<6;i++){
        const x=i*102-31,y=28+rand()*88
        grad([harbour?'#bc8b74':'#e8e2d4','#a3acaa','#777e7a'],x,y,98,269-y)
        fill('#666e70',x,y,98,3)
        for(let j=0;j<4;j++)for(let k=0;k<4;k++){
          const a=x+6+j*23,b=y+10+k*38
          fill('#dedcd0',a,b,17,26)
          fill(rand()>.26?'#66767c':'#38505d',a+1,b+1,15,23)
          fill('#aeaea2',a+5,b+1,1,23)
        }
        fill('#647478',x+2,246,94,23)
      }
      fill('#878e8f',0,268,512,59)
      fill('#d7dad4',0,280,512,3)
      for(let i=0;i<5;i++){
        const x=rand()*512
        fill('#d6d5ca',x,260,32,12);fill('#6d787c',x+3,259,23,5)
        fill('#48585f',x+3,271,6,3);fill('#48585f',x+23,271,6,3)
      }
    }
    function crown(x:number,y:number,r:number){
      for(let i=0;i<165;i++){
        const u=(rand()-.5)*2,v=(rand()-.5)*2
        if(u*u+v*v>1)continue
        c.fillStyle=rand()>.51?'#55684bf0':v<0?'#88935dd8':'#455847df'
        c.beginPath();c.arc(x+u*r,y+r*v,1+r*(.03+.12*rand()),0,Math.PI*2);c.fill()
      }
    }
    if(sea)for(let i=0;i<32;i++)crown(i*17,214,11+rand()*7)
    for(const x of (sea?[25,457,495]:[12,91,383,469])){
      const h=56+rand()*114
      fill('#656052',x,306-h,5,h)
      crown(x,306-h,37+31*rand())
    }
    for(let i=0;i<4;i++)fill('#746f62',38+i*150,120,2,197)
    for(let i=0;i<2;i++)fill('#858685',0,267+34*i,512,2)
  }
  region('view',()=>{
    street()
    grad(['#26445242','#effaff40','#9ec0cf26','#8195a330'],0,0,512,428)
    for(let i=0;i<40;i++)fill('#ffffff1f',rand()*512,0,rand()*8,428)
  })
  region('glass',(w,h)=>{
    // Through the doors: an inner set of frames, louvres and a lit floor.
    grad(['#1c2226','#566369','#313b3d','#23282b'],0,0,w,h)
    grad(['#b0b1a6','#797d7c','#5a5d5d'],0,272,w,156)
    for(let i=0;i<8;i++){
      const x=-45+i*85
      fill('#293039',x,130,79,141)
      grad(['#d2dbe0','#b1c2bc','#626e68','#a4a8a2'],x+6,137,69,126)
      fill('#383d3b',x+34,137,3,128)
      fill('#b4b1a5',x+6,216,69,4);fill('#d1cdc0',x+3,263,72,5)
      fill('#d7dcd5',x+7,83,62,3);fill('#f7f4e3',x+17,115,42,3)
      fill('#292f30',x+2,2,6,269)
      grad(['#d8dcde89','#bcb7a61f'],x+7,272,64,127)
    }
    for(let i=0;i<5;i++)fill('#454d4f66',0,281+i*i*8,512,1)
    c.globalAlpha=.35;street()
    c.globalAlpha=1
    grad(['#2c363cd4','#39729148','#223d4435','#16222a69','#2d383985'],0,0,w,h)
    for(let i=0;i<7;i++){
      const x=rand()*w
      grad(['#ffffff05','#eafaff25','#d5ecff09'],x,0,40+rand()*42,h,true)
    }
  })
  region('tile',(w,h)=>{
    // The harbour hall has a fine ceramic grid; the two western pavilions
    // have markedly larger stone / enamel pieces.
    const cols=harbour?28:6,rows=harbour?16:4
    fill(harbour?'#b4b3b0':'#b0aca7',0,0,w,h)
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const k=213+Math.floor(rand()*11)
      fill('rgb('+k+','+k+','+(k-4)+')',i*w/cols,j*h/rows,w/cols-1,h/rows-1)
    }
    grain(w,h,5500)
  })
  region('grid',(w,h)=>{
    fill('#232125',0,0,w,h)
    for(let j=1;j<h;j+=4)fill('#53565a',0,j,w,1)
    for(let i=1;i<w;i+=4)fill('#414347',i,0,1,h)
    for(let j=0;j<h;j+=h/4)fill('#777579',0,j,w,1.5)
    for(let i=0;i<w;i+=w/7)fill('#696b6c',i,0,1.5,h)
  })
  region('steel',(w,h)=>{
    grad(['#606569','#a09e9c','#dddcd5','#a4a7aa','#6e7578','#7d807e','#b9bab6','#deded2','#aeafb2','#8a8c8f'],0,0,w,h,true)
    grad(['#241e2230','#f4e6d032','#f7feff55','#524f552c','#24201f6b'],0,0,w,h)
    for(let i=0;i<480;i++)fill('#fff2ea0e',rand()*w,rand()*h,42,1)
  })
  region('slate',(w,h)=>{
    fill('#5b5859',0,0,w,h)
    for(let j=0;j<6;j++)for(let i=-1;i<=5;i++){
      const x=(i+.5*(j%2))*w/5,y=j*h/6
      const t=rand()
      grad(t<.34?['#777779','#737074']:t<.67?['#69676b','#79777a']:['#7b7876','#7e7b77'],x,y,w/5-1.6,h/6-1.5)
      for(let k=0;k<8;k++)fill('#c2b9bc24',x+rand()*43,y+rand()*31,8+rand()*21,1)
    }
    grain(w,h,12400)
  })
  region('board',(w,h)=>{
    if(id===LAUTTASAARI&&door==='B'){
      grad(['#273437','#1e282c','#202f34'],0,0,w,h)
      type('LAUTTIS',28,57,58,287,'#f9ffff',false)
      return
    }
    grad(['#004692','#05549c','#033677'],0,0,w,h)
    type('M',9,28,21,24);type('Itään   Österut',38,28,21,252)
    type('M',9,58,21,24);type('Länteen   Västerut',38,58,21,252)
    fill('#e4faff92',5,33,w-10,1)
  })
  region('map',(w,h)=>{
    fill('#e7e9e9',0,0,w,h);fill('#026da9',0,0,w,38)
    type(fi+'   '+sv,10,26,19,312)
    // A compact station diagram, not a timetable frozen at the size of one
    // service pack. Destinations on the real platform displays stay live.
    const short=sea?'Sotkatie':harbour?'Itämerenkatu':door==='A'?'Gyldénintie':'Lauttis'
    const svStreet=sea?'Dykandsvägen':harbour?'Östersjögatan':door==='A'?'Gyldénsvägen':'Lauttis'
    fill('#ccd8d1',14,54,306,95)
    fill('#e7e9e9',44,78,246,14)
    fill('#e7e9e9',111,47,19,106)
    fill('#9cabb2',204,92,76,45)
    fill('#b4c3b9',48,100,54,37)
    fill('#bc311f',118,78,17,17);type('M',120,91,12,12)
    type(short,145,80,15,134,'#183650')
    type(svStreet,145,99,13,134,'#183650',false)
    fill('#006cac',16,167,302,42)
    type('Laiturit   Plattformar',30,192,17,250)
    type('M',287,194,20,19)
  })
  })
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}

type Panel=[Point,Point,Point,Point]
export function fitPanel([a,b,c,d]:Panel,aspect:number,border?:(quad:Panel,side:0|1|2|3)=>void):Panel{
  const span=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
  const width=span(a,b)+span(d,c),height=span(a,d)+span(b,c)
  const scale=width/(height*aspect)
  if(!Number.isFinite(scale)||scale<=0||Math.abs(scale-1)<.0001)return [a,b,c,d]
  const t=(1-Math.min(scale,1/scale))/2
  const inset=(p:Point,q:Point):Point=>[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])]
  if(scale>1){
    const l=inset(a,b),r=inset(b,a),u=inset(d,c),v=inset(c,d)
    border?.([a,l,u,d],0);border?.([r,b,c,v],1)
    return [l,r,v,u]
  }
  const l=inset(a,d),r=inset(b,c),u=inset(d,a),v=inset(c,b)
  border?.([a,b,r,l],2);border?.([u,v,c,d],3)
  return [l,r,v,u]
}

// Unlike the repeating floor batches, a pane may need a horizontal crop,
// e.g. to carry the horizon around a segmented glass drum without restarting.
export class WestPanels {
  private xyz:number[]=[]
  private uv:number[]=[]
  private colors:number[]=[]
  private indices:number[]=[]
  constructor(private world:(p:Point)=>Point, private map:CanvasTexture, private sheet:Sheet=hallSheet){}
  panel(key:Finish,a:Point,b:Point,c:Point,d:Point,color=0xffffff,light:Shade=[1,1,1,1],crop=[0,1,0,1]){
    const rect=this.sheet.panels[key]
    if(!rect)throw Error('Missing western finish: '+key)
    const [x,y,w,h]=rect,tint=new Color(color)
    const stamp=(points:Panel,region=crop)=>{
      const i=this.xyz.length/3
      for(const [j,p] of points.entries()){
        this.xyz.push(...p)
        this.colors.push(tint.r*light[j],tint.g*light[j],tint.b*light[j])
        const u=region[j===0||j===3?0:1],v=region[j<2?2:3]
        this.uv.push((x+1+u*(w-2))/1024,1-(y+h-1-v*(h-2))/this.sheet.height)
      }
      this.indices.push(i,i+1,i+2,i,i+2,i+3)
    }
    const quad:Panel=[this.world(a),this.world(b),this.world(c),this.world(d)]
    if(key!=='blade'&&key!=='board'&&key!=='map')return stamp(quad)
    const aspect=(w-2)*Math.abs(crop[1]-crop[0])/((h-2)*Math.abs(crop[3]-crop[2]))
    stamp(fitPanel(quad,aspect,(edge,side)=>{
      const uv=crop.slice()
      uv[side^1]=uv[side]
      stamp(edge,uv)
    }))
  }
  finish(group:Group){
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(this.xyz,3))
    geo.setAttribute('color',new Float32BufferAttribute(this.colors,3))
    geo.setAttribute('uv',new Float32BufferAttribute(this.uv,2))
    geo.setIndex(this.indices)
    const mat=new MeshBasicMaterial({map:this.map,vertexColors:true,side:DoubleSide,fog:false})
    group.add(new Mesh(geo,mat))
    const map=this.map
    return ()=>{geo.dispose();mat.dispose();map.dispose()}
  }
}

export function westPanels(world:(p:Point)=>Point,station:StationNames,label:string,high:boolean,exterior:boolean|'exit'=false){
  const sheet=exterior==='exit'?exitSheet:exterior?doorSheet(station.id,label):hallSheet
  return new WestPanels(world,artwork(station,label,high,sheet),sheet)
}
