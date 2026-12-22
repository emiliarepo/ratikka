import type {Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {xyz,type Batch,type Ink,type Point} from '../view/mesh.js'
import {accessDeck} from './access.js'
import {platformBoard} from './platform-boards.js'
import {glowing} from './station-batch.js'
import {shelter} from './canopy.js'
import type {StationLift} from './station-lifts.js'

const c=Math.cos(.233),s=Math.sin(.233)
const frame={x:-700,y:0,z:-3133,tx:-s,tz:-c}
const point=(u:number,v:number,h:number)=>xyz(frame,u,h,-v)
const top=31.94,stone=0xbcbab1,steel=0x354854,opal=glowing
const banks=[
  {id:'w688162493',tracks:'11',step:-29.18,car:-25.55,north:-25},
  {id:'w483390443',tracks:'9–10',step:-14,car:-10.52,north:-11},
  {id:'w484424550',tracks:'7–8',step:5.8,car:2.6,north:5.5},
  {id:'w484424548',tracks:'5–6',step:25.7,car:22.98,north:25},
  {id:'w484424546',tracks:'3–4',step:45.3,car:41.7,north:43.6},
  {id:'w483390435',tracks:'1–2',step:63.7,car:60.35,north:62.6}
]

export function insidePasilaRamp([x,,z]:Point){
  return Math.abs((x+700)*c-(z+3133)*s+25)<1.66&&(x+700)*s+(z+3133)*c< -330.49
}

export function pasilaOpening(ids:string[]){
  if(ids.includes('w688162493'))return {pose:frame,holes:[{r:-25,s:349.5,w:3.3,l:39}],colour:0xb4afa4}
}

export function* pasila(root:Group,m:Batch,level:(x:number,z:number,y:number)=>number){
  const lifts:StationLift[]=[],barriers=[],walks:ReturnType<typeof accessDeck>[]=[]
  const box=(x:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>
    m.axis(frame,x,h,-v,w,t,d,colour)
  function sign(u:number,v:number,h:number,n:string,fi:string,sv:string,roof:number){
    platformBoard(root,m,frame,u,h,-v,n,fi,sv)
    for(const side of [-1,1])box(u+side,v,(roof+h+.35)/2,.046,.046,roof-h-.35,steel)
  }
  // The north gallery joins the two existing glazed entrance bays of Tripla.
  box(18.5,-129.1,top-.36,99,24.2,.72,stone)
  box(24.2,-89.5,top-.36,71.4,55,.72,stone)
  box(18.5,-129.1,37.18,99,24.2,.36,steel)
  yield
  for(const x of [-30.92,67.92])box(x,-129.1,34.47,.16,24.2,5.08,steel)
  yield
  for(let x=-28;x<68;x+=4){
    box(x,-129,36.89,.14,23,.18,0xb98d5e)
    box(x,-129,36.78,.09,21,.045,opal)
  }
  yield
  for(let x=-10;x<60;x+=2){
    box(x,-89.5,37.84,.12,54,.32,0xcba679)
    if(x%4===0)box(x,-89.5,37.66,.08,52,.04,opal)
  }
  yield
  for(const x of [-11.36,59.76]){
    box(x,-89.5,34.95,.24,55,6.06,steel)
    yield
    for(let v=-114;v< -63;v+=5){
      const offset=x<0?.15:-.15
      box(x+offset,v,34.15,.09,4.75,4.25,0x53788a)
      box(x+offset*1.5,v,35.88,.08,4.5,.1,opal)
      box(x+offset*1.5,v,33.15,.08,4.7,.07,0xd3c6b3)
    }
  }
  yield
  for(const x of [1.2,45.2]){
    sign(x,-66,35,'T','Pasilansilta','Böle bro',37.68)
    sign(x,-112,35,'↑','Raiteet 1–11','Spår 1–11',37.68)
    yield
    for(const side of [-1,1])box(x+side*1.73,-61.94,33.58,.1,.38,3.28,steel)
  }
  yield
  for(let v=-115;v< -65;v+=5)box(24.2,v,top+.008,70.6,.035,.016,0x96948d)
  yield
  for(let u=-8;u<59;u+=4)box(u,-89.5,top+.006,.032,54,.012,0x93948e)
  const seats=[-5,10,38,53]
  yield
  for(const x of seats)for(const v of [-105,-81]){
    yield
    for(const d of [-1,1]){
      box(x+d*2,v,top+.24,.14,1.12,.48,steel)
      box(x+d*2,v,top+.87,.08,.08,.78,steel)
    }
    yield
    for(let i=-4;i<=4;i++)box(x,v+i*.136,top+.51,4.7,.117,.09,0xb58051)
    yield
    for(let i=0;i<4;i++)box(x,v,top+.78+i*.126,4.7,.12,.1,0x9a6543)
  }
  yield
  for(const x of [1.2,45.2]){
    yield
    for(const d of [-1,1])box(x+d*1.35,-92,35.63,.08,.08,4.2,steel)
    sign(x,-92,35.05,'I','Lentoasema','Flygplatsen · 2',37.68)
    platformBoard(root,m,frame,x,34.33,92,'P','Lentoasema','Flygplatsen · 11')
    yield
    for(const d of [-1,1])box(x+d*1.4,-100,top+.016,.13,70,.032,0xe2c37c)
  }
  let edge=-31
  function screen(end:number){
    const w=end-edge
    if(w>.1){
      box(edge+w/2,-141.08,32.47,w,.2,1.06,steel)
      box(edge+w/2,-141.08,33.05,w,.23,.1,0xcacccd)
      for(let x=edge+.08;x<end;x+=2)box(x,-141.08,34.52,.1,.13,5.1,steel)
    }
    edge=end
  }
  yield
  for(const {step,car,north,tracks,id} of banks){
    const x=tracks==='11'?-27:(step+car)/2
    const a=point(x,-169,24.1),b=point(north,-318,24.6)
    barriers.push(shelter({name:'Pasila · Böle',id,width:tracks==='11'?5.4:6.25,axis:[a,b]},root,m,level))
    const [cx,,cz]=point(car,-142.44,0)
    lifts.push({id:'Böle '+tracks,center:[cx,cz],direction:[s,c],levels:[top,level(cx,cz,24)],
      destinations:['Asemahalli','Raide '+tracks]})
    const width=tracks==='11'?2.28:2.8
    yield
    for(const [u,r] of [[step,width/2],[car,1.08]].sort((a,b)=>a[0]-b[0])){
      screen(u-r)
      edge=u+r
    }
    walks.push(accessDeck({id,points:[point(step,-159,24.02),point(step,-141.2,top)],
      steps:50,width,covered:false},m))
    yield
    for(const side of [-1,1]){
      const r=step+side*(width/2+.055)
      m.beam(point(r,-159,26.9),point(r,-141.2,34.82),.12,.18,steel)
      for(let j=0;j<=5;j++)box(r,-159+3.56*j,25.44+1.584*j,.1,.1,2.88,steel)
    }
    m.beam(point(step,-159,27.04),point(step,-141.2,34.96),width+.38,.16,0x69929a)
    sign(step,-136,34.86,tracks,'Pasila','Böle',36.8)
    sign(x,-176,26.88,tracks,'Asemahalli','Stationshall',27.47)
    sign(north,-309,27.31,tracks,'Ratapihantie','Bangårdsvägen',27.99)
    const start=point(north,-330,24.65),end=point(north,-368.6,18)
    walks.push(accessDeck({id,points:[start,end],steps:0,width:3.3,covered:false},m))
    yield
    for(const side of [-1,1]){
      const r=north+side*1.68
      m.beam(point(r,-330,23.36),point(r,-368.6,16.71),.14,4.9,stone)
      m.beam(point(r-side*.1,-330,25.61),point(r-side*.1,-368.6,18.96),.07,.07,steel)
    }
    m.beam(point(north,-330,27.87),point(north,-368.6,21.22),3.62,.24,steel)
    yield
    for(const side of [-1,1])for(let j=0;j<10;j++)
      box(north+side*1.68,-331-3.86*j,26.49-.665*j,.12,.12,3,steel)
    yield
    for(let j=0;j<10;j++)box(north,-332-3.86*j,27.32-.665*j,2.9,.13,.06,opal)
  }
  screen(68)
  let left=-43
  yield
  for(const right of [...banks.map(b=>b.north-1.65),82]){
    const x=(left+right)/2,w=right-left
    box(x,-368.57,19.5,w,.2,3.3,stone)
    box(x,-368.69,19.3,w,.08,.28,0x356184)
    left=right+3.3
  }
  box(19.5,-371.8,17.74,125,6.4,.52,stone)
  box(19.5,-371.8,21.34,125,6.4,.46,0x747676)
  box(19.5,-375,19.5,125,.16,3.16,stone)
  yield
  for(let u=-35;u<76;u+=5)box(u,-371.8,21,.15,5.9,.08,opal)
  const east={...frame,tx:c,tz:-s}
  yield
  for(const u of [-31,69]){
    const [x,y,z]=point(u,-371.8,18)
    platformBoard(root,m,{...east,x,y,z},0,2.68,0,'↑',u<0?'Veturitie':'Ratapihantie',u<0?'Lokvägen':'Bangårdsvägen')
  }
  function surface(x:number,z:number,y:number){
    if(z< -3550||z> -3160||x< -860||x> -620||!Number.isFinite(y))return null
    const u=(x+700)*c-(z+3133)*s,v=(x+700)*s+(z+3133)*c
    const floor=(h:number,blocked=false)=>({x,z,y:h,blocked,kind:'passage',id:'Pasila',object:frame})
    if(Math.abs(y-top)<.55&&Math.abs(v+141.2)<.38&&u>=-31&&u<=68&&
      !banks.some(b=>Math.abs(u-b.step)<1.07||Math.abs(u-b.car)<.8))return floor(top,true)
    if(Math.abs(y-top)<.55&&v>=-141.2&&v<=-62){
      if(v< -117&&u>=-31&&u<=68)return floor(top,u< -30.65||u>67.65)
      if(u>=-11.5&&u<=59.9)return floor(top,seats.some(a=>Math.abs(a-u)<2.57)&&(Math.abs(v+105)<.84||Math.abs(v+81)<.84)||u< -10.86||u>59.26||
        v> -62.9&&Math.min(Math.abs(u-1.2),Math.abs(u-45.2))>1.46)
    }
    if(v>=-375&&v<=-368.6&&u>=-43&&u<=82&&Math.abs(y-18)<.56)return floor(18,v< -374.7)
    for(const walk of walks){
      const hit=walk(x,z,y)
      if(hit)return hit
    }
    return null
  }
  const cuts:Cut[]=[{p:frame,s:[368.59,375.01],r:[-43,82],below:21.2},
    ...banks.map(({north}):Cut=>({p:frame,s:[330,368.61],r:[north-1.68,north+1.68]}))]
  return {surface,cuts,barriers,lifts}
}
