import {Group} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {finishWestHall,hallEdgeOpen,hallHasLowCeiling,hallLevel,hallRects,westHallSupport,type Rect} from './west-hall.js'
import {terrazzo} from '../../parts/platforms/finishes.js'
import {balconyTiles,arcadeWindow,brushedPanel} from './paving.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

// HSL O, at the west end of the Kaivokatu tram island. Its named OSM
// node is the intermediate landing, not where a surface player should
// be handed off. The approach is OSM 655097868, 1509739334/5, 28684053,
// 193448523/522 and the shared eastward portion of 23653322. As-built
// character is from Ark-byroo 2025 pp. 72–73, 76 and 79.
export const centralOId='n1003278927'
export const centralOIdentity=[-327.733,1.30,-51.475] as const
const oFoot=[-333.068,-.8,-51.257] as const
const oStreet=[-321.604,4.45,-51.704] as const // y from packed pavement probe
const dx=oStreet[0]-oFoot[0],dz=oStreet[2]-oFoot[2]
const run=Math.hypot(dx,dz),tx=dx/run,tz=dz/run
const half=1.14,balconyY=hallLevel,landingY=centralOIdentity[1]-balconyY,topY=oStreet[1]-balconyY
export const centralOThreshold={point:[...oStreet] as Point,outward:[tx,tz] as const,halfWidth:1}
export const centralOApron=[oStreet[0]+tx*.86,oStreet[1]-.008,oStreet[2]+tz*.86] as const
export const centralOWorld=([s,y,d]:Point):Point=>
  [oFoot[0]+s*tx-d*tz,balconyY+y,oFoot[2]+s*tz+d*tx]
export function centralOLocal([x,y,z]:Point):Point{
  const a=x-oFoot[0],b=z-oFoot[2]
  return [a*tx+b*tz,y-balconyY,-a*tz+b*tx]
}
const [upperFoot]=centralOLocal([-326.916,balconyY,-51.508])
const [lowerHead]=centralOLocal([-328.871,balconyY,-51.454])
// One west balcony spine is shared by O, the Sokos/Forum direction,
// and the short wings toward A and B. No separate ticket hall for O.
export const westBalcony={
  northJoin:[-315.72,balconyY,-73.03] as Point,
  southJoin:[-313.72,balconyY,-49.59] as Point,
  forumJoin:[-336.22,balconyY,-58.1] as Point,
}
const corridor:readonly Rect[]=[
  [-336.28,-332.92,-52.38,-50.09], // lower dry landing
  [-336.28,-333.42,-59.93,-52.38], // turn toward shared west corridor
  [-336.28,-317.14,-60.16,-56.33], // true shared west -> east walkway
]
// Without the bank's deck, only the walkway between A and B exists.
const walkway:readonly Rect[]=[...corridor,
  [-317.14,-314.11,-73.12,-48.45],
  [-315.82,-313.35,-50.91,-48.79], // B gallery join
]
const hall:readonly Rect[]=[...corridor,...hallRects]
const rooms=[...walkway,...hallRects]
const inside=(x:number,z:number,slop=0)=>
  rooms.some(([a,b,c,d])=>x>=a-slop&&x<=b+slop&&z>=c-slop&&z<=d+slop)
export function centralOContains(p:Point){
  const [x,y,z]=p,[s,h,d]=centralOLocal(p)
  return y>=balconyY-.24&&y<=oStreet[1]+.18&&(
    y<=balconyY+.22&&inside(x,z,.1)||
    s>=-1.42&&s<=run+1.15&&Math.abs(d)<=half+.04&&h>=-.23&&h<=topY+.18)
}
export function centralOTerrainCut(x?:number,z?:number,size=0){
  // Cut only the open stair well between its granite shoulders, not the
  // nearby track, boarding edge or the covered lower flight. This is
  // intentionally independent of the later shared balcony footprint.
  const a=upperFoot-.14,b=run+1.19
  if(x!==undefined&&z!==undefined&&(x>oStreet[0]+2||x+size< -328.33||z> -49.9||z+size< -53.1))return ''
  const x0=oFoot[0],z0=oFoot[2]
  return `{vec2 cO=worldPos.xz-vec2(${x0},${z0});float o=dot(cO,vec2(${tx},${tz}));float w=dot(cO,vec2(${-tz},${tx}));if(o>${a}&&o<${b}&&abs(w)<${half})discard;}`
}
export function centralOSeaCut(){
  const rects=rooms.map(([a,b,c,d])=>`(vSurface.x >= ${a.toFixed(6)} && vSurface.x <= ${b.toFixed(6)}
    && vSurface.z >= ${c.toFixed(6)} && vSurface.z <= ${d.toFixed(6)})`).join(' || ')
  return `{vec2 p=vSurface.xz-vec2(${oFoot[0].toFixed(6)},${oFoot[2].toFixed(6)});
    float s=dot(p,vec2(${tx.toFixed(7)},${tz.toFixed(7)})),d=dot(p,vec2(${(-tz).toFixed(7)},${tx.toFixed(7)}));
    if((s >= -1.42 && s <= ${run.toFixed(7)} && abs(d) <= ${half}) || ${rects})discard;
  }`
}
export function centralOStreetHole(x:number,z:number,y:number){
  const [s,,d]=centralOLocal([x,y,z])
  return Math.abs(y-oStreet[1])<.9&&s>upperFoot-.20&&s<run-.06&&Math.abs(d)<half+.15
}
export function createCentralTramIslandAccess(openSokos=false,openWest=false){
  const group=new Group(),g=new Batch(centralOWorld),t=new Batch(p=>p)
  group.name='Rautatientori · real O tram-island stairs and shared west balcony'
  const granite=0x9a7466,shadow=0x73584e,nose=0x524c46,bronze=0x706041,stone=0xb3a99d,light=0xffefcf
  const tiles=balconyTiles(),signs=concourseSigns(t,'Rautatientori','Järnvägstorget')
  const shop=arcadeWindow(),polished=typeof document==='undefined'?undefined:terrazzo().stone
  const side=new Batch(centralOWorld,polished),panels=new Batch(p=>p,polished)
  const redStone=(batch:Batch,a:Point,b:Point,h:number)=>{
    const n=Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[2]-b[2])/.92))
    const m=Math.max(1,Math.round(h/.64))
    const pt=(i:number,j:number):Point=>[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n+h*j/m,a[2]+(b[2]-a[2])*i/n]
    const du=(b[2]-a[2])*.004/n,dv=(a[0]-b[0])*.004/n
    const back=([x,y,z]:Point):Point=>[x+du,y,z+dv]
    batch.quad(back(a),back(b),back(pt(n,m)),back(pt(0,m)),0x55403a)
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const glow=(x:number)=>.86+.25*Math.sin((a[0]+x)*1.78)**2
      const base=.62+.52*j/m,l=glow(i),r=glow(i+1)
      batch.quad(pt(i,j),pt(i+.991,j),pt(i+.991,j+.988),pt(i,j+.988),0xc69882,
        [base*l,base*r,(base+.19)*r,(base+.19)*l],.63,.43)
    }
  }
  const slab=(a:number,b:number,y:number,color=granite)=>
    g.quad([a,y,-half],[b,y,-half],[b,y,half],[a,y,half],color)
  slab(-1.39,.009,0,stone)
  slab(lowerHead-.009,upperFoot+.008,landingY)
  g.box(run+.61,topY-.10,0,1.22,.094,2*half,stone)
  const flight=(a:number,b:number,u:number,v:number)=>{
    const count=Math.ceil((v-u)/.173),step=(b-a)/count,dh=(v-u)/count
    for(let i=0;i<count;i++){
      const s=a+i*step,end=s+step,h=u+(i+1)*dh
      for(const [a,b,l,r] of [[-half,-.8,.56,.87],[-.8,.8,.91,1.05],[.8,half,.9,.57]])
        side.quad([s,h,a],[end,h,a],[end,h,b],[s,h,b],0xd4c3b4,[l,l*.72,r*.74,r],.23,.57)
      slab(s,s+.027,h+.0007,nose)
      side.quad([s,h-dh,half],[s,h-dh,-half],[s,h,-half],[s,h,half],0xc09f8b,[.43,.51,.84,.91],1.61,.14)
      g.quad([s-.003,h-.018,-half],[s-.003,h-.018,half],[s-.003,h,half],[s-.003,h,-half],0x524840)
    }
  }
  flight(0,lowerHead,0,landingY)
  flight(upperFoot,run,landingY,topY)
  // Open air over the upper flight. Coping is flat to the street, as in
  // the real tram-stop photo. Only the stair interior and two narrow
  // parapets take platform space.
  const n=Math.ceil((run-upperFoot)/.66)
  for(const d of [-half,half])for(let i=0;i<n;i++){
    const a=upperFoot+(run-upperFoot)*i/n,b=upperFoot+(run-upperFoot)*(i+1)/n
    const u=landingY+(topY-landingY)*i/n,v=landingY+(topY-landingY)*(i+1)/n
    const crown=topY+.79,dir=Math.sign(d)
    side.quad([a,u-.19,d],[b,v-.19,d],[b,crown-.07,d],[a,crown-.07,d],0xbaa99a,[.55,.59,1.15,1.08],.46,1.6)
    for(let h=crown-.59;h>v;h-=.54)
      g.box((a+b)*.5,h,d-dir*.004,b-a,.009,.009,0x765d51)
    g.quad([a,u-.19,d+dir*.14],[b,v-.19,d+dir*.14],[b,crown-.07,d+dir*.14],[a,crown-.07,d+dir*.14],
      shadow,[.63,.67,.95,.94])
    g.box((a+b)/2,crown-.08,d+dir*.065,b-a,.08,.19,bronze)
    if(i%2===0)g.box(a+.06,crown,d+dir*.065,.054,.21,.054,bronze)
    g.box((a+b)/2,crown+.21,d+dir*.065,b-a,.074,.098,bronze)
    if(i===n-1){
      g.box(b-.031,crown,d+dir*.065,.062,.21,.062,bronze)
      g.box(b,topY-.08,d+dir*.07,.075,.79,.142,granite)
      g.box(b+.025,topY-.04,d+dir*.07,.061,.2,.148,shadow)
      g.box(b-.015,topY+.98,d,.034,.07,.17,0x777a76)
    }
    g.box(a,u,d-dir*.003,.012,crown-u-.08,.009,shadow)
    const inset=d-dir*.075
    g.quad([a,u+1.02,inset],[b,v+1.02,inset],[b,v+1.074,inset],[a,u+1.074,inset],0xa7a59f,[.43,.45,1.42,1.38])
    g.quad([a,u+1.074,inset],[b,v+1.074,inset],[b,v+1.074,d-dir*.032],[a,u+1.074,d-dir*.032],0xdcdad4)
    if(i%2===0)g.box(a+.06,u+1.014,d-dir*.039,.043,.045,.089,0x42474a)
  }
  g.box(upperFoot-.07,landingY+2.55,0,.14,topY-landingY-1.82,half*2+.28,granite)
  g.box(upperFoot-.07,topY+.73,0,.18,.06,half*2+.28,bronze)
  g.box(upperFoot-.07,topY+1,0,.098,.074,half*2+.28,bronze)
  const [x,,z]=centralOWorld([upperFoot+.013,0,0])
  signs.face([x,z],[-tx,-tz],balconyY+landingY+2.59,2.18,.32,{letter:'O',fascia:true})
  for(const [a,b,u,v] of [[-.28,lowerHead,0,landingY],[lowerHead,upperFoot,landingY,landingY]]){
    for(const d of [-half,half]){
      const [l,r,y,h]=d<0?[a,b,u,v]:[b,a,v,u]
      redStone(side,[l,y-.19,d],[r,h-.19,d],2.81)
      const inset=d-Math.sign(d)*.075
      g.quad([a,u+1.02,inset],[b,v+1.02,inset],[b,v+1.074,inset],[a,u+1.074,inset],0xbebdbc,[.46,.46,1.27,1.24])
      g.quad([a,u+1.074,inset],[b,v+1.074,inset],[b,v+1.074,d],[a,u+1.074,d],0xc5c5c2)
      for(let i=0;i<4;i++)g.box(a+(b-a)*i/4,u+(v-u)*i/4+1.01,d-Math.sign(d)*.043,.038,.045,.095,0x343032)
    }
    g.quad([a,u+2.61,-half],[b,v+2.61,-half],[b,v+2.61,half],[a,u+2.61,half],0x706961)
    for(let d=-1.12;d<1.12;d+=.11)
      g.quad([a,u+2.603,d],[b,v+2.603,d],[b,v+2.603,d+.075],[a,u+2.603,d+.075],0x978e81,[.81,.73,.96,1.03])
    for(const d of [-.7,.7])
      g.quad([a,u+2.59,d],[b,v+2.59,d],[b,v+2.59,d+.09],[a,u+2.59,d+.09],light)
  }
  const plan=openWest?hall:walkway
  const floorAt=(x:number,z:number)=>openWest&&hallEdgeOpen(x,z)||plan.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d)
  const xs=[...new Set(plan.flatMap(r=>[r[0],r[1]]))].sort((a,b)=>a-b)
  const zs=[...new Set(plan.flatMap(r=>[r[2],r[3]]))].sort((a,b)=>a-b)
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<zs.length-1;j++){
    const a=xs[i],b=xs[i+1],c=zs[j],d=zs[j+1],x=(a+b)/2,z=(c+d)/2
    if(!plan.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d))continue
    const roof=balconyY+2.74
    tiles.floor.quad([a,balconyY,c],[b,balconyY,c],[b,balconyY,d],[a,balconyY,d],0xe4e1df)
    const low=!openWest||hallHasLowCeiling(x,z)
    if(low)t.quad([a,roof,c],[b,roof,c],[b,roof,d],[a,roof,d],0x6a6561)
    const panel=(l:number,m:number,n:number,o:number)=>{
      if(m===-60.16&&o===m&&Math.abs(n-l)>.5)return shop.wall([n,balconyY,o],[l,balconyY,m],2.74,t)
      if(l===-336.28&&l===n&&z>-56.33)return brushedPanel(t,[l,balconyY,m],[n,balconyY,o],2.74)
      t.quad([l,balconyY-.08,m],[n,balconyY-.08,o],[n,balconyY+.21,o],[l,balconyY+.21,m],shadow)
      redStone(panels,[n,balconyY+.21,o],[l,balconyY+.21,m],2.30)
      t.quad([l,balconyY+2.51,m],[n,balconyY+2.51,o],[n,balconyY+2.74,o],[l,balconyY+2.74,m],0xc3b7a4)
    }
    if(!floorAt(a-.01,z)&&!(openSokos&&a===-336.28&&z>=-60.16&&z<=-56.33))panel(a,c,a,d)
    if(!floorAt(b+.01,z)&&!(b===-332.92&&z>-52.38&&z<-50.09)&&!(b===-313.35&&z>-50.91&&z<-48.79))
      panel(b,d,b,c)
    if(!floorAt(x,c-.01)&&!(c===-73.12&&x>=-317.14&&x<=-314.11))panel(b,c,a,c)
    if(!floorAt(x,d+.01))panel(a,d,b,d)
    if(z>-60.16&&z<-56.33&&x<-317.14){
      for(let u=a;u<b-.04;u+=.122)t.box(u,roof-.054,z,.072,.054,d-c,0xb6b1a6)
      const rows=Math.ceil((b-a)/2.12)
      for(let i=0;i<rows;i++){
        const mid=a+(b-a)*(i+.5)/rows
        t.box(mid,roof-.092,z,.41,.039,(d-c)*.87,0x464344)
        for(const x of [mid-.09,mid+.09])t.box(x,roof-.105,z,.081,.017,(d-c)*.82,0xfffcf4)
      }
      continue
    }
    if(!low)continue
    const nx=Math.ceil((b-a)/1.66),nz=Math.ceil((d-c)/1.66),w=(b-a)/nx,len=(d-c)/nz
    for(let k=0;k<nx;k++)for(let j=0;j<nz;j++){
      const u=a+w*k,v=c+len*j
      if(w>.45)t.box(u+.06,roof-.09,v+len/2,.12,.09,len,0xcac1b2)
      if(len>.45)t.box(u+w/2,roof-.09,v+.06,w,.09,.12,0xcac1b2)
      if(w>.5&&len>.5)t.box(u+w/2,roof-.073,v+.22,w-.27,.07,.14,light)
    }
  }

  // At the lower corridor the archived photo shows bronze-framed three
  // glazed leaves. Model a visibly open middle passage and two closed
  // side leaves, not a transfer plane that lets one cross the glazing.
  const leafZ=-53.086,leafX=-334.85
  t.box(leafX,balconyY+2.38,leafZ,2.86,.34,.15,bronze)
  signs.face([leafX,leafZ-.079],[0,1],balconyY+2.4,2.6,.295,['O','Kaivokatu','Brunnsgatan','↑'])
  signs.hanging([-334.85,-55.65],[0,-1],balconyY,2.39,'platform',['O','Kaivokatu','Brunnsgatan','↑'],2.74)
  signs.hanging([-321.2,-58.24],[1,0],balconyY,2.96,'platform',['O','Kaivokatu','Brunnsgatan','↑'],2.74)
  if(openWest){
    signs.hanging([-317.74,-58.03],[1,0],balconyY,3.41,['A','Asema-aukio','Stationsplatsen','←'],
      openSokos?['E S','Sokos','Sokos','↑']:['O','Kaivokatu','Brunnsgatan','↑'],2.74)
    signs.hanging([-315.64,-61.04],[0,-1],balconyY,2.77,'lift',
      openSokos?['E S','Sokos','Sokos','→']:['O','Kaivokatu','Brunnsgatan','→'],2.74)
    signs.hanging([-315.48,-55.15],[0,1],balconyY,2.77,['B','Kaivopiha','Brunnsgården','↑'],
      ['A','Asema-aukio','Stationsplatsen','↑'],2.74)
  }
  const glazing=new Batch(p=>p)
  if(openWest)finishWestHall(t,glazing,tiles,2.74)
  for(const k of [-1,1]){
    const x=leafX+k*.642
    t.box(x,balconyY,leafZ,.078,2.39,.111,bronze)
    t.box(leafX+k*1.35,balconyY,leafZ,.074,2.38,.12,bronze)
    t.box(leafX+k*.99,balconyY,leafZ,.66,.15,.11,bronze)
    t.box(x+k*.113,balconyY+.81,leafZ,.031,.61,.18,0xa9a79c)
    for(const h of [.84,1.36])t.box(leafX+k*.986,balconyY+h,leafZ,.55,.033,.039,0xcfcecb)
    for(const h of [.28,2.31])t.box(leafX+k*.986,balconyY+h,leafZ,.62,.042,.08,0xa98d5d)
    glazing.quad([leafX+k*.689,balconyY+.153,leafZ],[leafX+k*1.309,balconyY+.153,leafZ],
      [leafX+k*1.309,balconyY+2.38,leafZ],[leafX+k*.689,balconyY+2.38,leafZ],0x8c9797)
  }
  const disposers=[g.finish(group),t.finish(group),tiles.finish(group),side.finish(group),panels.finish(group),shop.finish(group),()=>polished?.dispose(),glazing.finish(group,.35),signs.finish(group)]
  const probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      const p:Point=[x,from[1],z]
      if(!centralOContains(p))return
      // Preserve body-radius support on the two intentionally open joins.
      return probe.contact(from,x,z,(a,u,v)=>{
        const y=openWest?westHallSupport(a,u,v):undefined
        if(y!==undefined)return y
        if(openSokos&&u<=-336.28&&u>=-336.50&&v>=-60.16&&v<=-56.33&&Math.abs(a[1]-balconyY)<.18)
          return balconyY
        const [s,,d]=centralOLocal([u,a[1],v])
        return s>=run+1.2&&s<=run+1.43&&Math.abs(d)<=half&&Math.abs(a[1]-oStreet[1])<.17?
          oStreet[1]-.01:undefined
      })
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  return {group,contact,renderedFloor:probe.renderedFloor,
    dispose(){disposers.forEach(f=>f());group.removeFromParent();group.clear()}}
}
