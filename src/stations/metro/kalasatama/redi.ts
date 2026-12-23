import {type Steps} from '../../../core/works.js'
import {signPanels} from '../../parts/platforms/finishes.js'
import {fitText,signSymbol} from '../../parts/platforms/wayfinding.js'
import type {SignSymbol} from '../../parts/platforms/symbols.js'
import {stationInterior} from '../../parts/access/street-portal.js'
import {Group} from 'three'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,section,type Plan} from '../../parts/access/passage.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {upper,shops,street,southStreet,rediTransfers,transferFloor,shopDisplays} from './transfer.js'

const firstComb=47.75,secondComb=49.35
const banks=[
  {z:-3.86,edge:-5.47,side:1,letter:'D',lift:'C',wall:-9.24},
  {z:-24.2,edge:-22.55,side:-1,letter:'C',lift:'D',wall:-29.74},
] as const
const half=1.48,skoneEdge=banks[1].z-half,skoneFront=banks[1].wall
const black=0x20272d,metal=0xa7b0b1,glass=0x80a6ae,white=0xf9f6ec
const within=(x:number,l:number,r:number)=>x>=l&&x<=r
const cabin=([x,y,z]:Point):Point=>[-z,y,x]
const grade=(v:number)=>3.741+.229*Math.max(0,Math.min(1,(-v-19)/5))

const guides=[
  ['to21','↑','21   Keskusta','Itäväylä   /   Centrum','bus'],
  ['to22','↑','22   Itään','Itäväylä   /   Österut','bus'],
  ['right22','→','22   Itään','Itäväylä   /   Österut','bus'],
  ['left22','←','22   Itään','Itäväylä   /   Österut','bus'],
  ['toMetro','↑','Metro   C   D','Kalasatama   Fiskehamnen','M'],
  ['rightMetro','→','Metro   C   D','Kalasatama   Fiskehamnen','M'],
  ['leftMetro','←','Metro   C   D','Kalasatama   Fiskehamnen','M'],
  ['leftStreet','←','Kalasatamankatu','Fiskehamnsgatan',null],
  ['rightStreet','→','Kalasatamankatu','Fiskehamnsgatan',null],
  ['leftWest','←','2   Keskusta','Centrum   /   Hissi D','M'],
  ['rightEast','→','1   Itään','Österut   /   Hissi C   /   21','M'],
  ['street','↑','Kalasatamankatu','Fiskehamnsgatan',null],
  ['toDlift','↑','D   Metro länteen','Hiss D   /   Västerut','lift'],
  ['toClift','←','C   Metro itään','Hiss C   /   Österut   /   21','lift'],
  ['rightClift','→','C   Metro itään','Hiss C   /   Österut   /   21','lift'],
  ['rightDlift','→','D   Metro länteen','Hiss D   /   Västerut','lift'],
  ['south','↑','3   Itäväylä   22','2   Metro   C / D','lift'],
] as const
export type Plate=typeof guides[number][0]|'ramp'|'down'|'routes'|'reverse'|'upC'|'upD'|'toC'|'toD'|
  'floor'|'directory'|'gallery'|'liftC'|'liftD'|'badgeD'|'badgeC'|'levels'|'skone'|'stadi'|'b'|'cd'|'metro'|
  'info'|'liftA'|'bay21'|'bay22'|'lines21'|'lines22'

function retail(c:CanvasRenderingContext2D,plate:Plate,h:number){
  const cream='#fff7e2',night='#151822',gold='#ffb442'
  function rect(x:number,y:number,w:number,d:number,t:string){
    c.fillStyle=t
    c.fillRect(x,y,w,d)
  }
  function text(s:string,x:number,y:number,size:number,width:number,color=cream,weight=650){
    c.fillStyle=color
    c.font=weight+' '+size+'px Manrope,Arial,sans-serif'
    fitText(c,s,x,y,width)
  }
  c.textBaseline='middle'
  c.textAlign='left'
  rect(0,0,1024,h,night)
  if(plate==='bay21'||plate==='bay22'){
    const north=plate==='bay21'
    rect(0,0,1024,h,'#007ac9')
    text(north?'21':'22',32,h/2,222,251)
    text('Kalasatama (M)',326,h*.24,82,658)
    text('Fiskehamnen (M)',326,h*.51,64,658,cream,450)
    text(north?'Keskusta  /  Centrum':'Itään  /  Österut',326,h*.79,55,651,'#f9d993')
    return
  }
  if(plate==='lines21'||plate==='lines22'){
    const north=plate==='lines21'
    rect(0,0,1024,h,'#eaf1f2')
    const buses=[
      ['59',north?'Malminkartano':'Herttoniemi',north?'Malmgård':'Hertonäs'],
      ['500',north?'Munkkivuori':'Itäkeskus',north?'Munkshöjden':'Östra centrum'],
      ['510',north?'Kivenlahti':'Herttoniemi',north?'Stensvik':'Hertonäs'],
    ]
    for(const [j,[line,fi,sv]] of buses.entries()){
      const v=h*(j+.5)/3
      rect(8,v-48,179,96,j?'#ee5b20':'#007ac9')
      text(line,32,v,76,139)
      text(fi,212,v,61,408,'#0e4362')
      text(sv,647,v,49,351,'#215570',450)
    }
    return
  }
  function symbols(x:number,size:number,...icons:SignSymbol[]){
    for(const icon of icons){
      signSymbol(c,icon,x,(h-size)/2,size)
      x+=size+size*.06
    }
    return x+size*.12
  }
  const guide=guides.find(([id])=>id===plate)
  if(guide){
    const [,arrow,label,detail,icon]=guide
    const x=symbols(h*.09,h*.77,arrow,...(icon?[icon]:[]))
    if(h<90)text(label+'    /    '+detail,x,h*.5,h*.65,1004-x)
    else{
      text(label,x,h*.32,h*.44,1004-x)
      text(detail,x,h*.735,h*.32,1004-x,cream,450)
    }
    return
  }
  c.textAlign='center'
  if(plate==='info'){
    rect(0,0,1024,h,'#e1e8e8')
    rect(0,0,1024,h*.196,'#007ac9')
    text('Metro',512,h*.097,245,902)
    signSymbol(c,'M',162,h*.266,700)
    text('Kalasatama',512,h*.73,191,910,night)
    text('Fiskehamnen',512,h*.858,176,904,night,450)
    return
  }
  if(plate==='gallery'){
    rect(0,0,1024,h,'#e6dcc0')
    rect(0,h*.66,1024,h*.34,'#72b3bd')
    for(let j=0;j<27;j++){
      const height=(12+(j*73)%118)*h/320,x=j*40
      rect(x,h*.66-height,42,height,['#9e5041','#d98349','#3b6b78','#f2d89c'][j%4])
      for(let k=1;k<height/26;k++)rect(x+5,h*.66-15-k*26,27,13,'#162b40')
    }
    rect(643,0,278,h,'#12263cef')
    text('REDI',782,h*.82,113,237,gold)
    return
  }
  if(plate==='directory'){
    rect(0,0,1024,h,'#292a30')
    c.textAlign='left'
    text('REDI',35,h*.17,134,281,gold)
    for(const [j,label] of ['3   Metro    /    Sköne    /    Stadi','2   Liikkeet    /    Shops','1   Hermannin rantatie'].entries()){
      rect(350,12+j*h/3,654,3,'#696b6b')
      text(label,360,(j+.51)*h/3,65,638)
    }
    return
  }
  if(plate==='floor'){
    text('R E D I',512,h/2,356,932,gold,800)
    return
  }
  if(plate==='levels'){
    rect(404,h*.1,216,h*.8,'#ffffff')
    for(const i of [1,2,3])text(String(i),512+(i-2)*302,h*.51,h*.64,208,i===2?night:cream)
    return
  }
  if(plate==='badgeD'||plate==='badgeC'){
    rect(0,0,1024,h,plate==='badgeC'?'#eb7700':'#00a4c7')
    text(plate.slice(-1),512,h*.505,h*.8,830,'#ffffff')
    return
  }
  if(plate==='liftC'||plate==='liftD'||plate==='liftA'){
    rect(0,0,h,h,plate==='liftC'?'#eb7700':plate==='liftA'?'#78228e':'#198557')
    text(plate.slice(-1),h/2,h*.506,h*.8,h*.87)
    const x=(1024+h)/2
    text('Hissi   /   Hiss',x,h*.29,h*.38,963-h)
    text(plate==='liftA'?'3    Bussi 22':plate==='liftC'?'3    Metro  1   /   21':'3    Metro  2',x,h*.726,h*.32,974-h,gold)
    return
  }
  if(plate==='skone'||plate==='stadi'){
    const north=plate==='skone',wide=h<180
    text(north?'S K Ö N E':'S T A D I',wide?190:512,wide?h/2:h*.29,h*.51,wide?329:902)
    text(north?'C   2    Keskusta   /   Centrum':'D   1    Itään   /   Österut',wide?698:512,wide?h/2:h*.74,h*.4,wide?597:955,gold)
    return
  }
  if(plate==='b'||plate==='cd'||plate==='metro'){
    rect(0,0,1024,h,cream)
    signSymbol(c,plate==='metro'?'←':'↑',0,0,h)
    text(plate==='cd'?'REDI   Sköne   /   Stadi':plate==='b'?'Hermannin rantatie':'Metroon    Till metron',
      (1024+h)/2,h/2,h*.62,964-h,night)
    return
  }
  c.textAlign='left'
  if(plate==='routes'||plate==='reverse'){
    for(const i of [0,1]){
      const start=(plate==='routes'?i:1-i)*512
      const x=symbols(start+11,h*.77,start?'→':'←','M')
      text(i?'1   Itään':'2   Keskusta',x,h*.31,h*.46,start+499-x)
      text(i?'Österut   /   Hissi C':'Centrum   /   Hissi D',x,h*.755,h*.336,start+499-x,cream,450)
    }
  }else if(plate==='upC'||plate==='upD'||plate==='toC'||plate==='toD'){
    const north=plate==='upC'||plate==='toC',up=plate==='upC'||plate==='upD'
    const x=symbols(14,h*.75,up?'↑':'→','escalator','M')
    text(north?'2    Keskusta':'1    Itään',x,h*.3,h*.48,1001-x)
    text(north?'Centrum    /    Sköne':'Österut    /    Stadi',x,h*.74,h*.36,1001-x,cream,450)
  }else{
    const landing=plate==='down'
    const x=symbols(12,h*.678,landing?'←':'↓','bus')
    text('22   Itään',x,h*.29,h*.4,437-x)
    text(landing?'Hissi A':'2. krs  /  A',x,h*.72,h*.33,437-x,cream,450)
    const exit=symbols(456,h*.678,'↓','escalator')
    text('Ulos    Exit',exit,h*.29,h*.4,1009-exit)
    text('Kalasatamankatu',exit,h*.72,h*.33,1009-exit,cream,450)
  }
}

export function createRediRoutes(quality:'high'|'light',defer:boolean,
  surfaces:()=>{tile:Batch;masonry:Batch;finishing:(host:Group)=>Steps<(()=>void)[]>}){
  const group=new Group()
  group.name='Kalasatama B · REDI Sköne C · Stadi D'
  group.position.set(1742,0,-1942)
  group.rotation.y=-Math.atan2(.222,.975)
  const flight=(x:number,end:number,z:number,y:number,to:number)=>{
    const axis:Plan=[Math.sign(end-x),0]
    return passage(section([x,z],axis,half),section([end,z],axis,half),y,to,{lanes:[-1,1],skirt:'glass'})
  }
  const ramps=banks.flatMap(({z})=>[flight(38,firstComb,z,upper,shops),flight(secondComb,59,z,shops,street)])
  ramps.push(flight(114,123.75,41.5,upper,shops),flight(123.75,114,45,shops,southStreet))
  const escalatorAt=(p:Plan,y:number)=>ramps.find(r=>y>=r.y+r.rise-.18&&y<=r.y+.18&&inPassage(r,p))
  const cars=[...banks.map(({z,letter,lift})=>
    createLiftCar({cx:-z,cz:31.3,width:.92,depth:1,door:.61,levels:[upper,street],upperSide:1,
      travel:6,name:'REDI '+lift,cab:'Hissi · Hiss '+lift,
      intermediate:{y:shops,names:['Metro','street','shops']},
      destinations:['3  Metro '+letter,'1  Hermannin rantatie · Hermanstads strandväg']})),
    createLiftCar({cx:-43,cz:135.2,width:.92,depth:1,door:.61,levels:[upper,southStreet],
      upperSide:-1,sameSide:true,travel:6,name:'REDI A',cab:'Hissi · Hiss A',
      intermediate:{y:shops,names:['Itäväylä','Kalasatamankatu','Metro'],upperSide:true},
      destinations:['3  Itäväylä · 22','1  Kalasatamankatu · Fiskehamnsgatan']})]
  for(const car of cars){
    car.group.rotation.y=Math.PI/2
    group.add(car.group)
  }
  const interior=stationInterior([1742,0,-1942],defer,function*(host){
    const gallery=new Group()
    gallery.position.copy(group.position)
    gallery.rotation.copy(group.rotation)
    host.add(gallery)
    const moving=passageEscalators(gallery,ramps,quality)
    const {tile,masonry,finishing}=surfaces()
    const frees=yield* drawRedi(gallery,quality,tile,masonry)
    yield
    frees.push(...yield* finishing(host))
    return {update:moving.update,dispose(){moving.dispose();for(const f of frees)f()}}
  })
  function floor(p:Point){
    const [x,y,z]=p
    if(x<0){
      if(within(x,-34.58,-31.82)&&within(z,-24.92,-17.2)&&
        (z> -23.48||Math.abs(x+33.2)<.963)||within(x,-34.58,-28.19)&&within(z,-18.75,-15.95))return grade(z)
      return
    }
    const local=cabin(p)
    for(const car of cars){
      const h=car.contact.floor(local,local[0],local[2])
      if(h!==undefined)return h
    }
    const at:Plan=[x,z]
    const ramp=escalatorAt(at,y)
    if(ramp){
      if(Math.abs(ramp.start[1]-z)>half-.29)return
      return passageFloor(ramp,at)
    }
    const transfer=transferFloor(p)
    if(transfer!==undefined)return transfer
    if(Math.abs(y-shops)<.18){
      for(const {z:v,wall} of banks){
        const edge=v-half
        if(within(z,wall+.41,v+half-.255)&&within(x,23.25,30.05))return shops
        if(within(x,30.05,30.3)&&Math.abs(v-z)<.37)return shops
        if(within(z,wall+.41,edge-.26)&&within(x,30,secondComb-.27))return shops
        if(within(z,edge-.27,v+half-.255)&&within(x,firstComb,secondComb)){
          if(z<edge+.25&&!within(x,firstComb+.26,secondComb-.26))return
          return shops
        }
      }
    }
    if(Math.abs(y-upper)<.18){
      if(within(z,skoneFront+.43,skoneEdge+.26)&&within(x,32.78,58.67)){
        if(((x-34.66)/1.94)**2+((z-skoneFront-3.9)/3.65)**2>1&&x<34.66)return
        if(x>37.54){
          if(z>skoneEdge-.24||z>skoneEdge-.56&&[38.21,46.17,54.32].some(u=>Math.abs(x-u)<.36))return
        }
        if(x<33.71&&z>skoneEdge-.19)return
        return upper
      }
      for(const {z:v,side,edge} of banks){
        if(Math.abs(x-35)<1.08&&within((z-edge)*side,-1.62,1.28))return upper
        if(within(x,32.3,38)&&Math.abs(v-z)<half-.21){
          if(x<32.55&&Math.abs(v-z)>.38)return
          if(x>37.54&&Math.abs(v-z)>1.12)return
          if((z-v)*side>.98&&x<33.71)return
          if((z-v)*side< -.98&&within(x,36.47,37.38))return
          if((z-v)*side< -.91&&Math.abs(Math.abs(x-35)-1.34)<.32)return
          return upper
        }
      }
    }
    if(Math.abs(y-street)>.18)return
    if(x<23.53&&within(z,-24.99,-14.67))return
    if(within(x,59,59.37)&&within(z,-21.52,-11.3))return
    if(within(x,19.1,23.5)&&Math.abs(z+8.63)<(x<20.57?1.025:2.41))return street
    if(within(x,59,59.29)&&banks.some(b=>Math.abs(Math.abs(b.z-z)-1.394)<.29))return
    if(within(z,-27.97,-2.51)&&(within(x,23.21,30.05)||within(x,59,63.77)))return street
    if(within(x,29.9,59)&&(within(z,-11.06,-6.18)||within(z,-27.97,-26.23)))return street
    if(within(x,29.9,30.3)&&banks.some(b=>Math.abs(z-b.z)<.37))return street
  }
  return {group,interior,floor,
    blocked:(p:Point,q:Point)=>cars.some(c=>c.contact.obstructed(cabin(p),cabin(q))),
    carrying(p:Point){
      const at:Plan=[p[0],p[2]],ramp=escalatorAt(at,p[1])
      if(!ramp)return
      const d=passageCarry(ramp,at)
      if(!d)return
      const a=-group.rotation.y
      return {x:d.x*Math.cos(a)-d.z*Math.sin(a),z:d.x*Math.sin(a)+d.z*Math.cos(a)}
    },
    advance(p:Point,dt:number){
      const heights=cars.map(c=>c.contact.advanceSupport?.(cabin(p),dt))
      return heights.find(h=>h!==undefined)
    },
    interaction:(p:Point,apply?:boolean)=>cars.map(c=>c.contact.interaction?.(cabin(p),apply)).find(Boolean),
    canSave:(p:Point)=>cars.every(c=>c.contact.canSave?.(cabin(p))),
    update:interior.update,
    dispose(){interior.dispose();for(const car of cars)car.dispose();group.removeFromParent()},
  }
}

function* drawRedi(group:Group,quality:'high'|'light',tile:Batch,masonry:Batch){
  const art=new Batch(p=>p),windows=new Batch(p=>p)
  const signs=concourseSigns(art,'Kalasatama','Fiskehamnen')
  const box=art.box.bind(art)
  const showcase=shopDisplays(art,windows,quality)
  const panels=signPanels(retail),posters=signPanels(retail)
  function panel(x:number,y:number,z:number,dx:number,dz:number,h:number,plate:Plate){
    const sheet=plate==='info'||plate==='directory'||plate==='floor'?posters:panels
    sheet.face([x-dx/2,y,z-dz/2],[x+dx/2,y,z+dz/2],h,plate)
  }
  function boardAtLevel(x:number,y:number,z:number,width:number,front:Plate,ceiling=7.27){
    box(x,y,z,.156,.422,width,black)
    panel(x-.084,y+.022,z,0,width-.05,.372,front)
    if(y<shops)signs.face([x+.084,z],[-1,0],y+.022,width-.05,.372,
      ['C/D','Hermannin rantatie','Hermanstads strandväg','↑'])
    else signs.face([x+.084,z],[-1,0],y+.022,width-.05,.372,'lift')
    box(x,y-.009,z,.118,.016,width-.07,white)
    for(const d of [-1,1])box(x,y+.422,z+d*width*.38,.026,ceiling-y-.422,.026,black)
  }
  function inlay(a:number,b:number,z:number,y:number,across=false){
    for(const offset of [-.059,0,.059]){
      const v=z+offset
      const p=(u:number,w:number):Point=>across?[w,y+.008,u]:[u,y+.006,w]
      art.quad(p(a,v),p(b,v),p(b,v+.027),p(a,v+.027),0x928a79)
    }
  }
  function tiles(a:number,b:number,l:number,r:number,y:number,joined:'near'|'far'|'none'='none'){
    const n=Math.ceil((b-a)/1.52),w=(b-a)/n
    box((a+b)/2,y-.13,(l+r)/2,b-a,.125,r-l,0x787777)
    const shade=(x:number)=>.76+.095*Math.sin(1.7*x)+.08*Math.cos(.74*x)
    const steps=[l,l+.31,l+.35*(r-l),l+.65*(r-l),r-.31,r]
    for(let i=0;i<n;i++){
      const x=a+i*w
      for(let j=1;j<steps.length;j++){
        const z=steps[j-1],v=steps[j]
        const glow=(k:number)=>k===0&&joined!=='near'||k===5&&joined!=='far'?.43:
          k===1||k===4?1.08:.87+.19*Math.cos(k+x*.53)**4
        const f=glow(j-1),g=glow(j)
        tile.quad([x,y,z],[x+w,y,z],[x+w,y,v],[x,y,v],0xe8ddcf,
          [f*shade(x),f*shade(x+w),g*shade(x+w),g*shade(x)])
      }
    }
  }
  function ceiling(a:number,b:number,l:number,r:number,y:number,dark=false){
    const across=r-l>b-a,start=across?l:a,end=across?r:b
    const width=across?b-a:r-l,mid=across?(a+b)/2:(l+r)/2
    const n=Math.ceil((end-start)/6.7),w=(end-start)/n
    const p=(u:number,v:number,h:number):Point=>across?[mid+v,y-h,u]:[u,y-h,mid+v]
    const strip=(u:number,v:number,h:number,len:number,depth:number,colour:number)=>{
      art.quad(p(u,v,h),p(u+len,v,h),p(u+len,v+depth,h),p(u,v+depth,h),colour)
    }
    const finish=dark?0x343338:y===7.27?0xe0d6bb:0xe9e5db
    art.quad([a,y,l],[b,y,l],[b,y,r],[a,y,r],finish,[.63,.93,.69,.8])
    for(const side of [-1,1]){
      const v=side*(width/2-.16)
      strip(start,v-.08,.013,end-start,.16,black)
    }
    for(let i=0;i<n;i++){
      const u=start+i*w,d=(i%2?.39:-.39)*width
      if(!dark&&width>=3&&y!==7.27){
        art.quad(p(u+.25*w,d,.015),p(u+.69*w,-d,.015),p(u+.69*w+.084,-d,.015),p(u+.25*w+.084,d,.015),0x6a6865)
      }
      for(const side of [-1,1]){
        const v=side*width*.295,x=u+w*(side>0?.36:.68)
        strip(x-.105,v-.1,.029,.21,.2,black)
        strip(x-.073,v-.063,.034,.146,.126,0xfffcf4)
      }
    }
  }
  function screen(a:number,b:number,z:number,y:number,h:number){
    const n=Math.ceil((b-a)/1.45),w=(b-a)/n
    windows.quad([a,y,z],[b,y,z],[b,y+h,z],[a,y+h,z],glass)
    for(let i=0;i<=n;i++)box(a+i*w,y,z,.067,h,.116,black)
    for(const dy of [.04,1.08,h-.09])box((a+b)/2,y+dy,z,b-a,.075,.117,metal)
  }
  function column(x:number,z:number,radius:number,colour:number){
    const p=(j:number,y:number):Point=>[x+radius*Math.cos(j*Math.PI/8),y,z+radius*Math.sin(j*Math.PI/8)]
    for(let i=0;i<16;i++){
      const light=(j:number)=>[.48,.8,1.08,1.38,.88,.69,.38,.42][j%8]
      art.quad(p(i,upper),p(i+1,upper),p(i+1,17.29),p(i,17.29),colour,
        [light(i)*.56,light(i+1)*.56,light(i+1),light(i)])
    }
  }
  function shopWindow(edge:number,wall:number,top:number,north:boolean){
    const mid=(wall+edge)/2,h=top-shops
    const a=secondComb,b=59,w=b-a
    tiles(a,b,wall,edge,shops)
    ceiling(a,b,wall,edge,top)
    box(a+w/2,shops,wall,w,h,.093,black)
    box(b,shops,mid,.115,h,edge-wall,black)
    panel(b-.064,shops+.34,mid,0,3.37,1.63,'directory')
    windows.quad([a,shops,wall],[a,shops,edge],[a,top,edge],[a,top,wall],glass)
    for(const z of [wall+.12,mid,edge-.09])box(a,shops,z,.117,h,.093,black)
    for(const y of [shops,shops+1.057,top-.12])box(a,y,mid,.097,.083,edge-wall,metal)
    for(let i=0;i<3;i++){
      const x=a+(i+.5)*w/3
      showcase(x,shops,wall+.65,w/3,0,h,.58)
      box(x,top-.28,wall+.146,w/3-.3,.029,.083,white)
      box(x,top-.14,mid,.218,.14,.218,black)
      box(x,top-.15,mid,.163,.019,.163,white)
      if(north)continue
      const v=edge-1.42
      box(x,shops,v,.31,.05,.31,black)
      box(x,shops,v,.071,.717,.074,metal)
      box(x,shops+.717,v,.665,.049,.671,0xdac6a7)
      for(const d of [-1,1]){
        const u=x+d*.567
        box(u,shops+.44,v,.45,.04,.434,black)
        box(u+d*.2,shops+.76,v,.054,.15,.424,black)
        for(const z of [v-.18,v+.18]){
          box(u-d*.19,shops,z,.028,.44,.028,black)
          box(u+d*.19,shops,z,.028,.78,.028,black)
        }
      }
    }
  }
  function gallery({z,wall,side,lift}:typeof banks[number]){
    const edge=z-half,outer=z+half,top=side>0?10.43:11.81
    const h=top-shops
    if(side<0)box(43.83,top,edge,31.76,1.36,.121,black)
    tiles(23,30.29,wall,outer,shops)
    tiles(30.29,secondComb,wall,edge,shops)
    tiles(firstComb,secondComb,edge,outer,shops,'near')
    ceiling(23,30.29,wall,outer,top)
    ceiling(30.29,secondComb,wall,edge,top)
    box(23,shops,(wall+outer)/2,.095,h,outer-wall,black)
    panel(23.057,shops+.34,z,0,-2.62,1.49,'directory')
    for(let i=side<0?0:2;i<7;i++){
      const width=(secondComb-23)/7
      showcase(23+(i+.5)*width,shops,wall+.14,width,0,h,.88)
    }
    const mid=(wall+edge)/2
    inlay(26.65,48.55,mid,shops)
    inlay(mid,z,48.55,shops,true)
    inlay(26.65,28.46,z,shops)
    inlay(26.65,29.52,z,street)
    inlay(59.46,60.05,z,street)
    shopWindow(edge,wall,top,side<0)
    for(const d of [-1,1])showcase(34.15+d*1.925,shops,edge-.09,-3.85,0,h,.73)
    panel(23.057,shops+.41,mid,0,-3.47,1.48,'gallery')
    if(side<0)boardAtLevel(44.6,top-1.11,mid,3.1,'toC',top)
    const transferHeight=side>0?shops+2.04:shops+2.42,height=side>0?.208:.325
    box(40.76,transferHeight,mid,.092,height,2.52,black)
    panel(40.817,transferHeight+.009,mid,0,-2.46,height-.024,'to22')
    panel(40.703,transferHeight+.009,mid,0,2.46,height-.024,'toMetro')
    for(const d of [-1,1])box(40.76,transferHeight+height,mid+d,.029,top-transferHeight-height,.029,metal)
    screen(38,firstComb,edge,shops,h)
    screen(secondComb,59,edge,shops,1.18)
    for(const x of [firstComb,secondComb])box(x,shops,edge,.091,h,.108,black)
    box(30.29,shops+2.18,z,.12,h-2.18,2.95,black)
    for(const d of [-1,1])box(30.29,shops,z+d*1.22,.13,h,.444,0x343b3e)
    for(const d of [-1,1]){
      const v=z+d*1.22
      box(30.21,shops+.12,v,.047,h-.14,.383,0x494144)
      box(30.166,shops+.33,v,.053,1.49,.326,0xefe9de)
      panel(30.134,shops+1.29,v,0,.292,.274,lift==='C'?'badgeC':'badgeD')
      for(let j=0;j<4;j++)box(30.126,shops+.93-.15*j,v,.02,.055,.253-j*.027,j?0x26456c:0xe8931a)
      box(30.077,shops+.022,v,.13,.033,.41,metal)
      for(let j=-1;j<2;j++)box(30.21+j*.072,shops+.014,v,.034,.008,.413,0xb0a17b)
    }
    for(const k of [-1,1]){
      const u=29.79,v=z+k*1.04
      for(const h of [.23,.94,1.56])box(u+.128,shops+h,v,.354,.029,.038,metal)
      box(u,shops,v,.075,1.62,.079,metal)
      box(u,shops+1.57,v,.11,.056,.106,white)
      box(30.02,shops+.02,z+k*1.36,.41,.109,.34,black)
    }
    for(const x of [29.928,29.957,29.986])box(x,shops+.004,z,.012,.008,1.38,metal)
    box(30.097,shops+2.148,z,.227,.03,2.83,white)
    for(const d of [-1,0,1])box(28.985+d*.306,shops+.009,z,.072,.006,.47,0x35444b)
    for(const d of [-1,1])box(28.985+d*.153,shops+.009,z+d*.202,.311,.006,.066,0x35444b)
    if(side<0){
      box(30.05,shops+2.25,z,.22,.46,3.01,black)
      box(29.92,shops+2.688,z,.064,.043,3.06,0x8cdfeb)
      panel(29.93,shops+2.276,z,0,1.82,.41,'levels')
      for(const d of [-1,1]){
        box(29.88,shops+2.244,z+d*1.271,.402,.475,.492,0x04c8dd)
        panel(29.675,shops+2.25,z+d*1.271,0,.49,.465,'badgeD')
        panel(29.88,shops+2.25,z+d*1.522,d*.402,0,.465,'badgeD')
      }
      box(29.97,shops+2.24,z,.18,.04,2.95,white)
      for(const d of [-1,1]){
        box(30.15,shops+2.72,z+d*.73,.15,.93,1.42,0x435860)
        box(30.055,shops+2.72,z+d*.73,.026,.057,1.33,metal)
      }
      box(28.32,shops+2.57,z,.1,.414,2.75,black)
      for(const d of [-1,1])box(28.32,shops+2.98,z+d,.023,.71,.023,metal)
      panel(28.265,shops+2.58,z,0,2.7,.39,'toDlift')
      panel(28.375,shops+2.58,z,0,-2.7,.39,'left22')
    }else{
      box(28.32,shops+2.016,z,.1,.263,1.86,black)
      panel(28.265,shops+2.025,z,0,1.82,.245,'liftC')
      panel(28.375,shops+2.025,z,0,-1.82,.245,'left22')
      box(30.18,shops+2.165,z,.136,.147,1.89,black)
      panel(30.108,shops+2.174,z,0,.18,.129,'badgeC')
      for(const d of [-1,1])box(30.109,shops+2.184,z+d*.61,.021,.065,.51,white)
    }
    box(26.645,shops+2.27,outer,7.29,Math.max(.15,h-2.27),.15,black)
    const y=shops+(side>0?1.88:2.25),x=secondComb+2.35
    box(x,y,z,.146,.39,2.66,black)
    panel(x+.08,y+.018,z,0,-2.62,.355,side>0?'upD':'upC')
    panel(x-.08,y+.018,z,0,2.62,.355,'down')
    box(x,top,z,.148,.166,3.06,black)
    for(const d of [-1,1])box(x,y+.39,z+d*1.1,.033,top-y-.39,.033,metal)
  }
  function skone(){
    tiles(32.3,38,skoneFront,skoneEdge,upper,'far')
    tiles(38,59,skoneFront,skoneEdge,upper)
    ceiling(32.3,59,skoneFront,skoneEdge,17.29)
    box(59,upper,-27.71,.14,4.04,4.06,black)
    panel(58.912,upper+.52,-27.71,0,3.8,2.52,'gallery')
    for(let i=0;i<7;i++)showcase(36.4+i*3.48,upper,skoneFront+.14,3.48,0,3.99,.77)
    const turn=(i:number,y:number):Point=>[34.66-2.18*Math.cos(Math.PI*i/32),y,skoneFront+3.9*(1-Math.sin(Math.PI*i/32))]
    box(32.315,upper,-27.71,.07,4,4.06,0xcebba8)
    column(32.77,-28.87,.31,0xebe4d9)
    for(let j=0;j<16;j++){
      const p=(h:number)=>turn(j,upper+h),q=(h:number)=>turn(j+1,upper+h)
      windows.quad(p(.08),q(.08),q(3.88),p(3.88),glass)
      for(const h of [0,3.82])art.quad(p(h),q(h),q(h+.18),p(h+.18),metal)
      const [x,,z]=p(0)
      if(j%4===0)box(x,upper,z,.025,3.91,.025,metal)
      if(j%2===0)art.quad(p(.92),q(.92),q(.941),p(.941),0xf1f0eb)
      for(const d of [.14,.27,.39]){
        const u=x+d*Math.cos(Math.PI*j/32),v=z+d*Math.sin(Math.PI*j/32)
        const glow=upper+3.43+.05*Math.sin(j/3)
        box(u,glow,v,.033,17.29-glow,.033,white)
        const beam=(k:number,h:number):Point=>[34.66-(2.18-d)*Math.cos(k*Math.PI/32),h,skoneFront+3.9-(3.9-d)*Math.sin(k*Math.PI/32)]
        for(const y of [16.97,16.76])art.quad(beam(j,y),beam(j+1,y),beam(j+1,y+.036),beam(j,y+.036),white,[2,2,2,2])
      }
    }
    box(32.527,upper,-28.08,.246,.86,1.72,0x514f4a)
    box(32.535,upper+.86,-28.08,.273,.072,1.76,0xb6aea7)
    for(const d of [-.57,.14])box(32.59,upper+.94,-28.06+d,.111,.166,.291,0x868682)
    inlay(35,58.4,-27.61,upper)
    inlay(-27.61,-22.95,35,upper,true)
    for(const a of [34.12,35.42])box(a+.85,upper+3.91,-25.99,.045,.02,3.12,white)
    for(const x of [38.21,46.17,54.32]){
      column(x,skoneEdge-.19,.158,0x303237)
      box(x,upper+1.36,skoneEdge-.378,.18,.23,.09,0xcc2622)
      box(x,upper+1.42,skoneEdge-.428,.093,.092,.03,white)
    }
    screen(38,59,skoneEdge,upper,1.17)
    box(48.5,upper+3.81,skoneEdge,21,.18,.164,black)
  }
  skone()
  signs.entrance({point:[-33.2,3.97,-24],outward:0,halfWidth:1.28},'B')
  signs.face([-33.2,-23.863],[0,-1],3.97+2.448,2.4,.434,['B','Hermannin rantatie','Hermanstads strandväg','↑'])
  box(20,street+2.38,-8.63,.43,.61,3.37,metal)
  signs.face([19.774,-8.63],[1,0],street+2.416,3.25,.514,{letter:'C/D',fascia:true})
  signs.face([20.23,-8.63],[-1,0],street+2.448,2.52,.434,['C/D','Hermannin rantatie','Hermanstads strandväg','↑'])
  for(const d of [-1,1]){
    yield
    box(20,street,-8.63+d*1.405,.22,2.38,.185,metal)
    box(19.92,street,-8.63+d*1.258,.21,2.38,.067,black)
    box(19.931,street+1.05,-8.63+d*1.235,.137,.49,.052,metal)
    box(19.91,street+2.303,-8.63+d*.722,.247,.067,1.19,white)
    box(19.94,street+1.49,-8.63+d*1.773,.117,.618,.637,black)
    signs.face([19.877,-8.63+d*1.773],[1,0],street+1.51,.59,.58,'metro')
  }
  for(const [a,b,l,r] of [[-34.87,-31.53,-24.12,-18.95],[-34.87,-28.44,-18.95,-15.75]]){
    yield
    tile.quad([a,grade(l),l],[b,grade(l),l],[b,grade(r),r],[a,grade(r),r],0xc2b7aa,[.67,.76,1,1])
    ceiling(a,b,l,r,7.19)
  }
  for(const [a,b,l,r] of [[-34.87,-34.87,-24,-15.75],[-31.53,-31.53,-24,-18.95],
    [-34.87,-28.44,-15.75,-15.75],[-31.53,-28.44,-18.95,-18.95]])
    masonry.quad([a,3.72,l],[b,3.72,r],[b,7.19,r],[a,7.19,l],0x987265,[.63,.67,.95,1])
  for(const [z,d] of [[-18.95,1],[-15.75,-1]]){
    yield
    const u=-29.98
    box(u,3.748,z+d*.053,3.08,.177,.087,metal)
    box(u,4.633,z+d*.116,3.042,.059,.058,0xcac6b9)
    box(u,6.78,z+d*.09,3.075,.066,.132,white)
    for(const x of [-31.42,-29.95,-28.58]){
      yield
      box(x,4.533,z+d*.058,.033,.104,.108,metal)
      box(x,3.78,z+d*.041,.052,3.365,.044,metal)
    }
    box(u,4.93,z+d*.051,2.44,1.3,.082,black)
    if(d===1)panel(u,4.946,z+.102,2.38,0,1.262,'gallery')
    else{
      box(u,4.955,z-.098,2.38,1.24,.031,0xe9eff0)
      signs.face([u,z-.121],[0,1],5.931,2.32,.224,'platform')
      for(let j=0;j<5;j++){
        const x=u-.914+j*.455
        box(x,5.742,z-.12,.386,.134,.023,0x007abe)
        for(let i=0;i<8;i++)box(x,5.055+i*.073,z-.12,.374-(i*41+j*7)%7*.013,.023,.023,0x455665)
      }
    }
    box(u,6.25,z+d*.114,2.48,.06,.112,0xffefd7)
  }
  signs.hanging([-30,-17.35],[1,0],3.741,2.48,'platform',['B','Hermannin rantatie','Hermanstads strandväg','↑'],3.45)
  for(const x of [-34.08,-32.32]){
    yield
    box(x,6.73,-17.35,.032,.46,.033,metal)
    box(x,7.078,-21.12,.061,.061,5.68,white)
  }
  for(const z of [-21.39,-20.56]){
    yield
    box(-34.802,4.59,z,.067,1.42,.77,black)
    box(-34.762,4.62,z,.03,1.36,.71,0xf2eee6)
    for(let i=0;i<11;i++)box(-34.743,4.74+i*.103,z,.012,.034,.592-.11*(i%3),i%4?0x364459:0x016799)
    box(-34.743,5.92,z,.012,.098,.69,0xb32c24)
  }
  for(const z of [-17.2,-19.8,-22.3]){
    yield
    for(const x of [-34.81,-31.58]){
      yield
      if(z===-17.2&&x> -32)continue
      box(x,3.8,z,.055,3.35,.116,metal)
      box(x,6.61,z,.123,.064,2.38,white)
      box(x,3.85,z,.073,.22,2.42,black)
    }
  }
  box(-33.15,4.46,-15.796,2.38,1.77,.08,black)
  panel(-33.15,4.51,-15.842,-2.27,0,1.67,'gallery')
  box(-33.2,6.31,-17.35,2.47,.43,.09,black)
  panel(-33.2,6.34,-17.406,-2.39,0,.369,'metro')
  for(const sign of [-1,1]){
    yield
    box(-33.2+sign*1.52,3.93,-23.9,.45,2.62,.084,black)
    box(-33.2+sign*1.22,3.96,-23.81,.105,2.53,.125,metal)
    box(-33.2+sign*1.19,4.64,-23.7,.04,.63,.048,white)
    box(-33.2+sign*.5,3.978,-23.69,.955,.008,.62,0x444545)
  }
  panel(19.757,street+2.435,-8.928,0,2.52,.207,'cd')
  panel(-32.928,3.97+2.435,-24.289,-2.36,0,.207,'b')
  for(const sign of [-1,1]){
    yield
    const z=-8.63+sign*2.08
    box(20.3,street,z,.09,4.13,1.41,black)
    panel(20.248,street+.55,z,0,1.23,1.62,'gallery')
    box(20.55,street,z,.08,.28,1.45,metal)
    box(20.55,street+2.28,z,.08,.045,1.45,white)
    box(20.55,street+.018,-8.63+sign*.617,1.09,.009,1.18,0x484441)
    box(21.54,street+.007,-8.63+sign*.6,.68,.007,1.19,0x383c3e)
  }
  inlay(22.02,60.05,-8.63,street)
  inlay(-24.2,-3.86,26.65,street,true)
  inlay(-24.2,-3.86,60.05,street,true)
  inlay((banks[1].wall+banks[1].z-half)/2,7,26.65,shops,true)
  boardAtLevel(42,street+2.93,-8.63,3.46,'toD')
  for(const z of [-12.85,-19.12])showcase(30.107,street,z,0,2.77,4.08,.111)
  for(const z of [-6.9,-12.04,-14.97])showcase(63.817,street,z,0,2.77,4.08,.104)
  panel(23.19,street+1.14,-12.94,0,-2.77,1.24,'directory')
  for(const z of [-2.26,-28.21])box(61.5,street+4.08,z,5,10,.08,0x826f65)
  for(const [x,w] of [[26.64,7.28],[61.5,5]]){
    yield
    for(const z of [-3.86,-24.2])box(x,street+4.08,z,w,.16,3.68,0x737a7d)
  }
  for(const z of [-17.2,-22.46])showcase(23.241,street,z,0,-5.26,4.08,.16)
  tiles(20,23,-11.3,-5.96,street)
  tiles(23,30.29,-28.2,-2.27,street)
  tiles(30.29,59,-11.3,-5.96,street)
  tiles(30.29,59,-28.2,-26,street)
  tiles(59,64,-28.2,-2.27,street)
  for(const [l,r] of [[-11.3,-5.96],[-28.2,-26]]){
    yield
    ceiling(l===-11.3?20:23,64,l,r,7.27)
    for(const z of [l,r]){
      yield
      const s=z===l?-1:1
      for(let i=0;i<8;i++){
        const w=3.5875,x=30.3+(i+.5)*w
        showcase(x,street,z-s*.044,-s*w,0,4.08,l===-11.3&&s<0?.84:.19)
      }
    }
  }
  for(const x of [23,59]){
    yield
    ceiling(x,x===23?30.29:64,-26,-11.3,7.27)
    const outside=x===23?23:64,inside=x===23?30.29:59
    if(x===23)box(outside,street,-19.75,.11,4.08,16.9,0x827875)
    box(inside,street,-17.01,.11,4.08,11.42,0x574e4c)
    if(x===59){
      for(const z of [-19.8,-12.95])showcase(59.154,street,z,0,-3.17,4.08,.088)
      box(59.075,street+.43,-16.3,.097,2.91,3.13,black)
      panel(59.132,street+.49,-16.3,0,-3.02,2.77,'directory')
    }
    for(let i=0;i<8;i++){
      yield
      if(x===23?i>=2:i<6)continue
      const u=outside+(x===23?.11:-.11)
      box(u,street+.14,-12.33-i*1.82,.095,3.8,1.79,i%2?0xa38d72:0xaa9279)
      box(u,street+3.46,-12.33-i*1.82,.15,.043,1.63,white)
    }
  }
  for(const [a,b] of [[-28.2,-21.5],[-16.5,-2.24]])
    box(64,street,(a+b)/2,.13,4.08,b-a,0x826f65)
  box(23,street,-4.115,.1,4.08,3.69,metal)
  box(21.5,street,-5.96,3,4.08,.11,black)
  box(21.5,street,-11.3,3,4.08,.11,black)
  ceiling(23,30.29,-5.96,-2.27,7.27)
  ceiling(59,64,-5.96,-2.27,7.27)
  for(const z of [-2.26,-28.21]){
    yield
    const s=z< -20?1:-1
    box(43.5,street,z,41,4.08,.073,0x8e8380)
    for(const [x,w] of [[26.59,7.16],[61.48,4.94]]){
      yield
      for(const d of [-1,1])showcase(x+d*w/4,street,z+s*.156,s*w/2,0,4.08,.11)
    }
  }
  boardAtLevel(24.28,street+2.55,-8.63,3.95,'routes')
  signs.hanging([26,-12.4],[0,-1],street,3.21,'lift',['C/D','Hermannin rantatie','Hermanstads strandväg','→'],4.81)
  boardAtLevel(57,street+2.55,-8.63,3.38,'toD')
  boardAtLevel(57,street+2.55,-27.1,2.03,'toC')
  for(const bank of banks){
    yield
    const {z,side,edge,letter,lift}=bank
    gallery(bank)
    const l=z-half,r=z+half
    tiles(32.3,38,l,r,upper,side<0?'near':'none')
    ceiling(30.29,59,l,r,17.29,true)
    const inner=z-side*half
    for(const x of [30.29,59]){
      yield
      for(const d of [-1,1])box(x,street,z+d*1.394,.135,4.08,.159,0x686563)
    }
    const backdrop=z+side*(half+.26)
    box(44.65,street,backdrop,28.7,side>0?upper-street:shops-street-.14,.08,0x30414a)
    if(side>0)for(const [a,b] of [[30.3,33.48],[36.52,59]])box((a+b)/2,upper,backdrop,b-a,4.01,.08,0x30414a)
    for(let i=0;i<14;i++){
      yield
      const x=31.315+i*2.05
      for(const y of side>0?(i===1||i===2?[4.1,8.8]:[4.1,8.8,13.4]):[4.1])box(x,y,backdrop-side*.07,1.95,3.59,.061,
        [0x6a8b8b,0x89a6a7,0x486573,0x95afb2][i%4])
      for(const y of side>0?[7.56,12.12,16.18]:[7.56])box(x,y,backdrop-side*.11,1.71,.046,.054,white)
    }
    {
      const x=36.93,v=z-side*1.29
      box(x,upper,v,.54,.711,.231,black)
      for(const d of [-.13,.13]){
        box(x+d,upper+.711,v,.255,.026,.251,metal)
        box(x+d,upper+.738,v,.193,.006,.162,0x0c1217)
      }
    }
    box(33.05,upper,z+side*1.35,.93,2.25,.13,0xbec1bc)
    panel(33.05,upper+.41,z+side*1.425,side*.771,0,1.49,'info')
    box(33.05,upper+1.973,z+side*1.425,.153,.151,.02,black)
    box(33.05,upper+1.994,z+side*1.442,.035,.065,.016,white)
    box(33.05,upper+2.071,z+side*1.442,.035,.029,.016,white)
    signs.face([33.05,z+side*1.28],[0,side],upper+1.93,.89,.147,'tickets')
    for(let i=0;i<8;i++){
      yield
      const y=upper+.4+i*.18
      box(33.05,y,z+side*1.275,.8,.168,.025,i===7?0x0278b2:0xe9eff0)
      for(let j=0;j<3;j++)box(32.76+j*.24,y+.095,z+side*1.257,.16,.022,.018,0x335570)
    }
    box(35,upper+2.86,z,3.03,.4,.105,black)
    panel(35,upper+2.883,z-side*.061,-side*2.96,0,.344,side>0?'stadi':'skone')
    signs.face([35,z+side*.06],[0,-side],upper+2.885,2.95,.34,{letter,fascia:true})
    for(const x of [33.8,36.2])box(x,upper+3.26,z,.027,.73,.027,black)
    for(const x of [33.42,36.58]){
      yield
      windows.quad([x,upper,inner],[x+(35-x)*.15,upper,inner],[x+(35-x)*.15,upper+2.36,inner],[x,upper+2.36,inner],glass)
      box(x+(35-x)*.15,upper,inner,.047,2.36,.092,metal)
      box(x,upper,inner,.097,2.38,.155,metal)
      box(x,upper+.92,inner+side*.215,.05,.05,.36,metal)
    }
    for(const x of [33.57,36.43]){
      yield
      box(x,upper+.08,inner,.22,.141,.15,metal)
      box(x,upper+1.36,inner,.08,.08,.11,x<35?0xc84338:0x43996d)
    }
    for(const x of [34.35,35.65]){
      yield
      box(x,upper+.008,inner+side*.4,1.17,.012,.728,0x383c3e)
      box(x,upper+.012,inner+side*.79,1.2,.009,.054,0xf5bd4a)
    }
    for(const [a,b] of [[32.3,33.42],[36.58,38]]){
      yield
      screen(a,b,inner,upper,3.99)
      box((a+b)/2,upper,inner,b-a,.16,.13,metal)
    }
    const p=Math.min(edge-side*1.6,inner),q=Math.max(edge-side*1.6,inner)
    box(35,upper-.132,(p+q)/2,3.16,.128,q-p,0xb9b8af)
    box(35,upper+2.36,inner,3.2,.39,.18,0x494e4e)
    for(const d of [-1,1]){
      yield
      box(35+d*.791,upper+2.386,inner+side*.096,1.54,.246,.033,0x919999)
      box(35+d*.791,upper+2.642,inner+side*.109,1.54,.034,.048,0xc0caca)
      box(35+d*.798,upper+2.352,inner+side*.09,1.4,.039,.063,white)
    }
    box(35,upper+2.514,inner+side*.124,.203,.083,.061,black)
    windows.quad([33.42,upper+2.75,inner],[36.58,upper+2.75,inner],[36.58,17.29,inner],[33.42,17.29,inner],glass)
    for(const x of [33.42,35,36.58])box(x,upper+2.75,inner,.075,1.24,.15,metal)
    signs.face([35,inner-side*.1],[0,side],upper+2.39,3.08,.333,[letter,'REDI',side>0?'Stadi':'Sköne','↑'])
    box(48.5,street+.02,inner-side*.067,21,side<0?7.19:shops-street-.034,.053,0x303e48)
    for(const y of side>0?[street+4.16]:[street+4.16,street+6.84]){
      yield
      box(48.5,y,inner-side*.031,21,.14,.05,metal)
      for(let j=0;j<7;j++){
        const x=39.48+j*3
        box(x,y+.12,inner-side*.049,2.77,.075,.062,white)
      }
    }
    for(const y of [street+.47,street+1.26,street+3.46])
      box(48.5,y,inner-side*.033,21,.072,.052,metal)
    for(let j=0;j<7;j++){
      yield
      const x=39.5+3*j
      box(x,street+.095,inner-side*.031,.086,3.84,.045,black)
      box(x,street+3.39,inner-side*.03,2.76,.054,.041,white)
    }
    const end=63.74
    box(63.842,street+3.08,z,.178,11.02,3.48,0x38434a)
    ceiling(59,end,l,r,17.29,true)
    for(const v of [l,r]){
      yield
      box((59+end)/2,7.27,v,end-59,10.02,.054,0x333e42)
      for(const x of [59.43,60.93,62.43]){
        box(x,7.27,v,.068,10.02,.109,metal)
        for(const y of [7.6,10.69,13.76])box(x+.707,y,v,1.26,2.67,.074,0x596568)
      }
    }
    panel(63.925,street+.62,z,0,2.74,2.24,'directory')
    for(const v of [z-1.41,z+1.41])box(63.883,street+.12,v,.122,2.91,.082,black)
    for(const [y,display] of [[7.67,'directory'],[10.71,'gallery'],[13.83,'floor']] as const){
      yield
      panel(end,y,z,0,2.83,2.68,display)
      box(end-.14,y-.217,z,.278,.194,2.98,black)
      box(end-.29,y-.165,z,.036,.083,2.86,white)
    }
    for(const [x,y,s] of [[30.3,street,-1],[32.3,upper,1]]){
      yield
      const throat=x+s*.15
      box(x,y+2.73,z,.118,1.253,2.91,0x343b3e)
      box(throat-s*.02,y+2.31,z,.031,.437,1.305,black)
      box(throat-s*.02,y+2.9,z,.033,.678,2.449,black)
      for(const t of [-1,1]){
        box(x+s*.325,y+2.75,z+t*.95,.662,.044,.193,black)
        box(x,y,z+t*1.219,.179,2.735,.41,0x565652)
        for(let j=0;j<6;j++)box(throat,y,z+t*(1.042+j*.066),.025,2.728,.035,0x9b7759)
      }
      panel(throat,y+2.322,z,0,-s*1.24,.39,lift==='C'?'liftC':'liftD')
      panel(throat,y+2.92,z,0,-s*2.4,.649,side>0?'stadi':'skone')
      for(let j=-5;j<=5;j++)box(x+s*.51,y+.007,z+j*.106,.35,.007,.031,0xc0ad7b)
    }
    const header=37.94
    box(header,upper+2.63,z,.148,.383,2.94,black)
    panel(header-.081,upper+2.65,z,0,2.88,.342,'ramp')
    box(header,upper+2.616,z,.122,.018,2.91,white)
    panel(header+.082,upper+2.65,z,0,-2.88,.342,side>0?'upD':'upC')
    for(const dz of [-1,1])box(header,upper+3.01,z+dz,.032,.98,.032,black)
    for(const dz of [-1.34,1.34]){
      yield
      box(37.8,upper,z+dz,.059,.91,.064,metal)
      box(37.8,upper+.91,z+dz,.092,.084,.093,dz>0?0x60dbb2:0xe04834)
    }
    const base=60.23
    box(base,street+2.42,z,.156,.443,2.88,black)
    panel(base+.084,street+2.44,z,0,-2.83,.396,side>0?'upD':'upC')
    const toStreet=side>0?'←':'→'
    signs.face([base-.084,z],[1,0],street+2.44,2.83,.396,
      ['','Kalasatamankatu','Fiskehamnsgatan',toStreet])
    for(const d of [-1,1])box(base,street+2.863,z+d*1.05,.026,1.22,.026,black)
    for(const x of [33.66,36.34]){
      yield
      box(x,upper,inner+side*.24,.12,.94,.13,metal)
      box(x,upper+.87,inner+side*.24,.21,.32,.165,black)
      box(x,upper+1,inner+side*.33,.164,.135,.023,0x1386bc)
      box(x,upper+.9,inner+side*.33,.095,.052,.025,0x9deea7)
    }
    for(const x of [firstComb-.14,secondComb+.14]){
      yield
      const v=x<firstComb?firstComb+.17:secondComb-.17
      box(v,shops+.004,z,.328,.009,2.36,metal)
      for(let j=0;j<8;j++)box(v-.14+j*.04,shops+.013,z,.017,.005,2.36,0x555453)
      for(const d of [-1,1]){
        box(x,shops+.74,z+d*1.315,.138,.187,.062,black)
        box(x,shops+.8,z+d*1.315,.147,.044,.069,(x<firstComb)===(d<0)?0x63f9a5:0xee4746)
      }
    }
    box(37.32,upper+.006,z,1.07,.009,1.95,0x424443)
    for(let j=0;j<19;j++)box(36.84+j*.053,upper+.015,z,.011,.002,1.9,0x555753)
    inlay(32.91,36.69,z,upper)
    for(const v of [l,r]){
      yield
      if(v===l){
        screen(38,59,v,street,shops-street)
        if(side>0)screen(38,59,v,10.43,17.29-10.43)
      }else{
        screen(38,59,v,street,14.1)
        for(const h of [3.78,7.92,10.06,11.31])box(48.5,street+h,v,21,.076,.137,metal)
      }
    }
    screen(30.29,side>0?33.48:32.3,z+side*half,upper,3.99)
    if(side>0)screen(36.52,38,z+half,upper,3.99)
  }
  rediTransfers({art,windows,tile,tiles,ceiling,panel,inlay,showcase})
  return [yield* art.finishing(group),yield* windows.finishing(group,.22),yield* signs.finishing(group),
    yield* panels.finishing(group,undefined,[1.12,1.12,1.22,1.22]),yield* posters.finishing(group,undefined,[1.12,1.12,1.22,1.22])]
}
