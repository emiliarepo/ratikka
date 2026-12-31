import {bandRed,bandWhite,metroRed,signPaper} from '../../parts/platforms/symbols.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import {adverts} from '../../parts/adverts/index.js'
import {complete} from '../../../core/works.js'
import {ClampToEdgeWrapping,Color,Group,Plane,Vector3} from 'three'
import {escalatorHeight,escalatorSpeed,createEscalator,landing,mirrors,transition} from '../../parts/escalator/index.js'
import {shaftMaterial,type Shaft} from '../../parts/escalator/shaft.js'
import {SteelSheets} from '../../parts/escalator/steel.js'
import {flightCuts} from '../../parts/escalator/passage-cut.js'
import {kompassHeight,kompassMesh,kompassRoof,galleryEdge,retailEdge,retailLintel} from './kompass-atrium.js'
import {shopRooms} from '../../parts/passage/shops.js'
import {compassRooms,createKompassFinish,kompassPanels,kompassFronts,kompassShopEdge} from './kompass-finish.js'
import {createKompassUpperBacking} from './kompass-upper-backing.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {joinStationContact,type DepartureScreen} from '../../parts/access/street-portal.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {bLiftWater,createCompassLifts,compassLiftGap,eastCompassHalf,eastCompassStart,createCompassSideBank,type CompassSide} from './compass-side-bank.js'
import {createSquareStair,squareStairLocal,squareStairRun} from './square-stair.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {brushedPanel,balconyTiles} from './paving.js'
import {centralBankAt,centralBankAxis,centralBankFoot,centralBankHead,centralBankLocal,centralBankRun,centralBankWorld} from './bank-frame.js'
import {hallDeck,hallLevel,westHallSupport} from './west-hall.js'
import {signSymbol} from '../../parts/platforms/wayfinding.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

export {centralBankFoot,centralBankHead,centralBankRun,centralBankWorld,centralBankLocal}
const rise=centralBankHead[1]-centralBankFoot[1]
const [tx,tz]=centralBankAxis
const width=7.2,side=width/2
const readerOffsets=[-3.63,-1.8,0,1.8,3.63]

function westOverlook(group:Group,frame:Batch,glass:Batch){
  const tiles=balconyTiles(),u=hallDeck.east,level=rise+3.4,{half}=hallDeck
  const deck=(from:(k:number)=>number):Point[]=>
    [[from(-1),level,-half],[u,level,-half],[u,level,half],[from(1),level,half]]
  const rim=deck(k=>centralBankAt(hallDeck.west,k*half)),guard=deck(hallDeck.railFrom)
  const [a,b,c,d]=rim.map(centralBankWorld)
  tiles.floor.quad(a,b,c,d,0xbebdbc,[.82,.54,.63,.94])
  const at=(p:Point,h:number):Point=>[p[0],p[1]+h,p[2]]
  frame.quad(at(rim[0],-.21),at(rim[1],-.21),at(rim[2],-.21),at(rim[3],-.21),0x6a6561)
  for(let i=0;i<3;i++){
    const a=guard[i],b=guard[i+1],n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/1.17)
    const pane=(y:number,h:number,tint:number,batch=frame)=>
      batch.quad(at(a,y),at(b,y),at(b,h),at(a,h),tint,[.65,.78,.93,.87])
    pane(-.21,.06,0x806454)
    pane(.06,1.04,0xa7bec4,glass)
    pane(1.04,1.11,0xe5e2dc)
    pane(1.11,1.12,0x494945)
    for(let j=0;j<=n;j++){
      const s=a[0]+(b[0]-a[0])*j/n,z=a[2]+(b[2]-a[2])*j/n
      frame.box(s,level,z,.049,1.055,.046,0x9b9b97)
      frame.box(s,level+.066,z,.063,.078,.063,0x4e5053)
    }
  }
  for(const k of [-1,1]){
    for(let i=0;i<68;i++){
      const z=k*(3.74+i*.06)
      frame.quad([centralBankRun-8.91,level-.24,z],[u,level-.24,z],
        [u,level-.24,z+k*.037],[centralBankRun-8.91,level-.24,z+k*.037],0xb8b4af)
    }
    for(const z of [4.27,5.83,7.36])for(let i=0;i<5;i++)
      frame.box(u-.81-i*1.67,level-.253,k*z,1.48,.021,.082,0xfffcf6)
  }
  return tiles.finish(group)
}

/** The already-authored, under-deck Compass floor and both shoulders.
 * Shared by the A/B native link only; never hide water in the forecourt. */
export function centralCompassDry(x:number,z:number){
  const [s,,d]=centralBankLocal([x,.2,z])
  return s>=centralBankRun-9&&s<=centralBankRun+eastCompassStart&&Math.abs(d)<=13.2
}
export function centralCompassSeaCut(){
  const n=(v:number)=>v.toFixed(7),[x,,z]=centralBankFoot
  return bLiftWater()+`{vec2 p=vSurface.xz-vec2(${n(x)},${n(z)});
    float s=dot(p,vec2(${n(tx)},${n(tz)})),d=dot(p,vec2(${n(-tz)},${n(tx)}));
    if(vSurface.x > -320.55 && vSurface.x < -318.75 && vSurface.z > -87.4 && vSurface.z < -85.3)discard;
    if(s>=${n(centralBankRun-9)}&&s<=${n(centralBankRun+eastCompassStart)}&&abs(d)<=13.2)discard;
  }`
}

export const centralBankStation='1000103'
export const centralBankBase=11.46
const tunnelRoof=(through:boolean)=>through?3.14:3.47
// Used on the room material only, never as a screen mask or as a clipping
// plane on a train or on the city.
export function centralBankCuts(through:boolean){
  // Start just above the steps, so the platform floor stays under them.
  return flightCuts({foot:centralBankWorld([0,0,0]),uphill:[tx,tz],run:centralBankRun,rise,
    half:3.65,below:-.02,above:tunnelRoof(through)})
}
const deepCars=[-312.18,-310].map(cx=>({cx,cz:-53.7,upperSide:-1 as const}))
export function centralLiftCuts(){
  return deepCars.map(({cx,cz})=>[
    new Plane(new Vector3(1,0,0),-cx-.99),new Plane(new Vector3(-1,0,0),cx-.99),
    new Plane(new Vector3(0,0,1),-cz-1.17),new Plane(new Vector3(0,0,-1),cz-1.17),
    new Plane(new Vector3(0,-1,0),centralBankFoot[1]+.07),new Plane(new Vector3(0,1,0),-centralBankHead[1])
  ])
}
function deepShaft(x:number,z:number){
  return deepCars.some(({cx,cz,upperSide})=>Math.abs(x-cx)<.89&&(Math.abs(z-cz)<1.07||Math.abs(z-cz+upperSide*1.17)<.10))
}
export function centralBankContains([x,y,z]:Point){
  const [s,h,d]=centralBankLocal([x,y,z])
  const shaft=s>=-.02&&s<=centralBankRun&&Math.abs(d)<3.64&&h>escalatorHeight(s,centralBankRun,rise)-.32
  // Only test upper rooms from their own levels; don't steal the footprint
  // of the platform 18 metres below the public floor.
  const hall=h>rise-.28&&s>=centralBankRun-9&&s<=centralBankRun+eastCompassStart&&Math.abs(d)<=13.2
  const streetLift=y>=-4.4&&(y< -4&&x>=-320.9&&x<=-301.1&&
    (z>=-85.32&&z<=-73.2||z>=-47.6&&z<=-42.1)||
    y<4.4&&(Math.abs(x+319.65)<.91&&Math.abs(z+86.35)<1.07||
      Math.abs(x+315.7)<1.03&&z>=-42.15&&z<=-27.7||
      y>4&&x>=-316.71&&x<=-310.61&&z>=-27.8&&z<=-26.23))
  return streetLift||shaft||hall||h>=-.12&&h<rise+.14&&deepShaft(x,z)
}

function directions(c:CanvasRenderingContext2D){
  c.fillStyle='#dd201c'
  c.fillRect(0,0,2048,284)
  c.fillStyle='#fafcfe'
  for(const x of [18,1034])c.fillRect(x,15,996,254)
  const red='#ce361f',ink='#192e42'
  c.textBaseline='middle'
  c.textAlign='center'
  function stop(x:number,y:number,name:string,other:string,above:boolean,here=false){
    c.fillStyle=here?ink:red
    c.beginPath()
    c.arc(x,y,here?21:10,0,Math.PI*2)
    c.fill()
    c.fillStyle='#fff'
    c.beginPath()
    c.arc(x,y,here?16:6,0,Math.PI*2)
    c.fill()
    if(here){
      c.fillStyle=red
      c.beginPath()
      c.arc(x,y,9,0,Math.PI*2)
      c.fill()
    }
    c.fillStyle=ink
    c.font='bold 20px Arial'
    c.fillText(name,x,y+(above?-46:26),y===163?106:84)
    c.font='17px Arial'
    c.fillText(other,x,y+(above?-24:47),y===163?106:84)
  }
  for(const k of [-1,1]){
    const x=1024+k*490
    c.fillStyle='#0078b8'
    c.fillRect(x-25,25,50,48)
    c.fillStyle='#fff'
    c.font='bold 39px Arial'
    c.fillText(k<0?'1':'2',x,51)
    c.fillStyle=ink
    c.font='bold 62px Arial'
    c.fillText(k<0?'←':'→',x+k*68,44)
    c.font='21px Arial'
    c.fillText('Raide',x-k*65,38)
    c.font='18px Arial'
    c.fillText('Spår  Track',x-k*77,61)
  }
  const y=163
  c.fillStyle=red
  c.fillRect(373,y-5,558,10)
  c.fillRect(1108,y-5,844,10)
  for(const k of [-1,1]){
    c.fillStyle=red
    const h=y+62*k
    c.fillRect(85,h-5,228,10)
    for(let i=0;i<64;i++)c.fillRect(312+i,h-k*i-5,3,11)
    const branch=k===-1
    stop(101,h,branch?'Vuosaari':'Mellunmäki',branch?'Nordsjö':'Mellungsbacka',true)
    stop(190,h,branch?'Rastila':'Kontula',branch?'Rastböle':'Gårdsbacka',true)
    stop(278,h,branch?'Puotila':'Myllypuro',branch?'Botby gård':'Kvarnbäcken',true)
    c.fillStyle=red
    c.fillRect(26,h-15,44,30)
    c.fillStyle='white'
    c.font='bold 24px Arial'
    c.fillText(branch?'M1':'M2',48,h+1)
  }
  const east=[['Itäkeskus','Östra centrum'],['Siilitie','Igelkottsvägen'],['Herttoniemi','Hertonäs'],
    ['Kulosaari','Brändö'],['Kalasatama','Fiskehamnen'],['Sörnäinen','Sörnäs'],['Hakaniemi','Hagnäs'],
    ['Helsingin yliopisto','Helsingfors universitet'],['Rautatientori','Järnvägstorget']]
  const west=[['Rautatientori','Järnvägstorget'],['Kamppi','Kampen'],['Ruoholahti','Gräsviken'],['Lauttasaari','Drumsö'],
    ['Koivusaari','Björkholmen'],['Keilaniemi','Kägeludden'],['Aalto-yliopisto','Aalto-universitetet'],['Tapiola','Hagalund'],
    ['Urheilupuisto','Idrottsparken'],['Niittykumpu','Ängskulla'],['Matinkylä','Mattby'],['Finnoo','Finno'],['Kaitaa','Kaitans'],
    ['Soukka','Sökö'],['Espoonlahti','Esboviken'],['Kivenlahti','Stensvik']]
  east.forEach(([fi,sv],i)=>stop(404+i*65.6,y,fi,sv,i%2===0,i===8))
  west.forEach(([fi,sv],i)=>stop(1108+i*56.1,y,fi,sv,i%2===0,i===0))
}

const front=-6.93,doorHalf=5.28,corner=5.09
export const vestibule={
  front,
  frames:[-1,1].flatMap(k=>[
    ...[[1.37,1.26],[1.52,.88],[3.3,.88],[3.45,.81],[corner,.81]].map(([d,length])=>[front,d*k,1,0,length]),
    ...[front,-5.16,-5.01,-3.23].map(x=>[x,doorHalf*k,0,k,.87]),
  ]).map(([x,z,u,v,length])=>({x,z,u,v,length}))
}

function lobby(b:Batch,group:Group){
  const glass=new Batch(centralBankWorld)
  const box=b.box.bind(b),bronze=0x786c5e
  const side=(front-3.23)/2
  box(side,2.32,0,3.8,1.87,10.65,0x423b39)
  for(const z of [-5.16,-3.78,0,3.78,5.16])box(side,2.306,z,3.61,.014,.026,0xd8d5c6)
  for(let i=0;i<130;i++)for(const x of [front-.065,-3.16])box(x,2.889,(i-64.5)*.081,.027,1.29,.033,0x645853)
  for(const {x,z,u,v,length} of vestibule.frames){
    const p=(s:number,y:number,d=0):Point=>[x+s*u-d*v,y,z+s*v+d*u]
    const trim=(s:number,y:number,d:number,w:number,h:number,t:number,c:number)=>{
      const [a,,l]=p(s,y,d)
      box(a,y,l,u?w:t,h,u?t:w,c)
    }
    for(const s of [0,length]){
      trim(s,0,0,.087,2.32,.1,bronze)
      trim(s-.046,.08,0,.013,2.21,.018,0xe0d5c3)
    }
    glass.quad(p(0,.07),p(length,.07),p(length,2.27),p(0,2.27),0x92abaa,[.74,1.08,1.61,.62])
    for(const y of [.04,2.224])trim(length/2,y,0,length,.08,.08,bronze)
    for(const k of [-1,1]){
      const arm=length-.14
      trim(arm,.798,k*.072,.027,.598,.034,0xe6e1d3)
      for(const y of [.817,1.374])trim(arm,y,k*.037,.03,.025,.074,0xb7b9b6)
      trim(length/2,2.133,k*.044,length-.08,.018,.02,0xcacaba)
    }
    for(const y of [.9,1.33])for(let i=1;i<=7;i++)trim(length*i/9,y,0,.041,.028,.023,0xdedbd2)
  }
  for(let i=0;i<50;i++)box(front+.061+i*.073,2.302,0,.022,.018,10.43,0x645249)
  for(const x of [front+.53,front+3.1]){
    box(x,2.239,0,.144,.069,.139,0xe6e4da)
    box(x,2.209,0,.098,.039,.096,0x2b2b29)
  }
  for(const k of [-1,1]){
    box(front,0,k*(doorHalf+corner)/2,.072,2.32,doorHalf-corner,bronze)
    for(const d of [k*4.05,k*2.08])box(side,2.291,d,3.44,.024,.094,0xfffcf6,true)
    for(const x of [front+.09,-3.39])box(x,2.294,k*3.86,.066,.015,2.7,0x75624f)
    box(-.12,2.994,k*3.59,.66,1.204,.151,0x423a37)
    const a=front-.089
    for(const [h,c] of [[2.367,bandWhite],[2.617,bandRed]]){
      const u=2.61*k,v=5.291*k
      b.quad([a,h,u],[a,h,v],[a,h+.25,v],[a,h+.25,u],c)
    }
  }
  for(let i=-2;i<=2;i++){
    const d=i*2.112
    box(front-.076,2.926,d,.083,.192,.368,0x027562)
    for(const [v,y,w,h] of [[-.116,2.95,.067,.111],[.054,2.979,.019,.082],[.032,2.976,.082,.016]]){
      box(front-.126,y,d+v,.016,h,w,0xe6fcfa)
    }
  }
  return glass.finish(group,.21)
}

const bearing=Math.atan2(tz,tx)
const displayAxis=centralBankRun+1.86,panelOffset=5.1,panelWidth=1.29
export const compassScreen={at:centralBankWorld([displayAxis+.17,rise+3.51,0]),bearing:bearing-Math.PI/2,width:8.79,height:1.72}
export const compassDepartures:readonly DepartureScreen[]=[
  ...([0,1] as const).map(direction=>({
    at:centralBankWorld([displayAxis+.136,rise+2.65,direction===0?panelOffset:-panelOffset]),
    bearing:bearing-Math.PI/2,width:panelWidth,wall:true as const,direction
  })),
  {at:centralBankWorld([centralBankRun+10.66,rise+2.77,-galleryEdge+.19]),bearing,width:1.04,wall:true},
  ...([0,1] as const).map(direction=>({
    at:centralBankWorld([centralBankRun+eastCompassStart+3.65,rise+3.48-.63*direction,0]),
    bearing:bearing+Math.PI/2,width:.46,wall:true as const,direction
  })),
]

function cityPanel(c:CanvasRenderingContext2D){
  c.save()
  c.translate(0,512)
  const sky=c.createLinearGradient(0,0,2048,310)
  for(const [x,colour] of [[0,'#262456'],[.47,'#24528f'],[.83,'#825ca5'],[1,'#ffb194']] as const)
    sky.addColorStop(x,colour)
  c.fillStyle=sky
  c.fillRect(0,0,2048,408)
  c.fillStyle='#ffdcbe'
  c.beginPath();c.arc(1650,194,116,0,2*Math.PI);c.fill()
  c.fillStyle='#142851'
  for(let i=0;i<66;i++){
    const x=i*33,y=282+Math.sin(i*12)*23+Math.cos(i*17)*11
    c.fillRect(x,y,34,400-y)
  }
  for(const i of [-1,0,1]){
    const x=1502+i*99,r=i?21:48,y=i?174:111
    c.fillRect(x-r,y,r*2,190)
    c.beginPath();c.arc(x,y,r,Math.PI,0);c.fill()
    c.fillRect(x-2,y-r-23,4,36)
  }
  c.fillRect(1314,261,380,73)
  c.fillStyle='#546fac';c.fillRect(0,324,2048,90)
  for(let i=0;i<230;i++){
    c.fillStyle=i%4?'#283c77':'#f1bea9'
    c.fillRect((i*179)%2048,326+(i*61)%76,9+(i*17)%90,1+i%4)
  }
  c.textAlign='left';c.fillStyle='#f7f9ff'
  c.font='700 111px Manrope,Arial';c.fillText('Rautatientori',128,114)
  c.font='500 77px Manrope,Arial';c.fillText('Järnvägstorget',132,211)
  c.restore()
}

function paintCentralSigns(c:CanvasRenderingContext2D,through:boolean){
  directions(c)
  c.fillStyle=metroRed
  c.fillRect(0,284,2048,111)
  c.fillStyle='#fff'
  c.font='bold 76px Arial'
  c.fillText('Rautatientori',371,341,642)
  c.font='76px Arial'
  c.fillText('Järnvägstorget',1014,341,630)
  c.font='italic 73px Arial'
  c.fillText('Central Railway Station',1673,341,655)
  c.fillStyle=signPaper
  c.fillRect(0,395,2048,117)
  for(const [i,symbol] of (['↑','escalator','tram','bus','access','lift','→'] as const).entries()){
    signSymbol(c,symbol,i<4?i*104:1736+(i-4)*104,400,103,103)
  }
  c.fillStyle='#172c42'
  c.font='bold 49px Arial'
  for(const x of [546,1568])c.fillText('Ulos A–S',x,427)
  c.font='44px Arial'
  for(const x of [546,1568])c.fillText('Ut  Exit',x,482)
  c.font='bold 46px Arial'
  c.fillText('Päärautatieasema',1038,427)
  c.font='42px Arial'
  c.fillText('Centralstationen    Central Railway Station',1038,482,704)
  cityPanel(c)
  if(through){
    c.fillStyle='#175181';c.fillRect(0,936,2048,344)
    c.fillStyle='#fff';c.textAlign='left'
    c.font='700 91px Manrope,Arial';c.fillText('Matkalippu oltava voimassa',75,1013)
    c.font='500 79px Manrope,Arial'
    c.fillText('Giltig biljett krävs',75,1114)
    c.fillText('Valid ticket required',75,1212)
    for(let i=0;i<5;i++){
      signSymbol(c,'↑',1602+i*78,1083,68)
    }
  }
}

function centralSigns(group:Group,geometry:Batch,through:boolean){
  if(typeof document==='undefined')return
  const map=batchArtwork(2048,1280,c=>paintCentralSigns(c,through))
  map.wrapS=map.wrapT=ClampToEdgeWrapping
  const signs=new Batch(centralBankWorld,map)
  function face(x:number,y:number,width:number,h:number,top:number,bottom:number){
    const d=width/2
    signs.quad([x,y,-d],[x,y,d],[x,y+h,d],[x,y+h,-d],0xffffff,undefined,1,(bottom-top-2)/1280,1-(bottom-1)/1280)
  }
  face(front-.093,2.367,5.24,.5,284,512)
  face(-3.132,2.363,-7.16,.742,0,284)
  const border=front-4.39
  geometry.box(border,2.43,0,.19,.91,7.64,0x2a292c)
  for(const h of [2.431,3.313])geometry.box(border,h,0,.224,.022,7.63,0x5c5956)
  for(const d of [-3.34,-2.62,-1.03,-.33,.33,1.03,2.62,3.34]){
    geometry.box(border+.066,3.322,d,.104,.035,.186,0x222326)
    geometry.box(border+.119,3.297,d,.016,.045,.086,0x585457)
  }
  for(const d of [-3.12,0,3.12])geometry.box(border,3.34,d,.047,.84,.054,0x6a6d68)
  face(border+.101,2.45,-7.56,.868,0,284)
  face(border-.101,2.45,7.56,.868,284,512)
  for(const k of [-1,1]){
    const z=k*(doorHalf+.064)
    signs.quad([front+1.86-k*1.79,2.367,z],[front+1.86+k*1.79,2.367,z],
      [front+1.86+k*1.79,2.867,z],[front+1.86-k*1.79,2.867,z],0xffffff,undefined,1,226/1280,769/1280)
  }
  geometry.box(displayAxis+.02,rise+2.55,0,.23,1.93,11.86,0x262728)
  for(const d of [-2.7,-.9,.9,2.7]){
    geometry.box(displayAxis+.02,rise+2.30,d,.22,.26,.61,0x262524)
    const light=d<0?0x49ff94:0xff463f
    for(const z of [-.135,.135])for(const h of [2.34,2.46]){
      geometry.box(displayAxis+.139,rise+h,d+z,.016,.063,.071,light)
      geometry.box(displayAxis+.152,rise+h+.013,d+z,.014,.026,.032,0xfffcdb)
    }
  }
  for(let i=0;i<10;i++){
    const d=-5.93+1.186*i
    geometry.box(displayAxis-.103,rise+2.57,d,.014,1.9,.015,0x93918c)
    for(let j=0;j<2;j++)geometry.box(displayAxis-.099,rise+4.21+j*.038,d+.59,.011,.021,.851,0x121319)
  }
  geometry.box(displayAxis-.094,rise+4.47,0,.044,.022,11.86,0x9b9b95)
  for(const d of [-5.62,-3.78,0,3.78,5.62])geometry.box(displayAxis,rise+4.48,d,.04,1.86,.04,0x74716a)
  // The station name remains behind the screen until its first picture arrives.
  face(displayAxis+.149,rise+2.65,-compassScreen.width,compassScreen.height,512,920)
  if(through){
    const tones=[0x302c30,0x645f60,0x918989,0xbfb8b4,0xd4cdc4,0xc5beb7,0xb3ada9,0x959392,0x706f72,0x454246]
    for(let i=0;i<60;i++){
      const z=7.21*(i/60-.5)
      const point=(d:number,h:number):Point=>[centralBankRun-.125,rise+h,z+d]
      geometry.quad(point(0,2.564),point(.121,2.564),point(.121,3.132),point(0,3.132),tones[i%10],[.61,.64,1,.95])
    }
    for(const [z,tone] of [[-2.67,0x84b938],[0,0xb474ba],[2.67,0x71a4d3]])
      geometry.box(centralBankRun-.134,rise+2.56,z,.012,.576,.035,tone)
    for(const k of [-1,1])geometry.box(centralBankRun-.134,rise+2.84,k*1.35,.012,.04,.62,k<0?0xde5937:0xf9cd3e)
  }
  if(through)for(const d of readerOffsets){
    const x=centralBankRun+.46
    for(const k of [-1,1]){
      const z=d+k*.025
      signs.quad([x+.59-k*.57,rise+.57,z],[x+.59+k*.57,rise+.57,z],[x+.59+k*.57,rise+.78,z],[x+.59-k*.57,rise+.78,z],0xffffff,undefined,1,338/1280,2/1280)
    }
  }
  const dispose=signs.finish(group)
  return ()=>{dispose();map.dispose()}
}

/** The tunnel of the escalators is made of so many pieces, and every other one has a lit poster on both sides. */
const PIECES=Math.ceil(centralBankRun/1.1)
const lit=(i:number)=>i%2===1&&i>1&&i<PIECES-2
const shafts=new Map<number,Shaft>()
/** What the steel and the lacquer mirror: the walls with their posters and the two rows of lamps between the ribs. */
const shaftOf=(clear:number)=>{
  let shaft=shafts.get(clear)
  if(!shaft){
    const long=centralBankRun/PIECES*Math.hypot(1,rise/(centralBankRun-2*landing(centralBankRun)-transition(centralBankRun)))
    shafts.set(clear,shaft={half:3.64,clear,out:.853,wide:.107,every:long,gap:.09,panel:long})
  }
  return shaft
}
/** The light of the posters on what lies beside them. */
const posterGlow=(x:number,strength=.75,reach=.52)=>{
  const i=Math.floor(x*PIECES/centralBankRun)
  return 1+strength*[i-1,i,i+1].reduce((sum,k)=>sum+(lit(k)?Math.exp(-(((x*PIECES/centralBankRun-k-.5)/reach)**2)):0),0)
}

export function createMappedCentralBank(quality:'light'|'high',enclosed=false,streetSides?:ReadonlySet<CompassSide>,openNorthBalcony=false,upperBacking=true){
  const through=openNorthBalcony&&!!streetSides?.has('A')&&streetSides.has('B')
  const group=new Group(),bank=createEscalator({run:centralBankRun,rise,width,quality,lanes:4,skirt:'metal',edges:false,glow:enclosed?posterGlow:undefined,shaft:enclosed?shaftOf(tunnelRoof(through)):undefined})
  group.name='Rautatientori · mapped main escalators'
  bank.group.position.set(...centralBankFoot)
  bank.group.rotation.y=Math.atan2(-tz,tx)
  group.add(bank.group)
  // This number picks other posters than the halls at the two ends of the escalators.
  const geometry=new Batch(centralBankWorld),posters=adverts(centralBankWorld,'1000112')
  const end=centralBankRun
  const access=through?createCompassLifts((s,d)=>centralBankWorld([end+s,rise,d])):undefined
  const openings=through?deepCars.map(({cx,cz})=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
    centralBankLocal([cx+.90*u,centralBankHead[1],cz+1.07*v]))):[]
  const lifts=through?deepCars.map(({cx,cz,upperSide})=>createLiftCar({
    cx,cz,upperSide,depth:1.07,width:.89,door:.58,levels:[centralBankHead[1],centralBankFoot[1]],
    travel:15,name:'Kompassitaso · Laituritaso',cab:'Rautatientori · Hissi',
    destinations:['Kompassitaso · Kompassplanet','Laituritaso · Plattformar']
  })):[]
  // Outer lip geometry and the after-probe enclosure must agree on the
  // exact same openings. No new panels close the active A or B mouths.
  const hallDoor=(side:number)=>side<0&&streetSides?.has('A')?[29.6,openNorthBalcony?38.94:34.3] as const:
    side>0&&streetSides?.has('B')?[28,32.4] as const:undefined
  const apron=enclosed?-1.61:-5,y=enclosed?.008:0
  geometry.quad([apron,y,-side],[.02,y,-side],[.02,y,side],[apron,y,side],enclosed?0x8f9190:0xa7a4a0,enclosed?[.95,.62,.62,.95]:undefined)
  if(enclosed)for(let i=0;i<24;i++){
    const a=apron+i*.066
    geometry.quad([a,y+.003,-side],[a+.013,y+.003,-side],[a+.013,y+.003,side],[a,y+.003,side],0x666465)
  }
  const apronEnd=enclosed?end+.005:end+5
  geometry.quad([end-.02,rise,-side],[apronEnd,rise,-side],[apronEnd,rise,side],[end-.02,rise,side],0xa7a4a0)
  // The lower and upper aprons of the mapped square-side stair belong to
  // this very scene. Keep the far upper edge a physical barrier until it
  // has an actual onward passage.
  const squareStair=enclosed&&!streetSides?createSquareStair():undefined
  if(squareStair)group.add(squareStair.group)
  const sideBanks=streetSides?Array.from(streetSides,side=>createCompassSideBank(side,quality)):[]
  if(sideBanks.length)group.add(...sideBanks.map(b=>b.group))
  let disposeBanner:(()=>void)|undefined
  if(enclosed){
    const skin=0x5c514b,dark=0x302d31
    const n=PIECES,clear=tunnelRoof(through),steepness=rise/(end-2*landing(end)-transition(end)),tilt=Math.hypot(1,steepness)
    // Photographs show panels of a blue black lacquer and bare steel between the lanes.
    const lacquer=mirrors?new SteelSheets(shaftMaterial(shaftOf(clear),'wall')):undefined,decks=mirrors?new SteelSheets(shaftMaterial(shaftOf(clear),'steel')):undefined
    const navy=new Color(0x14171c)
    decks?.sheet([[apron,.013,-side],[.02,.013,-side],[.02,.013,side],[apron,.013,side]],apron,.02,.013,.013,[.42,.42])
    for(let i=0;i<n;i++){
      const a=i*end/n,b=(i+1)*end/n
      const u=escalatorHeight(a,end,rise),v=escalatorHeight(b,end,rise)
      const panel=lit(i)
      for(const k of [-1,1]){
        const d=k*3.65
        const pane=(x:number,y:number,h:number,inset:number):Point=>[x,y+h,d-k*inset]
        const strip=(lo:number,hi:number,inset:number,tone:number,l:number,t:number)=>{
          geometry.quad(pane(a,u,lo,inset),pane(b,v,lo,inset),pane(b,v,hi,inset),pane(a,u,hi,inset),tone,[l,l,t,t])
        }
        const foot=.59,knee=1.05
        strip(foot,clear,0,skin,knee,1.7)
        // Under the lamps the wall is brightest at its top, and beside each poster it takes some of its light.
        const cuts=[foot,.91,1.5,2.15,2.64,2.94],fall=(h:number)=>1.55+.75*((h-.59)/2.35)**2
        const beside=(x:number,h:number)=>fall(h)+(posterGlow(x,5.5,.66)-1)*Math.exp(-(((h-1.14)/.8)**2))
        for(let c=1;c<cuts.length;c++)for(let j=0;j<3;j++){
          const [l,h]=[cuts[c-1],cuts[c]],[from,to]=[a+(b-a)*j/3,a+(b-a)*(j+1)/3]
          const at=(x:number,h:number)=>pane(x,escalatorHeight(x,end,rise),h,.012)
          const light=[beside(from,l),beside(to,l),beside(to,h),beside(from,h)] as const
          if(lacquer)lacquer.sheet([at(from,l),at(to,l),at(to,h),at(from,h)],from*tilt,to*tilt,l,h,light,navy)
          else geometry.quad(at(from,l),at(to,l),at(to,h),at(from,h),0x352e33,[...light])
        }
        // Below the panels the wall takes what the posters throw down.
        for(let j=0;j<3;j++){
          const [from,to]=[a+(b-a)*j/3,a+(b-a)*(j+1)/3],down=(x:number)=>knee*posterGlow(x,1.6,.66)
          const at=(x:number,h:number)=>pane(x,escalatorHeight(x,end,rise),h,0)
          geometry.quad(at(from,-.55),at(to,-.55),at(to,foot),at(from,foot),skin,[.8,.8,down(to),down(from)])
        }
        strip(.91,.934,.017,0xafa197,.45,1.37)
        strip(2.64,2.93,.017,0x564f4b,.37,1.23)
        strip(clear-.23,clear-.17,.17,0xf5ebd6,.58,1.27)
        geometry.box(a+.04,u+.598,d-k*.019,.015,2.33,.02,0x625a55)
        if(panel){
          const x=(a+b)/2,y=(u+v)/2
          geometry.box(x,y+1.09,d-k*.035,.84,1.26,.051,0x15151b)
          geometry.box(x,y+1.12,d-k*.073,.79,1.19,.027,0x9c8b7b)
          posters.frame([x+k*.38,y+1.138,d-k*.105],[x-k*.38,y+1.138,d-k*.105],1.14)
          if(quality==='high')for(const h of [1.124,2.29])
            geometry.box(x,y+h,d-k*.096,.77,.023,.014,0x7d7772)
        }
      }
      if(i>1&&i<n-2)for(const z of [-1.8,0,1.8]){
        const cap=(x:number,t:number):Point=>[x,escalatorHeight(x,end,rise)+.918,z+t]
        if(decks)decks.sheet([cap(a,-.117),cap(b,-.117),cap(b,.117),cap(a,.117)],a*tilt,b*tilt,.918,.918,[.3,.3])
        else geometry.quad(cap(a,-.117),cap(b,-.117),cap(b,.117),cap(a,.117),0x43383c,panel?[.71,1.81,1.89,.59]:[1.82,.81,.62,1.82])
        if(panel&&!decks){
          const p=(j:number,t:number):Point=>{
            const q=j*Math.PI/6
            const [x,h,d]=cap((a+b)*.5+Math.cos(q)*t,Math.sin(q)*t)
            return [x,h+.003,d]
          }
          const tone=[0xc9dabe,0xe47e4c,0xcac9a0,0x97aabf][(i+3)/2%4]
          for(let j=0;j<12;j++){
            geometry.quad(p(j,.087),p(j+1,.087),p(j+1,.054),p(j,.054),tone)
          }
        }
      }
      // The ceiling shines beside its two rows of lamps and is darkest at the walls.
      const across=[3.65,2.7,1.9,1.4,1.12,.97,.853,.73,.58,.3,0].flatMap((d,i,all)=>i<all.length-1?[-d,d]:[0]).sort((l,r)=>l-r)
      const above=(d:number)=>1.35+2.4*Math.exp(-(((Math.abs(d)-.853)/.8)**2))+6*Math.exp(-Math.abs(Math.abs(d)-.853)/.2)
      for(let j=1;j<across.length;j++){
        const [l,r]=[across[j-1],across[j]]
        geometry.quad([a,u+clear,l],[b,v+clear,l],[b,v+clear,r],[a,u+clear,r],dark,[above(l),above(l),above(r),above(r)])
      }
      geometry.box(a+.052,u+clear-.105,0,.074,.109,7.3,0x47464a)
      for(const k of [-1,1]){
        const p=(x:number,y:number,d:number):Point=>[x,y+clear-.106,k*d]
        geometry.quad(p(a,u,.8),p(b,v,.8),p(b,v,.907),p(a,u,.907),0xfff3df)
      }
    }
    const releaseGlass=lobby(geometry,group),releaseLacquer=lacquer?.hang(bank.group),releaseDecks=decks?.hang(bank.group)
    for(const k of [-1,1]){
      geometry.box(centralBankBase/2,0,k*3.76,centralBankBase,4.19,.18,0x9a6b55)
      // Close the gap between the platform ceiling and the tunnel's roof.
      geometry.box(-.071,Math.min(3.375,clear-.03),k*1.83,.128,4.21-Math.min(3.375,clear-.03),3.66,0x343135)
      for(const lane of [.9,2.7]){
        const d=k*lane
        geometry.box(-.113,3.094,d,.161,.253,.57,0x1d1b1b)
        geometry.box(-.196,3.156,d,.021,.112,.12,k>0?0x54f5b5:0xf55144)
        for(const z of [-.173,.173])geometry.box(-.196,3.182,d+z,.021,.067,.067,k>0?0x93ffbc:0xf9896c)
      }
    }
    geometry.box(centralBankBase,0,0,.18,4.21,7.52,skin)
    const releaseSigns=centralSigns(group,geometry,through)
    disposeBanner=()=>{releaseGlass();releaseLacquer?.();releaseDecks?.();releaseSigns?.()}
    const floor=rise,back=end+eastCompassStart,edge=13.2,roof=through?kompassHeight:4.8
    // Portal spans are in the main bank coordinate frame. They only cut
    // above the upper gallery floor; the lower hall retains its perimeter.
    // K uses the measured upper corridor across the existing north wall.
    // Its footprint crosses the 19 cm wall from s≈34.4 to 38.83. Extend
    // only the top opening; the lower Compass boundary still stands.
    const shaft=(k:number)=>streetSides?(hallDoor(k)?[k<0?29.6:28,39.6]:undefined):
      k<0?[end-7.4,end+2.55]:undefined
    const highSide=8.05,oldOuter=11.72
    const stone=0x9c9b96, beam=0x80766b, lining=0x665d54, ceiling=0x413c3a
    const square=(a:number,b:number,l:number,r:number,y:number,color:number)=>
      geometry.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],color)
    // Leave the actual staircase opening in the west of Kompassitaso.
    // The lower concourse shares one continuous floor with both banks'
    // mouths. The street approaches are still closed in this fixture.
    const aisle=streetSides?kompassShopEdge:edge
    square(end+.005,end+compassLiftGap[1],-edge,edge,floor,stone)
    square(end+compassLiftGap[1],back,-aisle,aisle,floor,stone)
    const cap=escalatorHeight(end-9,end,rise)+clear-.02
    // Under the open hall, stop well below its floor or the top edge glints through.
    const west=through?3.3:roof
    geometry.box(end-9,cap,0,.17,floor+west-cap,7.41,lining)
    for(const k of [-1,1]){
      const [l,r]=k<0?[-edge,-3.7]:[3.7,edge]
      for(const [a,b,c,d] of kompassPanels([end-9,end+.005,l,r],openings)){
        const level=([s,,d]:Point):Point=>[s,floor,d]
        geometry.quad(level(a),level(b),level(c),level(d),stone)
      }
      geometry.box(end-4.5,floor,k*3.77,9,1.08,.14,0x444645)
      geometry.box(end-9,floor,k*8.46,.17,west,9.52,lining)
      if(through){
        const z=k*3.85
        brushedPanel(geometry,[end-8.91,floor,z],[end-.04,floor,z],3.18)
        geometry.box(end-4.47,floor+3.11,z+k*.034,8.88,.036,.047,0xe9eff5)
        if(k<0)brushedPanel(geometry,[end-.352,floor,-7.78],[end-.352,floor,-3.95],2.83)
        else brushedPanel(geometry,[end-8.50,floor,3.95],[end-8.50,floor,7.78],3.18)
      }
      const panel=(lo:number,hi:number,height:number)=>{
        if(hi<=lo)return
        const [l,h]=compassLiftGap.map(v=>end+v)
        if(through&&lo<h&&hi>l){
          if(lo<l)geometry.box((lo+l)/2,floor,k*edge,l-lo,height,.19,lining)
          if(hi>h)geometry.box((hi+h)/2,floor,k*edge,hi-h,height,.19,lining)
          const a=Math.max(lo,l),b=Math.min(hi,h)
          geometry.box((a+b)/2,floor+2.86,k*edge,b-a,height-2.86,.19,lining)
        }else geometry.box((lo+hi)/2,floor,k*edge,hi-lo,height,.19,lining)
      }
      const wall=(lo:number,hi:number,height:number)=>{
        if(streetSides)for(const shop of kompassFronts){
          const a=end+shop.start,b=end+shop.end
          if(shop.side!==k||a>=hi||b<=lo)continue
          panel(lo,a,height)
          lo=b
        }
        panel(lo,hi,height)
      }
      const door=hallDoor(k),well=shaft(k)
      if(door){
        const [l,h]=door
        // The open hall and the balconies continue above the lower walls.
        wall(end-9,l,through?3.38:roof)
        wall(h,back,through?3.38:roof)
        wall(Math.max(l,end-9),h,3.39)
      }else wall(end-9,back,4.71)
      const slab=(lo:number,hi:number)=>{
        if(hi>lo){
          if(through)geometry.box((lo+hi)/2,floor+2.64,k*(galleryEdge+edge)/2,hi-lo,.748,edge-galleryEdge,0x64493c)
          else geometry.box((lo+hi)/2,floor+3.38,k*10.86,hi-lo,.34,4.41,beam)
        }
      }
      if(well){
        slab(end-8.8,well[0])
        slab(well[1],through?back:end+12)
        // The small legacy fixture had a fixed rim. The two surveyed
        // landings instead carry the upper floor in their own mesh.
        if(!streetSides)geometry.box((well[0]+well[1])/2,floor+3.38,-12.36,well[1]-well[0],.34,1.28,beam)
      }else slab(end-8.8,end+12)
      if(through)continue
      geometry.box(end+1.6,floor+3.63,k*8.65,20.8,.065,.09,0x3e4543)
      for(let u=end-7.9;u<end+11.5;u+=2.08){
        geometry.box(u,floor+3.68,k*8.65,.05,1.03,.06,0x737973)
        geometry.box(u,floor+3.23,k*8.8,.92,.07,.29,0xfff0cc)
      }
    }
    if(through){
      const glass=new Batch(centralBankWorld)
      for(const k of [-1,1]){
        const d=k*galleryEdge
        geometry.box(back,floor+6.07,k*(edge+eastCompassHalf)/2,.23,.54,edge-eastCompassHalf,beam)
        for(let i=0;i<17;i++){
          const a=end+3.36+(eastCompassStart-3.36)*i/17
          geometry.box(a,floor+2.67,d-k*.038,.016,.69,.012,0x514139)
          if(i%4!==0)for(let j=0;j<5;j++)
            geometry.box(a+.47,floor+3.10+j*.023,d-k*.041,.904,.019,.016,0x403533)
        }
        const u=end-.34
        geometry.box(u,floor+2.81,k*6.11,.16,.59,4.52,0x89695b)
        for(let i=0;i<3;i++){
          const s=k<0?end-.09:end-.53-i*.96,z=k<0?-4.46-i*.975:7.99
          const box=(y:number,v:number,w:number,h:number,t:number,c:number)=>k<0?
            geometry.box(s+v,floor+y,z,t,h,w,c):geometry.box(s,floor+y,z-v,w,h,t,c)
          box(0,0,.81,1.93,.48,0x58728a)
          box(.12,.254,.75,1.69,.06,0x2d87bf)
          box(.62,.284,.66,1.04,.042,0x264f74)
          box(1.12,.31,.43,.36,.038,0xa6dbed)
          for(const y of [1.18,1.22,1.32])box(y,.334,.31,.012,.014,0x377ca1)
          box(.86,.321,.31,.045,.02,0x16171f)
          box(.16,.29,.61,.32,.021,0xd1d3d5)
          box(.29,.305,.36,.08,.019,0x2a7196)
        }
      }
      const releaseDeck=westOverlook(group,geometry,glass)
      const release=glass.finish(group,.19),previous=disposeBanner
      disposeBanner=()=>{releaseDeck();release();previous?.()}
      kompassRoof(geometry,end,floor,quality==='high')
      const mesh=typeof document==='undefined'?undefined:batchArtwork(128,128,c=>{
        c.fillStyle='#24252a';c.fillRect(0,0,128,128)
        c.fillStyle='#535457'
        for(let i=0;i<128;i+=8){c.fillRect(i,0,1,128);c.fillRect(0,i,128,1)}
      })
      const grid=new Batch(centralBankWorld,mesh),h=floor+kompassMesh
      grid.quad([end-9,h,-edge],[back,h,-edge],[back,h,edge],[end-9,h,edge],0xffffff,undefined,29,26.4)
      const removeGrid=grid.finish(group),rail=disposeBanner
      disposeBanner=()=>{removeGrid();mesh?.dispose();rail()}
    }else{
      const cuts=[...new Set([end-9,back,...[-1,1].flatMap(k=>[...shaft(k)??[],...hallDoor(k)??[]])
        .filter(s=>s>end-9&&s<back)])].sort((a,b)=>a-b)
      const raised=(s:number,d:number)=>{
        const well=shaft(Math.sign(d)),door=hallDoor(Math.sign(d))
        return Math.abs(d)>highSide&&(
          !!door&&s>=door[0]-.09&&s<=door[1]+.09||
          !!well&&s>=well[0]-.09&&s<=well[1]+.09&&(!!streetSides||Math.abs(d)<oldOuter+.09))
      }
      const bands=streetSides?[-edge,-highSide,highSide,edge]:[-edge,-oldOuter,-highSide,highSide,edge]
      for(let n=1;n<cuts.length;n++)for(let v=1;v<bands.length;v++){
        const a=cuts[n-1],b=cuts[n],l=bands[v-1],r=bands[v]
        square(a,b,l,r,floor+(raised((a+b)/2,(l+r)/2)?6.6:4.8),ceiling)
      }
      for(let d=-12.6;d<13;d+=1.05)
        for(let n=1;n<cuts.length;n++){
          const a=cuts[n-1],b=cuts[n]
          if(!raised((a+b)/2,d))geometry.box((a+b)/2,floor+4.52,d,b-a,.29,.17,beam)
        }
      for(let u=end-8;u<back;u+=1.11)for(let v=1;v<bands.length;v++){
        const l=bands[v-1],r=bands[v]
        if(!raised(u,(l+r)/2))geometry.box(u,floor+4.52,(l+r)/2,.17,.29,r-l,beam)
      }
    }
    if(!streetSides)geometry.box(end+1.65,floor+3.4,-9.95,.18,2.44,3.55,0x615f5a)
    if(streetSides){
      for(const k of [-1,1]){
        if(through&&k>0)geometry.box(end-8.74,floor,k*5.87,.46,3.38,3.87,0x776659)
        else geometry.box(end-4.62,floor,k*5.87,8.52,3.38,3.87,0x776659)
        if(!through)geometry.box(end-4.62,floor+3.38,k*6.28,8.52,.23,4.58,0xb4a597)
        for(let i=0;!through&&i<13;i++)geometry.box(end-.335,floor+.07,k*(4.15+i*.286),.07,3.28,.19,0xa48a71)
        for(let i=0;!through&&i<5;i++){
          const d=k*(4.27+i*.81)
          geometry.box(end-.26,floor+3.68,d,.055,.95,.056,0x949c9d)
          geometry.box(end-.26,floor+4.57,d,.074,.065,.83,0x41494b)
        }
        if(!through)for(const z of [4.51,7.36]){
          const ring=(i:number,r:number,y:number):Point=>[end+.68+r*Math.sin(i*Math.PI/12),floor+y,k*z+r*Math.cos(i*Math.PI/12)]
          for(let i=0;i<24;i++){
            const light=(v:number)=>.57+.56*Math.sin((v+5)*Math.PI/12)**2
            const l=light(i),h=light(i+1)
            for(const [a,b,r,tone] of [[0,.21,.46,0xaca59d],[.21,roof-.18,.44,0xada296],[.86,.905,.50,0x766f64],[.96,1.005,.50,0xb5b2ab]]){
              geometry.quad(ring(i,r,a),ring(i+1,r,a),ring(i+1,r,b),ring(i,r,b),tone,[.86*l,.86*h,h,l])
            }
          }
        }
      }
    }else{
      for(const u of [end+.9,end+8.9])for(const d of [-5.7,5.7])
        geometry.box(u,floor,d,.7,4.53,.76,0xb0a99b)
    }
    if(through){
      geometry.box(back,floor,-(edge+eastCompassHalf)/2,.19,3.39,edge-eastCompassHalf,lining)
      geometry.box(back,floor,(edge+retailEdge)/2,.19,3.39,edge-retailEdge,lining)
      geometry.box(back,floor+retailLintel,(retailEdge+eastCompassHalf)/2,.19,3.39-retailLintel,retailEdge-eastCompassHalf,lining)
      const signs=concourseSigns(geometry,'Rautatientori','Järnvägstorget')
      signs.face([end-.345,-5.43],[-1,0],floor+2.13,2.78,.35,'tickets')
      signs.face([end-1.49,7.769],[0,1],floor+2.13,2.74,.35,'tickets')
      geometry.box(end-1.49,floor+2.095,7.84,2.82,.42,.13,0x363740)
      for(const u of [end-.45,end-2.53])geometry.box(u,floor+2.5,7.84,.041,.65,.041,0x96948f)
      for(const k of [-1,1]){
        signs.hanging([end+1.47,k*7.24],[-1,0],floor,2.66,
          k>0?'lift':['A','Asema-aukio','Stationsplatsen','→'],'platform',kompassMesh)
      }
      const localSigns=new Group()
      localSigns.position.set(...centralBankFoot)
      localSigns.rotation.y=Math.atan2(-tz,tx)
      group.add(localSigns)
      const disposeSigns=signs.finish(localSigns),banner=disposeBanner
      disposeBanner=()=>{disposeSigns();banner?.()}
    }else geometry.box(back,floor,0,.19,4.8,26.45,lining)
    const su=end+7.61,cv=0
    for(let i=0;!streetSides&&i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8
      const p=(a:number,r:number):Point=>[su+r*Math.cos(a),floor+.004,cv+r*Math.sin(a)]
      const inner=p(a,0),tip=p(a,i%2?2.45:3.85),tipB=p(b,2.38)
      geometry.quad(inner,tip,tipB,p(b,.015),i%2?0x686665:0x525253)
    }
    const readers=streetSides?readerOffsets:[-2.24,2.24]
    for(const d of readers){
      const x=end+(streetSides?1.86:2.45)
      if(through){
        geometry.box(x-.77,floor+.19,d,1.42,.022,.041,0xc0c0b9)
        geometry.box(x-.77,floor+.83,d,1.42,.048,.045,0x929698)
        geometry.box(x-1.47,floor,d,.047,.87,.047,0xb3b4b2)
        geometry.box(x-1.47,floor+.87,d,.055,.17,.052,0xb4b5af)
        geometry.box(x-1.47,floor+.946,d,.075,.05,.074,0xd14924)
        geometry.box(x-.156,floor+1.158,d,.023,.15,.167,0x184665)
        geometry.box(x-.169,floor+1.175,d,.017,.114,.139,0x80cff3)
      }
      geometry.box(x,floor,d,.17,1.01,.15,0x737b81)
      geometry.box(x,floor+.01,d,.28,.036,.26,0x30353b)
      geometry.box(x,floor+.97,d,.26,.38,.246,0x245577)
      geometry.box(x+.136,floor+1.16,d,.02,.143,.186,0x93d4ee)
      geometry.box(x+.153,floor+1.02,d,.015,.117,.17,0x132c38)
      geometry.box(x+.159,floor+1.30,d,.015,.018,.158,0x6fff9b)
    }
  }
  const disposeAprons=geometry.finish(group)
  const shops=streetSides&&shopRooms(centralBankHead[1],3.38,quality==='high',2.18,0x353435)
  const frames=new Batch(p=>p)
  if(shops)for(const room of compassRooms(centralBankWorld,end))shops.add(room)
  const panes=shops?.solid(frames,group),fittings=shops&&frames.finish(group)
  const probe=eastMeshProbe(group),disposePosters=complete(posters.finishing(group))
  const rooms=shops?.finish(group)
  if(access)group.add(access.group)
  if(lifts.length){
    const cladding=new Batch(p=>p),signs=concourseSigns(cladding,'Rautatientori','Järnvägstorget')
    for(const {cx,cz,upperSide} of deepCars){
      const x=cx+1.004
      for(const [y,k,h] of [[centralBankFoot[1],-upperSide,4.14],[centralBankHead[1],upperSide,3.37]]){
        const back=cz-k*1.12
        for(const u of [cx-1.004,x])brushedPanel(cladding,[u,y,cz-1.155],[u,y,cz+1.155],h)
        brushedPanel(cladding,[cx-1.004,y,back],[x,y,back],h)
        brushedPanel(cladding,[cx-1.004,y+2.74,cz+1.158*k],[x,y+2.74,cz+1.158*k],h-2.74)
        signs.face([cx,cz+1.221*k],[0,-k],y+2.336,1.27,.342,'lift')
        cladding.box(cx,y+2.318,cz+1.2*k,1.33,.385,.026,0x272b31)
        cladding.box(cx,y+2.746,cz+1.44*k,2.062,.062,.64,0x8e8b87)
        cladding.box(cx,y+2.806,cz+1.742*k,2.077,.018,.036,0xe2dbce)
        for(const side of [-1,1]){
          cladding.box(cx+side*.964,y+.11,cz+1.10*k,.108,2.63,.068,0x9b9794)
          cladding.box(cx+side*.996,y+.135,cz+1.138*k,.029,2.56,.022,0xdedbd4)
        }
        cladding.box(cx,y+.012,cz+1.25*k,1.23,.014,.19,0xadada5)
      }
    }
    const finish=cladding.finish(group),labels=signs.finish(group),previous=disposeBanner
    disposeBanner=()=>{finish();labels();previous?.()}
  }
  for(const lift of lifts)group.add(lift.group)
  const finish=streetSides&&createKompassFinish(centralBankWorld,{end,floor:rise,quality,through,openings})
  if(finish)group.add(finish.group)
  const backing=upperBacking&&enclosed&&streetSides?.has('A')&&streetSides.has('B')&&
    createKompassUpperBacking(centralBankWorld,{end,floor:rise,half:13.2,open:hallDoor,balconies:through})
  if(backing)group.add(backing.group)
  // The rails beside the readers are hip high. The body rays pass over the lower tube and around the sign.
  function intoRail(from:Point,to:Point){
    const [s,y,d]=centralBankLocal(to),[start,,old]=centralBankLocal(from)
    const beside=(s:number)=>s>end+.18&&s<end+2
    // Somebody who stands there already can still walk away from it.
    return through&&beside(s)&&Math.abs(y-rise)<.5&&readerOffsets.some(rail=>(d-rail)*(old-rail)<0||
      Math.abs(d-rail)<.24&&(!beside(start)||Math.abs(d-rail)<Math.abs(old-rail)))
  }
  const contact:StationContact={
    floor(from,x,z){
      const [s,,d]=centralBankLocal([x,from[1],z])
      const [,,old]=centralBankLocal(from)
      const lane=(v:number)=>Math.min(3,Math.max(0,Math.floor((v+side)/1.8)))
      if(s>0&&s<end&&Math.abs(d)<3.66&&from[1]<centralBankHead[1]+.21){
        const y=centralBankFoot[1]+escalatorHeight(s,end,rise)
        const inside=Math.abs(d-(lane(d)-1.5)*1.8)<=.48
        if(!inside||Math.abs(y-from[1])>.20)return
        // Adjacent lanes cannot be crossed through a divider.
        if(lane(d)!==lane(old)&&Math.abs(old)<side)return
        return y
      }
      for(const b of sideBanks){
        const p:Point=[x,from[1],z],[s,,d]=b.frame.local(p)
        // The combs meet the shared hall floor and must use its wider
        // support samples. Only the inclined moving lane owns a slope.
        if(s>0&&s<b.frame.run&&Math.abs(d)<1.82&&b.frame.contains(p))return b.contact.floor(from,x,z)
      }
      if(squareStair){
        const y=squareStair.contact.floor(from,x,z)
        if(y!==undefined)return y
        const [u,h,v]=squareStairLocal([x,from[1],z])
        // No gallery/slab fallback can catch a walker inside the shaft.
        if(u>0&&u<squareStairRun&&h>.24&&Math.abs(v)<1.44)return
      }
      if(through&&s>=end+compassLiftGap[0]+.2&&s<=end+compassLiftGap[1]-.2&&Math.abs(d)>=12.91&&Math.abs(d)<=13.2&&
          Math.abs(from[1]-centralBankHead[1])<.15)return centralBankHead[1]
      if(through&&deepCars.some(({cx,cz,upperSide})=>Math.abs(z-cz+upperSide*1.17)<.1&&Math.abs(x-cx)<.89)&&Math.abs(from[1]-centralBankFoot[1])<.15)return centralBankFoot[1]
      if(through&&s>=end+eastCompassStart-.25&&s<=end+eastCompassStart&&d>-eastCompassHalf+.22&&d<retailEdge-.22&&Math.abs(from[1]-centralBankHead[1])<.2)
        return centralBankHead[1]
      const y=probe.contact(from,x,z,through?westHallSupport:undefined)
      // The lower hall's wall tops lie within a step below the open floor.
      return through&&y!==undefined&&y<hallLevel?westHallSupport(from,x,z)??y:y
    },
    obstructed(from,to){return sideBanks.some(b=>b.contact.obstructed(from,to))||intoRail(from,to)||probe.body(from,to,false)},
    carry(p){
      for(const b of sideBanks){const carry=b.contact.carry?.(p);if(carry)return carry}
      const [s,,d]=centralBankLocal(p)
      if(s<=.55||s>=end-.55||Math.abs(d)>=side||p[1]>centralBankHead[1]+.21)return
      const speed=escalatorSpeed(end,rise)*(d<0?-1:1)
      return {x:tx*speed,z:tz*speed}
    },
  }
  const combined=lifts.reduce((walk,lift)=>joinStationContact({
    ...lift.contact,
    obstructed:(from,to)=>Math.min(from[1],to[1])<centralBankHead[1]+3.19&&lift.contact.obstructed(from,to),
  },walk),contact)
  return {group,through,contact:access?joinStationContact(access.contact,combined):combined,renderedFloor:probe.renderedFloor,update(time:number){access?.update();for(const lift of lifts)lift.update();bank.update(time);for(const b of sideBanks)b.update(time);group.updateMatrixWorld(true)},
    dispose(){access?.dispose();for(const lift of lifts)lift.dispose();if(backing)backing.dispose();if(finish)finish.dispose();rooms?.();panes?.();fittings?.();disposeAprons();disposePosters();disposeBanner?.();squareStair?.dispose();for(const b of sideBanks)b.dispose();bank.dispose();group.removeFromParent();group.clear()}}
}
