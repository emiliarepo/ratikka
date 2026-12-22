// One opaque batch per nearby cell. Locations and N2000 thresholds come from
// the same compiler pass as the ground, wall outlines and blocked samples.
import {Batch,linePose,paint,xyz,type Point,type LinePose} from '../../../render/mesh.js'
import {finite,list,numbers,record} from '../../../core/rc.js'
import type {Building,Tile} from '../../ground/spatial.js'
import {displayPanels,streetRows} from '../../buildings/shopfronts/model.js'

type ShopSite=readonly [kind:string,id:string,x:number,y:number,z:number,yaw:number,width:number,depth:number]
type LocalPoint=(u:number,h:number,v:number)=>Point
type LocalBox=(u:number,h:number,v:number,a:number,b:number,c:number,ink:number)=>void
type SompaHints=Record<string,unknown>
type Facade=Building & {seed:number;base:number;sompa:SompaHints}

function siteRow(value:unknown):value is ShopSite {
  return list(value)&&value.length===8&&typeof value[0]==='string'&&typeof value[1]==='string'
    &&numbers(value.slice(2))
}
function facade(value:Building):value is Facade {
  return record(value.sompa)&&finite(value.seed)&&finite(value.base)
}
function path(value:unknown):value is Point[] {
  return list(value)&&value.length>=2&&Array.from(value).every(point=>numbers(point)&&point.length===3)
}


const iron=0x34434a, zinc=0x798384, chalk=0xe6dfcd, pine=0xbd8655
const trim=[0x446764,0x854431,0x304451,0x8c6441,0x605958]

function crane(batch:Batch,p:LinePose,seed:number,near:boolean){
  const orange=0xeaa533,bar=0xba6c20,H=seed?31:39
  const pt=(u:number,h:number,v:number)=>xyz(p,v,h,u)
  const box=(u:number,h:number,v:number,a:number,b:number,c:number,color:number)=>batch.axis(p,v,h,u,c,b,a,color)
  const strut=(a:Point,b:Point,w=.1,c=orange)=>batch.beam(pt(...a),pt(...b),w,w,c)
  box(0,.35,0,4.6,1.15,4.6,zinc)
  for(const s of [-1,1]){
    for(const t of [-1,1])box(s,H/2,t,.205,H,.205,orange)
    for(let i=0;i<14;i++){
      const a=i*H/14,b=(i+1)*H/14,q=i%2?1:-1
      strut([s,a,q],[s,b,-q],.13,bar)
      strut([q,a,s],[-q,b,s],.13,bar)
      if(near)box(0,a,s,2,.093,.093,orange)
    }
    strut([-10,H,s*.7],[32,H,s*.7],.19)
    for(let i=-10;i<32;i+=2){
      strut([i,H,s*.7],[i+1,H+1.55,0])
      strut([i+1,H+1.55,0],[i+2,H,s*.7])
    }
    strut([0,H,s],[0,H+6,0],.22)
  }
  strut([-10,H+1.55,0],[32,H+1.55,0],.15)
  for(const u of [-9,12,26])strut([0,H+6,0],[u,H+1.55,0],.069,iron)
  box(0,H-.33,0,4,.65,3.8,bar)
  box(1.48,H+.51,1.29,1.74,2.18,1.12,chalk)
  box(1.58,H+.69,1.34,1.61,1.4,1.18,iron)
  for(let i=0;i<5;i++)box(-9.45+i*.67,H-.12,0,.61,2.2,1.8,zinc)
  box(14,H-.3,0,1.6,.53,1.6,iron)
  for(const u of [13.7,14.3])strut([u,H,0],[14,H-8,0],.039,iron)
  box(14,H-8,0,.46,.88,.32,orange)
}

function planter(batch:Batch,pt:LocalPoint,box:LocalBox,w:number,near:boolean){
  box(0,.18,0,w,.69,1.28,0x806959)
  box(0,.52,-.22,w+.03,.11,.85,pine)
  for(let i=-2;i<=2;i++)box(0,.59,-.22+i*.154,w,.044,.138,0xba8251)
  box(0,.57,.37,w,.24,.49,0x935438)
  box(0,.699,.37,w-.12,.04,.39,0x503a2e)
  const leaves=[0x476039,0x728145,0x8e9c54,0x546936]
  for(let j=0;j<20;j++){
    const u=(j-9.5)*.177,v=.37+.1*Math.sin(j*4.9)
    const h=.95+.083*Math.cos(j*2.7)
    for(let i=0;i<(near?8:4);i++){
      const a=i*2.4+j,s=Math.sin(a),c=Math.cos(a)
      const mid=pt(u+.095*c,h-.115,v+.09*s)
      const end=pt(u+.19*c,h+.06*Math.cos(a*4),v+.17*s)
      const dx=.065*s,dz=.065*c
      batch.quad(pt(u,.7,v),[mid[0]+dx,mid[1],mid[2]+dz],end,
        [mid[0]-dx,mid[1],mid[2]-dz],leaves[(i+j)%4])
    }
    if(!near||j%3===0)continue
    batch.beam(pt(u,.69,v),pt(u,h+.063,v),.014,.014,leaves[0])
    for(let i=0;i<5;i++){
      const a=i*1.257,c=Math.cos(a),s=Math.sin(a)
      const petal=(l:number,r:number)=>pt(u+c*l-s*r,h+.062+l*.48,v+s*l+c*r)
      batch.quad(petal(0,0),petal(.047,.036),petal(.073,0),petal(.047,-.036),
        j%2?0xf9b339:0xd98698)
    }
  }
}

function site(batch:Batch,[kind,id,x,y,z,yaw,w,d]:ShopSite,near:boolean){
  const p=linePose(x,y,z,yaw),seed=Number(id.split('/').pop())
  const box=(u:number,h:number,v:number,a:number,b:number,c:number,color:number)=>batch.axis(p,v,h,u,c,b,a,color)
  const pt=(u:number,h:number,v:number)=>xyz(p,v,h,u)
  if(kind==='crane')return crane(batch,p,seed,near)
  if(kind==='seat')return planter(batch,pt,box,w,near)
  if(kind==='fence'){
    const face=seed%9<3?0x34565d:seed%9<6?0x567d80:0x96a9a0
    box(0,.06,0,w,.46,d,0x918b80)
    box(0,1.08,0,w,1.81,.086,face)
    box(-w/2,1.09,0,.085,1.95,.14,zinc)
    if(!near)return
    box(0,1.99,0,w,.064,.125,iron)
    // Harbour-coloured cut-paper waves run across the plywood bays.
    for(const side of [-.046,.046]){
      const a=.87+.32*Math.sin(seed*1.17),b=.87+.32*Math.sin((seed+1)*1.17)
      batch.quad(pt(-w/2,a,side),pt(w/2,b,side),pt(w/2,b+.16,side),pt(-w/2,a+.16,side),chalk)
    }
    if(seed%4===0){
      box(-w*.39,1.52,0,.41,.42,.103,0xe39c21)
      box(-w*.39,1.55,0,.048,.19,.114,iron)
      box(-w*.39,1.405,0,.048,.05,.114,iron)
    }
    return
  }
  const hut=kind==='hut',h=hut?2.86:1.55
  // Zinc end caps own the full ends above the skirt and the outer
  // 15 cm of the top. Keep the buried return at the original width.
  const body=hut?0xc99c62:0x9b5032,end=w/2,side=d/2,trimWidth=.15
  const top=end-trimWidth
  batch.quad(pt(-top,h,-side),pt(-top,h,side),pt(top,h,side),pt(top,h,-side),body)
  batch.quad(pt(end,-.26,-side),pt(end,-.26,side),pt(-end,-.26,side),pt(-end,-.26,-side),body)
  for(const s of [-1,1]){
    const x=s*end,z=s*side
    batch.quad(pt(-x,-.26,z),pt(x,-.26,z),pt(x,h,z),pt(-x,h,z),body)
    batch.quad(pt(x,-.26,z),pt(x,-.26,-z),pt(x,0,-z),pt(x,0,z),body)
  }
  box(0,h,0,w+.09,.15,d+.12,iron)
  box(0,.23,0,w+.04,.19,d+.04,iron)
  for(const s of [-1,1]){
    box(s*(end-trimWidth/2),h/2,0,trimWidth,h,d+.09,zinc)
    if(hut){
      box(s*1.41,1.7,-d/2,1.9,1.14,.11,chalk)
      box(s*1.41,1.7,-d/2-.07,1.73,.98,.05,0x384e57)
      box(s*1.41,1.7,-d/2-.11,.07,.98,.05,chalk)
    }
  }
  if(hut){
    box(0,1.21,d/2,.99,2.25,.12,iron)
    box(0,1.22,d/2+.065,.86,2.14,.043,chalk)
    box(0,1.68,d/2+.1,.64,.8,.034,0x455b62)
    for(const s of [-1,1]){
      box(s*1.65,1.66,d/2,1.76,1.21,.12,chalk)
      box(s*1.65,1.66,d/2+.07,1.59,1.04,.04,0x455b62)
    }
  }
  if(!hut)for(let i=-2;i<=2;i++)box(i*1.12,h/2,0,.11,h,d+.18,iron)
}

function treads(batch:Batch,steps:Point[]){
  const [x,,z]=steps[0],[u,,v]=steps[steps.length-1],length=Math.hypot(u-x,v-z)
  const nx=(z-v)/length,nz=(u-x)/length
  const side=([x,,z]:Point,y:number,r:number):Point=>[x+nx*r,y,z+nz*r]
  for(let j=1;j<steps.length;j++){
    const a=steps[j-1],b=steps[j],h=b[1]+.021
    const l=side(a,h,-1.365),r=side(a,h,1.365)
    batch.quad(l,r,side(b,h,1.365),side(b,h,-1.365),j%2?0xa9a59a:0xb8b3a7)
    batch.quad(l,r,side(a,a[1],1.365),side(a,a[1],-1.365),0x726655)
    batch.beam(l,r,.045,.02,j===1||j===steps.length-1?0xeed590:iron)
  }
}

function passage(batch:Batch,points:Point[],head:number,near:boolean){
  // The cut returns run in opposite directions, each facing into the passage.
  const [x,,z]=points[0],[u,,v]=points[points.length-1],length=Math.hypot(u-x,v-z)
  const nx=(z-v)/length,nz=(u-x)/length
  const at=([x,y,z]:Point,h:number,d=0):Point=>[x+nx*d,y+h,z+nz*d]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    const strip=(lo:number,hi:number,d:number,color:number)=>batch.quad(at(a,lo,d),at(b,lo,d),at(b,hi,d),at(a,hi,d),color)
    const cap=(p:Point):Point=>[p[0],head,p[2]]
    batch.quad(at(a,-.36),at(b,-.36),cap(b),cap(a),i%2?0xa29381:0xb1a28e)
    strip(-.34,.4,.02,iron)
    strip(1.27,1.51,.02,0x296363)
    if(!near)continue
    batch.beam(at(a,.96,.115),at(b,.96,.115),.067,.067,pine)
    batch.beam(at(a,.96),at(a,.96,.115),.045,.045,iron)
    if(i%4===2)strip(2.51,2.61,.045,0xffedb5)
  }
}

function face(batch:Batch,b:Facade,near:boolean){
  const {steps,tunnel,head,panels,fronts}=b.sompa
  if(path(steps)){
    if(finite(head)&&list(tunnel))for(const points of tunnel)if(path(points))passage(batch,points,head,near)
    treads(batch,steps)
  }
  const accent=trim[b.seed%trim.length]
  for(const [i,[x,z,yaw,w,y,low,free]] of displayPanels(panels).entries()){
    const p=linePose(x,y,z,yaw)
    const box=(u:number,h:number,v:number,a:number,b:number,c:number,color:number)=>batch.axis(p,v,h,u,c,b,a,color)
    const panel=(u:number,h:number,v:number,a:number,b:number,color:number)=>{
      const pt=(s:number,t:number)=>xyz(p,v,h+t*b,u+s*a)
      batch.quad(pt(-.5,-.5),pt(.5,-.5),pt(.5,.5),pt(-.5,.5),color)
    }
    // Continuous granite plinth, including the surveyed base above terrain.
    const bottom=low-y-.38,top=Math.max(.31,b.base-y+.12)
    box(0,(top+bottom)/2,.012,w,top-bottom,.135,0x726f6a)
    if(!free||w<2.32)continue
    const code=(i+b.seed)%7
    if(code===0||code===4){
      // Timber ventilation screens at service bays.
      panel(0,1.45,.04,w-.19,2.38,iron)
      const n=near?Math.ceil(w/.21):6
      for(let j=0;j<n;j++)
        panel((j-(n-1)/2)*(w-.31)/n,1.45,.061,(w-.31)/n*.65,2.33,code===0?pine:zinc)
      box(0,2.72,.083,w-.12,.13,.22,accent)
      continue
    }
    const width=w-.42
    panel(0,1.53,.042,width,2.48,iron)
    panel(0,1.52,.053,width-.16,2.23,code===3?0x506671:0x304957)
    panel(0,1.98,.061,width-.18,1.29,code===2?0x77919a:0x597786)
    if(code===1||code===5)panel(0,2.29,.072,width-.18,.66,0xc0ad8a)
    box(0,2.82,.15,w-.19,.18,.38,accent)
    if(code===3||code===2){
      box(0,2.76,.46,width+.21,.093,.91,accent)
      box(0,2.67,.88,width+.21,.16,.075,accent)
    }
    box(0,.35,.105,width+.08,.105,.23,0x928879)
    if(!near)continue
    for(const side of [-1,1]){
      box(side*(width/2+.033),1.52,.1,.132,2.49,.21,accent)
      panel(side*width*.205,1.54,.085,.057,2.3,iron)
    }
    panel(0,2.17,.088,width,.065,iron)
    if(code===6){
      box(0,.65,.165,width-.32,.38,.26,0x89462e)
      for(let j=-2;j<=2;j++)box(j*(width-.64)/5,.88+.052*(j%2),.18,(width-.55)/5,.21,.23,j%2?0x536535:0x758542)
    }
  }
  for(const row of streetRows(fronts)){
    const [x,z,u,v]=row.wall,angle=Math.atan2(v-z,u-x)
    for(const d of row.doors){
      const p=linePose(x,d.y,z,angle)
      // Deep reveals either side of the door light and an overhanging hood.
      for(const side of [-1,1])batch.axis(p,.18,1.31,d.x+side*.88,.39,2.74,.11,accent)
      batch.axis(p,.46,2.72,d.x,1.02,.16,2.12,accent)
      batch.axis(p,.47,2.62,d.x,.83,.05,1.87,pine)
    }
  }
}

export function createSompa(){
  const mat=paint()
  return {
    makeTile(tile:Tile,level:number){
      if(level>1||(!tile.sompa&&!tile.buildings.some(b=>b.sompa)))return null
      const batch=new Batch()
      if(list(tile.sompa))for(const item of tile.sompa)if(siteRow(item))site(batch,item,level===0)
      for(const b of tile.buildings)if(facade(b))face(batch,b,level===0)
      return batch.mesh(mat,'Nihdinranta '+tile.key,level===0)
    },
    update(){},
    dispose(){mat.dispose()}
  }
}
