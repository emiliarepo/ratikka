import type {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {fitText,signSymbol} from '../../parts/platforms/wayfinding.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {passage,passageCarry,passageEscalators,passageFloor,type Plan} from '../../parts/access/passage.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {eastLevel as E,narinkkaWorld} from './east-fit.js'
import {busBank,busLights,kamppiHallY,kamppiLocal,kamppiWorld,westU,westV} from './west-fit.js'
import {busGate,terminalSigns} from './terminal.js'
import {hallMaterials,shopWindows} from './materials.js'

const {left,head,toe,right,near,far}=busBank
const top=kamppiHallY(head,near),height=3.77
const carS=-32.07,carD=7.21,depth=1.13
const steel=0x9b9d9b,white=0xf5f2e7,tile=0xbcb4a2,black=0x272934,glass=0x57616a
const inWest=(v:number)=>kamppiLocal(narinkkaWorld([-96.54,E,v]))
const [end,,north]=inWest(37.19),[outer,,south]=inWest(44.24)
const axis=(s:number,d:number):Plan=>{
  const [x,,z]=kamppiWorld([s,0,d])
  return [x,z]
}
const edge=(s:number)=>[axis(s,far),axis(s,near)] as const
const flight=passage(edge(head),edge(toe),top,E,{lanes:[1,-1,0],skirt:'glass'})
const faces=[-1,1] as const

export function busHall(group:Group,quality:'light'|'high'){
  const art=new Batch(kamppiWorld),windows=new Batch(kamppiWorld),detail=new Batch(p=>p)
  const textures=hallMaterials(kamppiWorld,'bus')
  const stairs=passageFinish(detail,{stone:tile,ceiling:white,walls:0x626671,way:0x494065},height)
  stairs.finish(flight)
  const motion=passageEscalators(group,[flight],quality)
  const car=orientedLift({cx:0,cz:0,width:1,door:.64,depth,levels:[top,E],upperSide:-1,travel:6,
    cab:'Hissi / Hiss',name:'Kamppi · 1 ↔ E',glazed:true,
    destinations:['1 · Runeberginkatu / Runebergsgatan','E · Lähiliikenne / Närtrafik']},axis(carS,carD),[-westV,westU])
  group.add(car.group)
  const room=(a:number,b:number,l:number,r:number,y=E,B=b)=>{
    for(const [surface,h,tint] of [[textures.floor,y,0xd4cfc5],[textures.ceiling,y+height,0xe2dfd7]] as const)
      surface.quad([a,h,l],[b,h,l],[B,h,r],[a,h,r],tint)
  }
  room(left,head,near-.011,carD-depth,top)
  room(carS+1.12,head,carD-depth,far,top)
  room(left,head,carD+depth,far)
  room(left,toe,far,south)
  room(toe,right,near,south)
  room(right,end,north,south,E,outer)
  for(const s of faces){
    const y=s===-1?top:E,d=carD+s*depth
    const doorEdge=s===-1?carS+1.12:head
    art.box((doorEdge+left)*.5,y+2.42,d,doorEdge-left,height-2.42,.14,glass)
    for(const [a,b] of [[left,carS-1.024],[carS+1.024,doorEdge]]){
      art.box((a+b)/2,y,d,b-a,2.426,.182,0x44484c)
      for(let x=a+.07;x<b;x+=.132)art.box(x,y+.13,d+s*.099,.102,2.24,.043,steel)
    }
  }
  const wall=(a:number,l:number,b:number,r:number,y=E,tint=0xbdb9b2)=>{
    const n=Math.ceil(Math.hypot(b-a,r-l)/1.44),u=(b-a)/n,v=(r-l)/n
    for(let i=0;i<n;i++){
      const x=a+i*u,z=l+i*v
      for(const [p,q,c] of [[0,.17,steel],[.17,2.63,tint],[2.63,2.72,black],[2.72,height,0xe2dfd7]])
        art.quad([x,y+p,z],[x+u,y+p,z+v],[x+u,y+q,z+v],[x,y+q,z],c,[.64,.72,1,.96])
      art.box(x,y+.16,z,.036,2.5,.036,0x686b70)
    }
  }
  wall(left,near,left,carD-depth,top)
  wall(carS+1.12,carD-depth,carS+1.12,far,top)
  wall(carS+1.12,far,head,far,top)
  wall(left,carD+depth,left,south)
  wall(head,far,toe,far)
  wall(toe,near,right,near)
  wall(right,near,right,north)
  wall(left,south,outer,south)
  wall(right,north,end,north)
  const boards=signPanels<string>((c,text,h)=>{
    c.fillStyle='#25254d';c.fillRect(0,0,1024,h)
    c.fillStyle='white';c.font='bold '+h*.62+'px Arial';c.textBaseline='middle'
    fitText(c,text,18,h*.53,988)
  })
  const sign=(s:number,d:number,y:number,width:number,front:string,back:string)=>{
    art.box(s,y+2.58,d,.084,.438,width+.04,black)
    for(const k of faces){
      art.box(s,y+3.018,d+k*width*.36,.032,.752,.032,steel)
      const u=s+k*.046,v=k*width*.5
      boards.face([u,y+2.597,d+v],[u,y+2.597,d-v],.404,k>0?front:back)
    }
  }
  sign(head-.31,5.16,top,3.54,'↑   1    Runeberginkatu   Runebergsgatan','↑   E     41–55   Lähiliikenne   Närtrafik')
  sign(toe+.96,5.19,E,3.72,'↑   1    Runeberginkatu   Runebergsgatan','→   41–55   Lähiliikenne   Närtrafik')
  for(const s of [-7,36,81,125])sign(s,14.22,E,4.1,'↑   41–55    Sähkötalo   Elhuset','↑   M    1–35    D   Narinkka   Narinken')
  const gates=terminalSigns(kamppiWorld,E,41,15)
  const pitch=6,first=end-pitch/2,back=first-pitch*14.5
  const stop=(s:number)=>Math.round((first-s)/pitch)
  const display=signPanels<string>((c,text,h)=>{
    const lift=text==='Hissi / Hiss'
    c.fillStyle=lift?'#213052':'#17232d'
    c.fillRect(0,0,1024,h)
    c.textBaseline='middle'
    if(lift)signSymbol(c,'lift',0,0,h)
    c.fillStyle='#fff';c.font='bold '+h*.68+'px Arial'
    fitText(c,text,lift?h+25:25,h*.53,lift?955-h:974)
  })
  for(const k of faces){
    const y=k<0?top:E,d=carD+k*(depth+.111)
    display.face([carS-k*.88,y+2.55,d],[carS+k*.88,y+2.55,d],.315,'Hissi / Hiss')
    for(let i=0;i<6;i++)art.box(carS,y+3+i*.118,d,1.9,.05,.024,steel)
  }
  const fixture=(s:number,d:number,w:number,len:number,drop=.04)=>{
    art.box(s,E+height-drop-.052,d,w+.059,.05,len+.052,black)
    art.quad([s-w/2,E+height-drop-.056,d-len/2],[s+w/2,E+height-drop-.056,d-len/2],
      [s+w/2,E+height-drop-.056,d+len/2],[s-w/2,E+height-drop-.056,d+len/2],white,[1.34,1.48,1.43,1.31])
  }
  const front=(s:number,d:number,w:number,h:number,l:number,tint:number)=>{
    const a=s-w*.5,b=s+w*.5
    art.quad([a,E+h,d],[b,E+h,d],[b,E+h+l,d],[a,E+h+l,d],tint,[.64,.73,1.13,.97])
  }
  for(let i=0;i<15;i++){
    const s=first-i*pitch,span=s-pitch*.5,v=north
    front(s,v+.041,pitch,0,3.54,0x293d48)
    art.box(s,E+3.46,v+1.23,pitch,.288,2.46,0x67696b)
    art.box(s,E+3.52,v+2.44,pitch,.13,.048,black)
    for(const k of faces){
      fixture(s+k*1.41,v+1.28,.222,.22,.276)
      for(const h of [.11,1.91,2.73])art.box(s+k*1.96,E+h,v+.115,1.97,.047,.09,steel)
      art.box(s+k*1.966,E,v+.118,.079,3.43,.123,steel)
      front(s+k*1.97,v+.098,1.94,1.33,.16,0x97a4a9)
    }
    windows.quad([s-3,E+.12,v+.164],[s+3,E+.12,v+.164],[s+3,E+3.26,v+.164],[s-3,E+3.26,v+.164],0x819694)
    busGate(art,gates,i+41,s,v+.07,E,-1)
    textures.shadow(s,v+.54,E+.016,1.39,.68)
    art.box(span,E,v+.193,.143,3.49,.29,steel)
    if(i===14)continue
    for(const k of faces){
      art.box(span+k*.748,E+.06,v+.73,.051,.365,.071,steel)
      art.box(span+k*.748,E+.044,v+.73,.077,.038,.626,black)
      art.box(span+k*.748,E+.308,v+.73,.062,.047,.62,steel)
    }
    art.box(span,E+.369,v+.726,2.52,.053,.17,black)
    for(let j=0;j<4;j++){
      const x=span-.942+j*.628,color=j%2===0?0x494e56:0x575958
      art.box(x,E+.416,v+.721,.607,.071,.53,color)
      art.quad([x-.303,E+.466,v+.497],[x+.303,E+.466,v+.497],
        [x+.303,E+.97,v+.37],[x-.303,E+.97,v+.37],color,[.69,.75,.98,1])
      art.box(x,E+.96,v+.368,.613,.037,.052,steel)
      if(j%2===0)art.box(x-.315,E+.611,v+.721,.043,.043,.43,steel)
    }
    textures.shadow(span,v+.79,E+.014,1.81,.61)
  }
  const store=shopWindows(kamppiWorld,art,E)
  const shops=(l:number,r:number,d:number,k:number)=>{
    const n=Math.ceil((r-l)/6),size=(r-l)/n
    for(let i=0;i<n;i++){
      const a=l+i*size
      store.bay((x,h,t)=>[a+x,h,d+k*t],k<0?n-i:i+4,size)
      fixture(a+size*.5,d+k*.76,size-.23,.059,.034)
    }
  }
  shops(right,end,south,-1)
  shops(right,back,north,1)
  for(let s=back+2;s<end;s+=6){
    if(quality==='high')for(let j=0;j<7;j++)art.box(s+j*.19,E+3.42,14.18,.043,.348,1.92,0x222326)
    for(const d of busLights)fixture(s,d,5.93,.077,.236)
  }
  for(let s=left+1.5;s<back;s+=2.72){
    fixture(s,14.5,2.53,.39)
    if(s<right)fixture(s,10.05,1.96,.18)
  }
  for(const s of [-15.29,-31.58])fixture(s,5.64,.18,4.79)
  for(const s of [head-.64,left+.64])art.box(s,top+height-.042,4.14,.19,.04,2.87,white)
  const dispose=[store.finish(group),textures.finish(group),detail.finish(group),stairs.disposeWith(group),
    art.finish(group),windows.finish(group,.32),boards.finish(group,kamppiWorld),display.finish(group,kamppiWorld),gates.finish(group)]
  const onBank=(s:number,d:number)=>s>head&&s<toe&&d>near&&d<far
  function support(s:number,d:number,h:number){
    if(s<left+.19||s>outer+.02||d<near-.012||d>south-.2)return
    if(s<=head&&(d<=carD-depth||s>carS+1.27&&d<far-.19)&&Math.abs(h-top)<.21)return top
    if(onBank(s,d)){
      const y=passageFloor(flight,axis(s,d))
      return y!==undefined&&Math.abs(h-y)<.21?y:undefined
    }
    if(Math.abs(h-E)>.205)return
    if(s<head&&d<carD+depth||s>=head&&s<toe&&d<far+.19||s>=right&&d<north+.19)return
    if(s>=right&&(d>south-.38||d<north+.38))return
    if(s>back&&d<north+1.22){
      const atGate=Math.abs(s-first+stop(s)*pitch)<1.46
      if(!atGate||d<north+.745)return
    }
    return E
  }
  const walk:StationContact={
    floor(p,x,z){
      const [s,y,d]=kamppiLocal([x,p[1],z])
      return support(s,d,y)
    },
    obstructed(a,b){
      const [s,,d]=kamppiLocal(a),[t,,v]=kamppiLocal(b)
      return onBank(s,d)&&onBank(t,v)&&Math.floor((d-near)/flight.laneWidth)!==Math.floor((v-near)/flight.laneWidth)
    },
    carry(p){
      const [s,h,d]=kamppiLocal(p)
      if(onBank(s,d)&&support(s,d,h)!==undefined)return passageCarry(flight,axis(s,d))
    },
  }
  return {contact:joinStationContact(car.contact,walk),
    contains(p:Point){
      const [s,h,d]=kamppiLocal(p)
      return car.contains(p)||support(s,d,h)!==undefined
    },
    cut:`if(s>${left}&&s<${right}&&v>${near}&&v<${far}&&worldPos.y>10.23&&worldPos.y<20.39)discard;`,
    update:motion.update,dispose(){motion.dispose();car.dispose();for(const f of dispose)f()}}
}
