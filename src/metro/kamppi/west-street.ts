import {CanvasTexture,FrontSide,Group,Mesh,MeshBasicMaterial,Plane,ShapeUtils,SRGBColorSpace,Vector2,Vector3} from 'three'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import type {StationContact} from '../access/walk-surface.js'
import {stationStep} from '../access/walk-surface.js'
import type {StreetPortal} from '../access/street-portal.js'
import {kamppiApron,kamppiDoorFascia,kamppiHallY,kamppiInHall,kamppiLocal,kamppiStation,kamppiThreshold,kamppiWestDoors,kamppiWestHall,
  kamppiWestLower,kamppiWestPackMatches,kamppiWestRun,kamppiWestUpper,kamppiWorld,fitKamppiWestOwner,westU,westV} from './west-fit.js'
export {kamppiArchive,kamppiStation} from './west-fit.js'
type XY=readonly [number,number]
type Door=(typeof kamppiWestDoors)[number]
const run=kamppiWestRun,low=kamppiWestLower,high=kamppiWestUpper,rise=high-low
const lane=2.18,edge=3.405,platformS=run+3.35
// The native island and the authored floor overlap here. At platform level
// the journey selects the authored contact whenever contains() claims a
// candidate, so that claim must stop at the same physical toe as its floor.
const platformJoinS=platformS+.15
const height=(s:number)=>low+escalatorHeight(run-Math.max(0,Math.min(run,s)),run,rise)
export const kamppiWestWalk=(s:number,d=lane):Point=>kamppiWorld([s,height(s),d])
const light=0xfdf6e8,dark=0x36353a,metal=0x939796,stone=0xbebcb7,ceil=0xf0efeb
const center=(d:number)=>[-lane,0,lane].reduce((a,b)=>Math.abs(b-d)<Math.abs(a-d)?b:a)
const doorSpan=(door:Door,s:number,d:number)=>door.axis===0?
  [(s-door.s)*door.side,d-door.d] as const:[(d-door.d)*door.side,s-door.s] as const
const aprons=kamppiWestDoors.map(kamppiApron)
const inApron=(s:number,d:number)=>{
  for(const a of aprons){
    const [u,v]=doorSpan(a.d,s,d)
    if(u>-.04&&u<=a.remote+.20&&Math.abs(v)<a.half+.05)return a
  }
}
const shoulder=(s:number,d:number)=>s>=-.37&&s<=platformJoinS&&Math.abs(d)<edge+.025
export const kamppiWestRoomCut=()=>{
  const [x,y,z]=kamppiWorld([run-.76,low,0])
  const a=x*westU+z*westV,d=-x*westV+z*westU
  return [new Plane(new Vector3(-westU,0,-westV),a),
    new Plane(new Vector3(westU,0,westV),-a-4.11),
    new Plane(new Vector3(westV,0,-westU),d-edge),
    new Plane(new Vector3(-westV,0,westU),-d-edge),
    new Plane(new Vector3(0,-1,0),y+.064)]
}

export function createKamppiWestStreet(quality:'high'|'light',station:Station):StreetPortal[]{
  if(!kamppiWestPackMatches(station))return []
  const group=new Group();group.name='Kamppi · health-centre A/B/C, one current west hall and bank'
  const structural=new Batch(kamppiWorld),glazing=new Batch(kamppiWorld)
  const frees:(()=>void)[]=[]
  const quad=(a:XY,b:XY,c:XY,d:XY,y:number,tint:number)=>{
    const p=([s,d]:XY):Point=>[s,y,d]
    structural.quad(p(a),p(b),p(c),p(d),tint)
  }
  const flat=(a:number,b:number,l:number,r:number,y:number,tint:number)=>
    quad([a,l],[b,l],[b,r],[a,r],y,tint)
  const rect=(a:XY,b:XY,y:number,h:number,tint:number,batch=structural)=>{
    batch.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],tint,[.78,.82,1,.94])
  }
  const roof=high+3.77
  for(const [a,b,c] of ShapeUtils.triangulateShape(kamppiWestHall.map(p=>new Vector2(...p)),[])){
    const p=(i:number):Point=>{const [s,d]=kamppiWestHall[i];return [s,kamppiHallY(s,d)+.006,d]}
    const A=p(a),B=p(b),C=p(c)
    structural.quad(A,B,C,C,stone)
    quad(kamppiWestHall[a],kamppiWestHall[b],kamppiWestHall[c],kamppiWestHall[c],roof,ceil)
  }
  for(const a of aprons){
    // Millimetres of overlap are intentional at the architected sill. A's
    // actual building line projects across the threshold in the frozen city.
    const y=a.d.y+.007,p=[a.planar(-.092,-a.half),a.planar(a.remote,-a.half),
      a.planar(a.remote,a.half),a.planar(-.092,a.half)] as const
    if(a.d.label==='A'){
      // Body support probes the edge at +/-19 cm. Keep the narrow stone
      // apron under that margin, beyond where the original street takes
      // over locomotion, rather than forcing a long step to cross a gap.
      const floor=(u:number,v:number,h:number):Point=>{const [s,d]=a.planar(u,v);return [s,h,d]}
      const end=a.remote+.254,approach=a.remote-.29
      structural.quad(floor(-.092,-a.half,y),floor(approach,-a.half,y),
        floor(approach,a.half,y),floor(-.092,a.half,y),stone)
      structural.quad(floor(approach,-a.half,y),floor(end,-a.half,16.367),
        floor(end,a.half,16.367),floor(approach,a.half,y),stone)
      rect(p[0],p[1],y-.045,y+2.98,0x939797)
      rect(p[2],p[3],y-.045,y+2.98,0xb0b4b2)
      quad(...p,y+2.98,ceil)
    }else quad(...p,y,stone)
  }
  for(let i=0;i<kamppiWestHall.length;i++){
    const a=kamppiWestHall[i],b=kamppiWestHall[(i+1)%kamppiWestHall.length]
    if(a[0]===0&&b[0]===0){rect(a,b,high+3.66,roof,dark);continue}
    const door=kamppiWestDoors.find(q=>a[q.axis]===b[q.axis]&&(q.axis===0?q.s:q.d)===a[q.axis])
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.1),splits=[0,1]
    const dim=door?.axis===0?1:0
    if(door)for(const sign of [-1,1])splits.push(((dim===0?door.s:door.d)+sign*door.width-a[dim])/(b[dim]-a[dim]))
    for(let k=1;k<n;k++)splits.push(k/n)
    const cuts=[...new Set(splits.filter(t=>t>=0&&t<=1))].sort((a,b)=>a-b)
    const point=(t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
    for(let j=1;j<cuts.length;j++){
      const u=point(cuts[j-1]),v=point(cuts[j]),m=point((cuts[j-1]+cuts[j])*.5)
      const y=Math.min(kamppiHallY(...u),kamppiHallY(...v))-.025
      const open=door&&Math.abs(m[dim]-(dim===0?door.s:door.d))<door.width
      if(open){rect(u,v,door.y+2.53,roof,0x555c5e);continue}
      rect(u,v,y,y+.25,0x707475)
      if(door||i===1||i===11||i===19){
        // Fixed architectural panes can look back to the real city. Their
        // sill/transom and the glazed faces share the physical obstacle.
        rect(u,v,y+.25,y+2.55,0x849ea8,glazing)
        rect(u,v,y+.32,y+.373,metal)
        rect(u,v,y+1.38,y+1.415,metal)
        rect(u,v,y+2.55,roof,0xb6b9b7)
      }else {
        rect(u,v,y+.25,y+1.33,0xc1c3be)
        rect(u,v,y+1.34,roof,i>16?0xa6a7a5:0xdedfd8)
      }
      structural.box(u[0],y,u[1],.042,2.62,.038,metal)
    }
  }
  // Fitted opposing walls, no copy of the protected photographic artwork:
  // the real curved blue-glass wall reads as successive pale-water panes.
  for(let i=0;i<18;i++){
    const f=i/18,t=(i+1)/18
    const p=(w:number):XY=>[-7.65+5.3*w,5.76+1.8*(1-w)**2]
    const a=p(f),b=p(t)
    if(![a,b].every(([s,d])=>kamppiInHall(s,d)))continue
    rect(a,b,high+.12,high+2.67,[0x607981,0x76969e,0x64868b,0x7f9fa9][i%4])
    rect(a,b,high+.12,high+.24,0x797e7c)
  }
  // Belt-relative spot rails and lighter tiled ceiling above the hall.
  for(const [s,d] of [[-11.5,-11.1],[-11.45,-7.05],[-11.2,-2.58],[-11.22,2.85],[-11.6,7.65],[-13,12.15],[-13,15.62],
    [-22,8.85],[-26.7,8.97],[-31.5,9.06],[-5.74,-2.9],[-5.74,2.9],[-2.61,-1.99]]){
    structural.box(s,roof-.101,d,.082,.11,1.68,0x2d3335)
    for(const t of [-.59,0,.59])structural.box(s,roof-.145,d+t,.081,.065,.13,light)
  }
  // The real three lanes share one bank. The standard three-lane escalator
  // has an offset origin; shifting it by half a lane aligns all 3 OSM axes.
  const escalator=createEscalator({run,rise,width:lane*3,quality,lanes:3})
  escalator.group.position.set(...kamppiWorld([run,low,lane/2]))
  escalator.group.rotation.y=Math.atan2(westV,-westU)
  group.add(escalator.group)
  const n=Math.ceil(run/(quality==='high'?.42:.74))
  const wallTop=(s:number,d:number)=>height(s)+3.54+.145*Math.sin(s*.66)+.085*(d/1.7)**2
  for(let i=0;i<n;i++){
    const u=i*run/n,v=(i+1)*run/n,a=height(u),b=height(v)
    structural.quad([u,a-.24,-edge],[v,b-.24,-edge],[v,b-.24,edge],[u,a-.24,edge],0x55585b)
    for(const side of [-1,1]){
      const d=side*edge
      structural.quad([u,a-.24,d],[v,b-.24,d],[v,b+3.78,d],[u,a+3.78,d],dark,[.47,.49,1.08,1.05])
      const q=d-side*.012
      structural.quad([u,a+.21,q],[v,b+.21,q],[v,b+.284,q],[u,a+.284,q],0x949c9b)
      if(i%(quality==='high'?4:3)===1){
        structural.box(u,a+1.93,d-side*.135,.12,.078,.20,0x24292b)
        structural.box(u,a+1.99,d-side*.224,.094,.047,.032,light)
      }
    }
    for(let j=0;j<12;j++){
      const l=-edge+j*edge/6,r=l+edge/6,p=(s:number,d:number):Point=>[s,wallTop(s,d),d]
      structural.quad(p(u,l),p(v,l),p(v,r),p(u,r),j<2||j>=10?0x727176:ceil)
      if(j>=2&&j<10)structural.quad([u,wallTop(u,l)-.006,l],[v,wallTop(v,l)-.006,l],
        [v,wallTop(v,l+.019)-.006,l+.019],[u,wallTop(u,l+.019)-.006,l+.019],0xc0beb9)
    }
  }
  // Existing native platform owns the floor between the two tracks. Only
  // the small apron/head liner joins it, without coplanar surfacing.
  flat(run-.02,platformS,-edge,edge,low-.012,0xc2c2b9)
  flat(run,platformS,-edge,edge,low+3.48,ceil)
  for(const d of [-edge,edge])rect([run,d],[platformS-.64,d],low-.06,low+3.48,0xbdc2bf)
  const sign=(a:XY,b:XY,y:number,txt:string,foot:string)=>{
    if(typeof document==='undefined')return
    const c=document.createElement('canvas');c.width=768;c.height=115
    const ctx=c.getContext('2d');if(!ctx)return
    ctx.fillStyle='#cd3022';ctx.fillRect(0,0,768,72);ctx.fillStyle='#f1f0e7';ctx.fillRect(0,72,768,43)
    ctx.fillStyle='#fff';ctx.font='bold 42px sans-serif';ctx.fillText(txt,18,51,728)
    ctx.fillStyle='#194147';ctx.font='bold 28px sans-serif';ctx.fillText(foot,18,103,728)
    const tex=new CanvasTexture(c);tex.colorSpace=SRGBColorSpace
    const bch=new Batch(kamppiWorld,tex)
    bch.quad([a[0],y,a[1]],[b[0],y,b[1]],[b[0],y+.43,b[1]],[a[0],y+.43,a[1]],0xffffff)
    const free=bch.finish(group)
    const mesh=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
    mesh.material.side=FrontSide
    frees.push(()=>{free();tex.dispose()})
  }
  for(const door of kamppiWestDoors){
    sign(...kamppiDoorFascia(door),door.y+2.61,'M   Kamppi · Kampen',door.label+'   '+door.name)
    sign(...kamppiDoorFascia(door,true),door.y+2.60,'Ulos / Utgång',door.label+'   '+door.name)
  }
  sign([-.26,-2.92],[-.26,2.92],high+2.88,'M   Kamppi · Kampen','Metrolaituri / Metroplattform')
  sign([run+.125,2.96],[run+.125,-2.96],low+2.98,'Ulos / Utgång','A  Salomonkatu   B  Runeberginkatu   C  Kampinkuja')
  const freeMesh=structural.finish(group),freeGlass=glazing.finish(group)
  const glass=group.children.at(-1) as Mesh<never,MeshBasicMaterial>
  glass.material.transparent=true;glass.material.opacity=.31;glass.material.depthWrite=false
  const probe=eastMeshProbe(group,escalator.group)
  const isShaft=(s:number)=>s>.27&&s<run-.26
  const isLane=(d:number)=>Math.abs(center(d)-d)<.71
  const contact:StationContact={
    floor(p,x,z){
      const [s,,d]=kamppiLocal([x,p[1],z]),[a,,b]=kamppiLocal(p)
      if(isShaft(s)){
        if(!isLane(d)||isShaft(a)&&center(d)!==center(b))return
        const y=height(s)
        return Math.abs(p[1]-y)<.21?y:undefined
      }
      if(s>=run-.31&&s<=platformJoinS&&Math.abs(d)<edge-.19&&Math.abs(p[1]-low)<.204)return low
      if(s>=-.39&&s<=.297&&Math.abs(d)<edge-.19&&Math.abs(p[1]-high)<.204)return high+.006
      if(!kamppiInHall(s,d)&&!inApron(s,d))return
      return probe.contact(p,x,z)
    },
    obstructed(a,b){
      const [s,,d]=kamppiLocal(a),[u,,v]=kamppiLocal(b)
      if(isShaft(s)&&isShaft(u)&&center(d)!==center(v))return true
      return probe.body(a,b,false)
    },
    carry(p){
      const [s,,d]=kamppiLocal(p)
      if(s<.42||s>run-.44||!isLane(d))return
      const v=escalatorSpeed(run,rise)*(center(d)>0?1:-1)
      return {x:v*westU,z:v*westV}
    },
  }
  const contains=(p:Point)=>{
    const [s,y,d]=kamppiLocal(p)
    return shoulder(s,d)&&Math.abs(y-height(s))<.25||
      Math.abs(y-kamppiHallY(s,d))<.27&&(kamppiInHall(s,d)||!!inApron(s,d))
  }
  const vertex=(a:number)=>a.toFixed(7)
  const poly=kamppiWestHall.map(([a,b],i)=>{
    const [c,d]=kamppiWestHall[(i+1)%kamppiWestHall.length]
    if(Math.abs(b-d)<1e-7)return ''
    return 'if((v>'+vertex(b)+')!=(v>'+vertex(d)+')&&s<('+vertex(c-a)+')*(v-'+
      '('+vertex(b)+'))/('+vertex(d-b)+')+'+vertex(a)+') inside=!inside;'
  }).join('')
  function terrainCut(x?:number,z?:number,span=0){
    if(x!==undefined&&z!==undefined&&(x>-852||x+span< -901||z>180||z+span<132))return ''
    return '{vec2 p=worldPos.xz-vec2(-871.841780,147.323519);float s=dot(p,vec2('+
      vertex(westU)+','+vertex(westV)+')),v=dot(p,vec2('+vertex(-westV)+','+vertex(westU)+'));bool inside=false;'+
      poly+'if((inside||s>-.018&&s<8.38&&abs(v)<3.415)&&worldPos.y>16.15&&worldPos.y<20.38)discard;}'
  }
  const streetMove=(from:Point,x:number,z:number)=>{
    const [s,,v]=kamppiLocal([x,from[1],z]),a=inApron(s,v)
    if(!a||a.d.label!=='A'||Math.abs(from[1]-a.d.y)>.18)return
    const [u,d]=doorSpan(a.d,s,v)
    if(u<.19||u>a.remote-.03||Math.abs(d)>a.half-.20)return
    return stationStep(contact,{x:from[0],y:from[1],z:from[2],bearing:0,pitch:0},x,z)?.[1]??false
  }
  const common={station:kamppiStation,roomName:'Kamppi west · health centre',surfaceKey:'7-0',group,contact,contains,
    terrainCut,streetSight:(at:Point)=>at[1]>13.8,streetMove,fitTile:fitKamppiWestOwner,stationRoomCut:kamppiWestRoomCut,
    update(clock:number){escalator.update(clock);group.updateMatrixWorld(true)},
    dispose(){freeMesh();freeGlass();frees.forEach(f=>f());escalator.dispose();group.removeFromParent();group.clear()},
  }
  return kamppiWestDoors.map(door=>{
    const threshold=kamppiThreshold(door),a=kamppiApron(door),[s,d]=a.planar(door.approach,0)
    return {...common,threshold,label:door.label,streetName:door.name,entrance:door.id,
      streetStart:kamppiWorld([s,door.y,d]),streetStartBearing:threshold.outward+Math.PI,
      facadeHalfWidth:door.width+.072,pavementApron:.93}
  })
}
