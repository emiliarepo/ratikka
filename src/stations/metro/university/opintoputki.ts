import {paint as texture} from '../../parts/platforms/finishes.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {Group,Mesh} from 'three'
import {universityWaterSection} from './native-water.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {universityA} from './public-fit.js'

// OSM ways 18378126 and 323451511 place the centreline. The City report
// confirms that this public underpass joins the ticket hall from the
// south. Levels are a game fit, not published as built or code compliant.
export const opintoputkiPlan:readonly Point[]=[
  [97.960,5.315,-5.812],
  [96.425,3.19,-29.924],
  [92.332,.71,-112.474],
  [86.285,-.36,-138.016],
  universityA.lowerHall,
]
export const opintoputkiStreet={
  marker:'n189427137',cover:'221732178',ramp:'265517863',
  stair:'265517862',forecourt:'265517865',route:'18378126',southHall:'323451511',
  threshold:opintoputkiPlan[0],possiblePaving:[98.19,5.08,-2.21] as Point,
  reopened:'2025-01-31',
} as const
const widths=[
  [-1.37,2.57],[-1.44,2.67],[-3.48,2.91],[-2.19,2.24],[-1.81,1.81],
]
const points=opintoputkiPlan
const seg=points.slice(0,-1).map((a,i)=>{
  const b=points[i+1],x=b[0]-a[0],z=b[2]-a[2],len=Math.hypot(x,z)
  return {a,b,len,normal:[-z/len,x/len] as const}
})
const curveEnds=seg.reduce<number[]>((d,p)=>[...d,d.at(-1)!+p.len],[0])
const normal=(i:number)=>{
  const p=seg[Math.max(0,i-1)].normal,q=seg[Math.min(seg.length-1,i)].normal
  const v=[p[0]+q[0],p[1]+q[1]],d=v[0]*q[0]+v[1]*q[1]
  return [v[0]/d,v[1]/d] as const
}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const opintoputkiLength=curveEnds.at(-1)!
export function opintoputkiPoint(s:number,u=0,y=0):Point{
  const next=curveEnds.findIndex(p=>p>s),index=s<=0?0:next<0?seg.length-1:next-1
  const {a,b,len}=seg[index],t=(s-curveEnds[index])/len
  const grade=index===0?(s-.48)/(len-.48):t
  const l=normal(index),r=normal(index+1)
  return [mix(a[0]+l[0]*u,b[0]+r[0]*u,t),mix(a[1],b[1],Math.max(0,Math.min(1,grade)))+y,
    mix(a[2]+l[1]*u,b[2]+r[1]*u,t)]
}
function bounds(s:number){
  const i=curveEnds.findIndex(p=>p>s)
  if(i<1)return widths[i<0?widths.length-1:0]
  const j=i-1,t=(s-curveEnds[j])/seg[j].len
  return [mix(widths[j][0],widths[i][0],t),mix(widths[j][1],widths[i][1],t)]
}
const pavilionEnd=22.86
const yRoof=(s:number)=>s<24?3.16:s<116?4.48:3.67
function relief(s:number,t:number){
  const roof=Math.sin(t)
  return (.035*Math.sin(s*2.1+t*7)+.08*Math.sin(s*.45+t*4.1)+.021*Math.cos(s*5.3-t*16))*roof
}
function vertex(s:number,t:number,roof:boolean,point=opintoputkiPoint):Point{
  const [lo,hi]=bounds(s),w=mix(lo,hi,(1-Math.cos(t))/2)
  const h=roof?2.13+(yRoof(s)-2.13)*Math.sin(t)+relief(s,t):2.13
  return point(s,w,h)
}
const stone=0xdfdbd0,metal=0x42474a,plinth=0x77756d,white=0xfff5de
const shade=(s:number,t:number)=>{
  const nearest=Math.sin(s*.63+t*.69)**2
  return .54+.19*Math.sin(t)**2+.18*nearest+.066*Math.sin(s*2.51-t*4.6)
}

export const opintoputkiArchive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
const stock={id:'b832798',tile:'0_-1',faces:10,hash:'d5ec94f799d8ea07fec4244b00ccbadcea2aa0cf4554031f2e6f1aef0a470309'} as const
export const opintoputkiReplaces=stock.id
export async function verifyOpintoputkiPavilion(tile:Tile){
  if(tile.key!==stock.tile)return tile
  const source=tile.buildings.find(b=>b.id===stock.id)
  if(source?.tri.length!==stock.faces*9)throw Error('Unexpected Opintoputki entrance shell')
  const bytes=new Uint8Array(source.tri.buffer,source.tri.byteOffset,source.tri.byteLength)
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(digest!==stock.hash)throw Error('Opintoputki entrance shell revision changed')
  return tile
}
const first=seg[0],door=opintoputkiStreet.threshold
export const opintoputkiOutward=Math.atan2((first.a[0]-first.b[0])/first.len,(first.b[2]-first.a[2])/first.len)
export const opintoputkiDoorHalf=1.052
const xi=(first.b[0]-first.a[0])/first.len,zi=(first.b[2]-first.a[2])/first.len
const joinZ=-154.61,last=seg.at(-1)!
export const opintoputkiJoin=opintoputkiLength-(joinZ-last.b[2])*last.len/(last.a[2]-last.b[2])

// Cut the end across the real shared hall's world-z edge, not at a
// single perpendicular chainage. Those two edges meet at an angle; the
// old slope-line ending left a lateral gap at x≈85.42 even though the
// centreline happened to pass. A small raised joint lies inside the hall.
function dContactPoint(s:number,w=0,above=0):Point{
  if(s<opintoputkiJoin-.0004)return opintoputkiPoint(s,w,above)
  const z=opintoputkiPoint(opintoputkiJoin,w)[2]
  const gradient=opintoputkiPoint(opintoputkiJoin+.425,w)[2]-opintoputkiPoint(opintoputkiJoin-.425,w)[2]
  const end=opintoputkiJoin+(joinZ-.034-z)*.85/gradient
  return opintoputkiPoint(end,w,above===0?.0028:above)
}


export function opintoputkiWaterSections(){
  return [curveEnds[2],curveEnds[3]].flatMap((a,i)=>{
    const b=i===0?curveEnds[3]:opintoputkiJoin,[l,r]=bounds(a),[u,v]=bounds(b)
    const points=[dContactPoint(a,l),dContactPoint(b,u),dContactPoint(b,v),dContactPoint(a,r)]
    return universityWaterSection(points.map(([x,,z])=>[x,z]),points.map(p=>p[1]),points.map(p=>p[1]+2.13),true)
  })
}

export function opintoputkiLocal([x,,z]:Point){
  const u=x-door[0],v=z-door[2]
  return {s:u*xi+v*zi,w:u*(-zi)+v*xi}
}
export function opintoputkiContains([x,y,z]:Point){
  return seg.some(({a,b,len,normal},i)=>{
    const raw=((x-a[0])*(b[0]-a[0])+(z-a[2])*(b[2]-a[2]))/len
    if(raw< (i===0?-.83:-.2)||raw>len+.24)return false
    const t=raw/len,[l,r]=bounds(curveEnds[i]+raw)
    const d=(x-a[0])*normal[0]+(z-a[2])*normal[1]
    return d>l-.08&&d<r+.08&&Math.abs(y-mix(a[1],b[1],Math.max(0,Math.min(1,t))))<.27
  })
}
export function opintoputkiStreetSight(at:Point){
  const {s,w}=opintoputkiLocal(at)
  // Keep the same outdoor view until the rear windows are behind a
  // length of the low opaque tunnel. Leaving it inside the glazed ramp
  // makes Vuorikatu visibly vanish while the player can still see it.
  return s>-.9&&s<pavilionEnd+4.04&&w>-1.58&&w<2.82
}
export function opintoputkiTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x>101.55||x+size<94.40||z>-3.48||z+size<-29.34))return ''
  // The vertical strip is inside the curb and beneath the actual long
  // pavilion. Never touch the Vuorikatu roadway west or the campus east.
  return `{vec2 op=worldPos.xz-vec2(${door[0]},${door[2]});
    float os=dot(op,vec2(${xi},${zi})),ow=dot(op,vec2(${-zi},${xi}));
    float lo=mix(${widths[0][0]},${widths[1][0]},clamp(os/${first.len},0.,1.));
    float hi=mix(${widths[0][1]},${widths[1][1]},clamp(os/${first.len},0.,1.));
    if(os>-2.13&&os<.13&&abs(ow)<1.168&&worldPos.y<5.51)discard;
    if(os>.13&&os<23.47&&ow>lo+.037&&ow<hi-.025&&worldPos.y<8.02)discard;}`
}
export function opintoputkiHallAperture([x,z]:readonly [number,number]){
  // Intersection of surveyed centreline and A/F room's south-facing
  // outer edge. Only replace the new D throat, not the full room edge.
  return z>-154.69&&z<-154.42&&Math.abs(x-85.752)<1.70
}

export function createOpintoputki(quality:'high'|'light'){
  const group=new Group(),b=new Batch(p=>p),fine=quality==='high'
  group.name='Opintoputki · Yliopistonkatu D to the shared hall'
  const wire=concourseSigns(b,'Helsingin yliopisto','Helsingfors universitet')
  const map=typeof document==='undefined'?undefined:texture(512,512,c=>{
    c.fillStyle='#ded9d1';c.fillRect(0,0,512,512)
    for(let i=0;i<3500;i++){
      const d=(i*17%61)*.05
      c.fillStyle=i%2?'#76655822':'#fffed844'
      c.fillRect(i*67.453%512,i*i*9.39%512,d,d)
    }
    c.strokeStyle='#fffef693';c.shadowColor='#fffef6';c.shadowBlur=13;c.lineWidth=3.4
    for(let i=-1;i<=8;i++)for(let j=-1;j<=6;j++){
      const x=i*64,y=(j+i%2*.5)*512/6
      c.beginPath()
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3
        c.lineTo(x+Math.cos(a)*42.66,y+Math.sin(a)*49.26)
      }
      c.closePath();c.stroke()
    }
  })
  const reflected=new Batch(p=>p,map,undefined,([x,y,z])=>[(z+.19*Math.sin(x*3+y*2)+.32*Math.sin(z*1.1+x))/4.92,
    (x+y*.8+Math.sin(y+x*.85+z)*.21)/4.2])
  const cuts=[...curveEnds.slice(0,-1),.48,pavilionEnd,24,103,116,opintoputkiJoin].sort((a,b)=>a-b)
  for(let k=1;k<cuts.length;k++){
    const lo=cuts[k-1],hi=cuts[k],n=Math.ceil((hi-lo)/(fine?.59:.91))
    for(let i=0;i<n;i++){
      const a=mix(lo,hi,i/n),t=mix(lo,hi,(i+1)/n)
      const [l,r]=bounds(a),[u,v]=bounds(t),p=dContactPoint
      const pool=(s:number)=>s<pavilionEnd?.22+.29*Math.exp(-s*.12):.48+1.12*Math.cos((s-28)*Math.PI/5.65)**4
      const strips=fine?6:4
      for(let j=0;j<strips;j++){
        const f=j/strips,g=(j+1)/strips
        const glow=(s:number,f:number)=>.27+pool(s)*Math.sin(f*Math.PI)**1.4
        b.quad(p(a,mix(l,r,f)),p(t,mix(u,v,f)),p(t,mix(u,v,g)),p(a,mix(l,r,g)),0xa59f99,
          [glow(a,f),glow(t,f),glow(t,g),glow(a,g)])
      }
      if(a<pavilionEnd)continue
      for(const [d,e] of [[l,u],[r,v]]){
        b.quad(p(a,d),p(t,e),p(t,e,.103),p(a,d,.103),plinth)
        const wall=a>=74&&a<121&&d<0?reflected:b
        wall.quad(p(a,d,.103),p(t,e,.103),p(t,e,2.13),p(a,d,2.13),wall===b?stone:0xffffff,
          [shade(a,.34)*.92,shade(t,.34)*.92,shade(t,.68),shade(a,.68)])
        b.quad(p(a,d-sign(d)*.071,.89),p(t,e-sign(e)*.071,.89),
          p(t,e-sign(e)*.071,.946),p(a,d-sign(d)*.071,.946),metal,[.42,.43,2.4,2.6])
      }
      const bands=fine?22:12
      for(let j=0;j<bands;j++){
        const c=j*Math.PI/bands,h=(j+1)*Math.PI/bands
        const roof=a>=74&&a<121?reflected:b
        roof.quad(vertex(a,c,true,p),vertex(t,c,true,p),vertex(t,h,true,p),vertex(a,h,true,p),
          roof===b?stone:0xffffff,[shade(a,c),shade(t,c),shade(t,h),shade(a,h)])
        if(t===opintoputkiJoin){
          const l=vertex(t,c,true,p),r=vertex(t,h,true,p)
          b.quad(l,r,[r[0],3.15,r[2]],[l[0],3.15,l[2]],stone)
        }
      }
      if(a>=24){
        const g=(s:number,o:number,y:number)=>p(s,o,y)
        b.quad(g(a,-.122,3.01),g(t,-.122,3.01),g(t,.122,3.01),g(a,.122,3.01),metal)
        for(const w of [-.122,.122])b.quad(g(a,w,3.01),g(t,w,3.01),g(t,w,3.21),g(a,w,3.21),metal)
      }
    }
  }
  for(const s of [101.4,105.2,109]){
    const [x,y,z]=opintoputkiPoint(s,-1.47)
    for(let i=0,n=fine?22:12;i<n;i++){
      const a=i*Math.PI*2/n,t=(i+1)*Math.PI*2/n
      const v=(j:number,h:number):Point=>[x+.41*Math.cos(j),y+h,z+.41*Math.sin(j)]
      const light=(j:number)=>.71+.56*Math.cos(j-.28)
      b.quad(v(a,0),v(t,0),v(t,3.08),v(a,3.08),stone,[light(a),light(t),light(t),light(a)])
    }
  }
  for(const [a,t] of [[99,curveEnds[2]],[curveEnds[2],111]]){
    const p=(s:number,w:number,h=3.07)=>opintoputkiPoint(s,w,h)
    b.quad(p(a,-2.14),p(t,-2.14),p(t,-.85),p(a,-.85),0xbab5b0)
    for(const w of [-2.14,-.85])b.quad(p(a,w),p(t,w),p(t,w,3.54),p(a,w,3.54),stone)
    b.quad(p(a,-2.14,3.54),p(t,-2.14,3.54),p(t,-.85,3.54),p(a,-.85,3.54),stone)
  }
  for(const s of [99,111]){
    const p=(w:number,h:number)=>opintoputkiPoint(s,w,h)
    b.quad(p(-2.14,3.07),p(-.85,3.07),p(-.85,3.54),p(-2.14,3.54),stone)
  }
  for(let s=28;s<opintoputkiJoin-1;s+=5.65){
    const led=(u:number,d:number)=>opintoputkiPoint(s+u,d,2.986)
    b.quad(led(-.69,-.07),led(.69,-.07),led(.69,.07),led(-.69,.07),white,[1.21,1.38,1.38,1.21])
    const [a,b0,c]=opintoputkiPoint(s+.28,0,3.21)
    b.box(a,b0,c,.028,yRoof(s)-3.05,.028,metal)
  }
  for(let s=74;s<121;s+=3.8){
    const [x,y,z]=opintoputkiPoint(s,0,3.2)
    b.box(x,y,z,.16,.18,.23,metal)
    b.box(x+.024,y+.16,z,.115,.07,.155,white)
    b.box(x+.018,y+.127,z,.035,yRoof(s)-3.27,.038,metal)
    if(s>99&&s<111){
      const cross=(u:number,w:number,h:number)=>opintoputkiPoint(s+u,w,h)
      b.quad(cross(-.035,-1.49,3.61),cross(.035,-1.49,3.61),cross(.035,1.55,3.61),cross(-.035,1.55,3.61),metal)
      for(const w of [-1.47,1.52]){
        const [u,h,v]=opintoputkiPoint(s,w,3.06)
        b.box(u,h,v,.041,1.39,.041,metal)
      }
    }
  }
  for(const s of [38,83,123]){
    // The passage is not even about its line, so the sign goes to the middle of its vault.
    const [lo,hi]=bounds(s),middle=(lo+hi)/2
    const [x,y,z]=opintoputkiPoint(s,middle)
    const [u,,v]=opintoputkiPoint(s+1,middle),half=2.46*.36
    // Its rods end in the curve of the vault, lower than the crown.
    const t=Math.acos(2*half/(hi-lo)),top=[t,Math.PI-t].map(t=>vertex(s,t,true)[1]-y+.02) as [number,number]
    wire.hanging([x,z],[u-x,v-z],y,2.46,'platform',['D','Yliopistonkatu','Universitetsgatan','↑'],top)
  }
  const end=opintoputkiJoin-.3,[x,y,z]=opintoputkiPoint(end)
  wire.hanging([x,z],[-.032,-.999],y,2.53,'platform',['D','Yliopistonkatu','Universitetsgatan','↑'],3.52)
  wire.face([door[0]+.018,door[2]+.16],[xi,zi],nearDeck+2.61,2.39,.403,{letter:'D',fascia:true})
  const entrance=createExterior(group,b,fine)
  const adMap=typeof document==='undefined'?undefined:texture(384,720,c=>{
    const dusk=c.createLinearGradient(0,0,0,720)
    dusk.addColorStop(0,'#463964');dusk.addColorStop(.55,'#ee987d');dusk.addColorStop(1,'#fecf8b')
    c.fillStyle=dusk;c.fillRect(0,0,384,720)
    c.fillStyle='#ffedcd';c.beginPath();c.arc(198,397,101,0,Math.PI*2);c.fill()
    c.font='600 64px Manrope';c.textAlign='center';c.fillText('Helsinki',192,140)
    c.font='italic 31px Manrope';c.fillText('Helsingfors',192,190)
    for(let i=0;i<3;i++){
      c.fillStyle=['#a34154','#622749','#251c39'][i]
      for(let x=0;x<384;x+=14)c.fillRect(x,411+61*i+Math.sin(7*i+.024*x)*23+33*Math.cos(x),15,360)
    }
  })
  const displays=new Batch(p=>p,adMap)
  for(const [s,k] of [[70,1],[128,-1]]){
    const edge=(u:number,h:number,d:number)=>opintoputkiPoint(s+u,bounds(s+u)[k===1?1:0]-k*d,h)
    const panel=(m:Batch,w:number,y:number,d:number,c:number)=>m.quad(edge(w*k,1.94-y,d),edge(-w*k,1.94-y,d),edge(-w*k,1.94+y,d),edge(w*k,1.94+y,d),c)
    panel(b,.545,.938,.083,0x1d1b19)
    panel(displays,.496,.898,.09,0xffffff)
  }
  const solid=b.finish(group),arches=reflected.finish(group),boards=displays.finish(group)
  let mesh:ReturnType<typeof eastMeshProbe>|undefined,signage=()=>{}
  return {group,get mesh(){return mesh??=eastMeshProbe(group)},addSigns:()=>{signage=wire.finish(group)},
    dispose:()=>{solid();arches();boards();adMap?.dispose();map?.dispose();entrance();signage()}}
}
const sign=Math.sign

const arch=0xbeb8a6,blue=0x313b3e,rail=0x555c5c,pave=0xb9b4a8,concrete=0x8c8781
const nearDeck=door[1]
const fix=(s:number,w:number,y:number):Point=>{
  const p=opintoputkiPoint(s,w)
  return [p[0],y,p[2]]
}
// Outside the sliding door: four mapped shallow treads from the front,
// and the separate east approach rising toward the university plaza.
// These fitted grades meet the exact archived pavement, not a survey.
export const opintoputkiStairToe=opintoputkiStreet.possiblePaving
export const opintoputkiRamp:readonly Point[]=[
  [106.109,5.795,-5.427],[102.867,5.735,-5.262],
  [101.446,5.609,-5.197],[99.753,5.442,-5.109],[98.015,5.315,-5.021],
]
export const opintoputkiStair=[
  {s:-2.195,y:5.103},{s:-1.958,y:5.156},{s:-1.721,y:5.209},
  {s:-1.484,y:5.262},{s:-1.247,y:nearDeck},
] as const
export function opintoputkiExteriorArea([x,y,z]:Point){
  const {s,w}=opintoputkiLocal([x,y,z])
  return y>4.85&&y<6.08&&(
    s>=-2.43&&s<.07&&Math.abs(w)<1.27||
    x>=97.73&&x<106.19&&Math.abs(z-(-5.021-(x-98.015)*.0502))<.65)
}
const opWalk=(s:number)=>opintoputkiPoint(s)
export const opintoputkiWalk=[
  opintoputkiStairToe,door,opWalk(4.45),opWalk(14),opWalk(22.42),opWalk(23.7),
  opWalk(49.4),opWalk(78.5),opWalk(104.6),opWalk(106.8),opWalk(curveEnds[2]),
  opWalk(129),opWalk(curveEnds[3]),opWalk(141.6),universityA.lowerHall,
] satisfies Point[]
function createExterior(group:Group,g:Batch,fine:boolean){
  const glazing=new Batch(p=>p)
  const roofBase=(s:number)=>8.42+Math.min(s,pavilionEnd)*.039
  const roof=(s:number,d:number)=>roofBase(s)-d*.122
  const foot=(s:number)=>opintoputkiPoint(s)[1]
  const k=bounds(0),edge=(s:number)=>3.473-s*.0266
  const tile=(s:number,t:number,a:number,b:number,y:number,v=y)=>g.quad(fix(s,a,y),fix(t,a,v),fix(t,b,v),fix(s,b,y),pave)
  for(let i=0;i<opintoputkiStair.length;i++){
    const {s,y}=opintoputkiStair[i],t=opintoputkiStair[i+1]?.s??.035,prev=opintoputkiStair[i-1]?.y
    tile(s,t,-1.178,1.18,y)
    if(prev!==undefined)
      g.quad(fix(s,-1.178,prev),fix(s,1.18,prev),fix(s,1.18,y),fix(s,-1.178,y),concrete)
    if(i>0)g.quad(fix(s+.023,-1.176,y+.001),fix(s+.077,-1.176,y+.001),
      fix(s+.077,1.175,y+.001),fix(s+.023,1.175,y+.001),0x5f605b)
  }
  for(const w of [-1.184,1.184]){
    const openRamp=w>0,end=openRamp?-1.41:-.012
    g.quad(fix(-2.19,w,5.037),fix(end,w,5.109),fix(end,w,openRamp?5.26:5.46),fix(-2.19,w,5.144),concrete)
    g.quad(fix(-2.13,w,5.82),fix(end,w,openRamp?5.955:6.12),fix(end,w,openRamp?5.997:6.162),fix(-2.13,w,5.862),rail)
    for(const s of openRamp?[-1.95]:[-1.95,-.79]){
      const v=fix(s,w,5.14)
      g.box(v[0],v[1],v[2],.034,.73,.034,rail)
    }
  }
  for(let i=1;i<opintoputkiRamp.length;i++){
    const [a,y,b]=opintoputkiRamp[i-1],[c,v,d]=opintoputkiRamp[i]
    const q=(x:number,y:number,z:number,side:number):Point=>[x,y,z+side*.624]
    g.quad(q(a,y,b,-1),q(c,v,d,-1),q(c,v,d,1),q(a,y,b,1),pave)
    if(i<4)g.quad(q(a,y+.065,b,-1),q(c,v+.065,d,-1),q(c,v,d,-1),q(a,y,b,-1),concrete)
  }
  // The as-built descending west glaze and solid Porthania return; flat
  // south threshold, transverse steel lights and no bogus exterior lift.
  const n=fine?21:14
  for(let i=0;i<n;i++){
    const s=i*pavilionEnd/n,t=(i+1)*pavilionEnd/n
    const [l,r]=bounds(s),[u,v]=bounds(t)
    const sill=(g:number)=>5.42+.101*g
    const panel=(x:number,d:number,h:number)=>fix(x,d,h)
    g.quad(panel(s,l,sill(s)),panel(t,u,sill(t)),panel(t,u,foot(t)-.09),panel(s,l,foot(s)-.09),arch,[.96,1.01,.74,.79])
    g.quad(panel(s,r,foot(s)-.08),panel(t,v,foot(t)-.08),panel(t,v,roof(t,v)),panel(s,r,roof(s,r)),arch,[.64,.62,.93,.97])
    const trim=i<n/4?6.92:7.46
    const cap=(a:number,w:number,y:number)=>panel(a,w-.018,y)
    g.quad(cap(s,r,trim),cap(t,v,trim),cap(t,v,roof(t,v)),cap(s,r,roof(s,r)),0x99938c,[.93,.89,.53,.58])
    g.quad(cap(s,r-.004,trim),cap(t,v-.004,trim),cap(t,v-.004,trim+.041),cap(s,r-.004,trim+.041),rail)
    g.quad(cap(s,r-.004,trim),cap(s+.014,r-.004,trim),cap(s+.014,r-.004,roof(s,r)),cap(s,r-.004,roof(s,r)),0x6a6561)
    g.quad(panel(s,l-.11,roof(s,l-.11)),panel(t,u-.11,roof(t,u-.11)),panel(t,edge(t),roof(t,edge(t))),panel(s,edge(s),roof(s,edge(s))),0x5c5956,[.44,.44,.73,.73])
    if(fine)for(let j=0;j<9;j++){
      const a=s+j*(t-s)/9,h=(x:number,w:number)=>panel(x,w,roof(x,w)-.012)
      g.quad(h(a,l),h(a+.017,l),h(a+.017,r),h(a,r),0x383738)
    }
    g.quad(panel(s,l-.11,roof(s,l-.11)),panel(t,u-.11,roof(t,u-.11)),panel(t,u-.11,roof(t,u-.11)+.125),panel(s,l-.11,roof(s,l-.11)+.125),blue)
    glazing.quad(panel(s,l+.032,sill(s)+.012),panel(t,u+.032,sill(t)+.012),panel(t,u+.032,roof(t,u)-.047),panel(s,l+.032,roof(s,l)-.047),0x91a6a6)
    const post=(x:number,d:number,y:number)=>panel(x,l+d,y)
    for(const d of [0,.072]){
      g.quad(post(s,d,sill(s)),post(s+.072,d,sill(s)),post(s+.072,d,roof(s,l)),post(s,d,roof(s,l)),blue)
      g.quad(post(s+d,0,sill(s)),post(s+d,.072,sill(s)),post(s+d,.072,roof(s,l)),post(s+d,0,roof(s,l)),rail)
    }
    for(const [a,b,h,k] of [[l+.061,u+.061,sill(s),sill(t)],[l+.092,u+.092,foot(s)+.915,foot(t)+.915]]){
      g.quad(panel(s,a,h),panel(t,b,k),panel(t,b,k+.046),panel(s,a,h+.046),blue,[.54,.57,1.28,1.38])
      g.quad(panel(s,a,h+.046),panel(t,b,k+.046),panel(t,b-.042,k+.046),panel(s,a-.042,h+.046),rail)
    }
    if(i%2===1){
      const a=s+.18,b=a+.056,h=roof(a,r)-.088,m=l+.12,w=r-.06
      g.quad(panel(a,m,h),panel(b,m,h),panel(b,w,h),panel(a,w,h),white,[1.4,1.4,1.4,1.4])
      for(const x of [a,b])g.quad(panel(x,m,h),panel(x,w,h),panel(x,w,h+.042),panel(x,m,h+.042),white)
      g.quad(panel(a,l+.074,h),panel(a,m,h),panel(a,m,h+.046),panel(a,l+.074,h+.046),rail)
    }
  }
  const h=nearDeck+2.54
  for(const [a,b] of [[k[0],-opintoputkiDoorHalf],[opintoputkiDoorHalf,1.371]]){
    glazing.quad(fix(0,a,nearDeck+.116),fix(0,b,nearDeck+.116),fix(0,b,h),fix(0,a,h),0xa0b3b8)
    for(const d of [a,b])g.quad(fix(0,d-.021,nearDeck),fix(0,d+.021,nearDeck),
      fix(0,d+.021,h),fix(0,d-.021,h),blue)
  }
  g.quad(fix(0,k[0],h),fix(0,1.37,h),fix(0,1.37,roof(0,1.37)),fix(0,k[0],roof(0,k[0])),blue)
  // The current short side is asymmetric: the doorway is left/west of
  // the wider grey panel visible outside, not centred in the whole shed.
  const large=edge(0)
  for(let i=0;i<6;i++){
    const a=mix(1.371,large,i/6),b=mix(1.371,large,(i+1)/6)
    for(let j=0;j<5;j++){
      const low=(d:number)=>mix(nearDeck,roof(0,d),j/5)
      const high=(d:number)=>mix(nearDeck,roof(0,d),(j+1)/5)
      g.quad(fix(0,a+.004,low(a)+.007),fix(0,b-.004,low(b)+.007),
        fix(0,b-.004,high(b)-.006),fix(0,a+.004,high(a)-.006),j%2?0x807b76:0x898581)
    }
  }
  g.quad(fix(0,large,nearDeck-.03),fix(1.2,edge(1.2),nearDeck+.14),
    fix(1.2,edge(1.2),roof(1.2,edge(1.2))),fix(0,large,roof(0,large)),0x777672)
  const [l,r]=bounds(pavilionEnd),rearY=foot(pavilionEnd)
  g.quad(fix(pavilionEnd,l,rearY+2.89),fix(pavilionEnd,r,rearY+2.89),
    fix(pavilionEnd,r,7.63),fix(pavilionEnd,l,7.63),arch)
  glazing.quad(fix(pavilionEnd,l,7.63),fix(pavilionEnd,r,7.63),
    fix(pavilionEnd,r,roof(pavilionEnd,r)),fix(pavilionEnd,l,roof(pavilionEnd,l)),0x91aab1)
  const release=glazing.finish(group),glass=group.children.at(-1)
  // Their plan-facing model is not an invisible gameplay bypass. Side
  // glass retains body collision; the central sliding aperture is clear.
  if(glass instanceof Mesh){glass.material.transparent=true;glass.material.opacity=.175;glass.material.depthWrite=false;glass.castShadow=false}
  return release
}
