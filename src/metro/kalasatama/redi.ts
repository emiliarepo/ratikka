import {paint} from '../stations/finishes.js'
import {signSymbol} from '../stations/wayfinding.js'
import {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor,section,type Plan} from '../access/passage.js'
import {Batch,type Point} from '../stations/frame.js'
import {upper,shops,street,southStreet,rediTransfers,transferFloor} from './transfer.js'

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
  ['to21','↑','21   Itäväylä','Österleden  /  Keskusta','bus'],
  ['to22','↑','22   Itäväylä','Österleden  /  Itään','bus'],
  ['right22','→','22   Itäväylä','Österleden  /  Itään','bus'],
  ['left22','←','22   Itäväylä','Österleden  /  Itään','bus'],
  ['toMetro','↑','Metro   C   D','Kalasatama  /  Fiskehamnen','M'],
  ['rightMetro','→','Metro   C   D','Kalasatama  /  Fiskehamnen','M'],
  ['leftMetro','←','Metro   C   D','Kalasatama  /  Fiskehamnen','M'],
  ['leftStreet','←','Kalasatamankatu','Fiskehamnsgatan',null],
  ['rightStreet','→','Kalasatamankatu','Fiskehamnsgatan',null],
  ['leftWest','←','2   Keskusta  /  Centrum','Sköne    ·    Hissi D','M'],
  ['rightEast','→','1   Itään  /  Österut','Stadi    ·    Hissi C    ·    21','M'],
  ['street','↑','Kalasatamankatu','Fiskehamnsgatan',null],
  ['toDlift','↑','Hissi D    Metro länteen','Hiss D   /   Västerut','lift'],
  ['toClift','←','Hissi C    Metro itään','Hiss C  /  Österut    ·    21','lift'],
  ['rightClift','→','Hissi C    Metro itään','Hiss C  /  Österut    ·    21','lift'],
  ['rightDlift','→','Hissi D    Metro länteen','Hiss D  /  Västerut','lift'],
  ['south','↑','3   Itäväylä   22','2   Metro   C / D','lift'],
] as const
const plates=['ramp','down','routes','reverse','upC','upD','toC','toD','window','deli','cafe','floor','directory','gallery',
  'liftC','liftD','skone','stadi','b','cd','metro','clothes','info','liftA','bay21','bay22','lines21','lines22',...guides.map(([id])=>id)] as const
const panelHeight=Math.floor(4096/plates.length)
export type Plate=typeof plates[number]
function retail(c:CanvasRenderingContext2D){
  c.scale(1,panelHeight/320)
  c.textBaseline='middle'
  const cream='#fff7e2',brown='#392a2d',night='#151822',gold='#ffb442'
  plates.forEach((plate,i)=>{
    const y=i*320
    function rect(x:number,h:number,w:number,d:number,t:string){
      c.fillStyle=t
      c.fillRect(x,y+h,w,d)
    }
    function text(s:string,x:number,h:number,style:string,w:number,t=cream){
      c.fillStyle=t
      c.font=style+' Arial'
      c.fillText(s,x,y+h,w)
    }
    rect(0,0,1024,320,night)
    if(plate==='bay21'||plate==='bay22'){
      const north=plate==='bay21'
      rect(0,0,1024,320,'#007ac9')
      c.textAlign='left'
      text(north?'21':'22',32,166,'bold 222px',251)
      text('Kalasatama (M)',326,78,'bold 82px',658)
      text('Fiskehamnen (M)',326,165,'64px',658)
      text(north?'Keskusta  /  Centrum':'Itään  /  Österut',326,254,'bold 55px',651,'#f9d993')
      return
    }
    if(plate==='lines21'||plate==='lines22'){
      const north=plate==='lines21'
      c.textAlign='left'
      rect(0,0,1024,320,'#eaf1f2')
      const buses=[
        ['59',north?'Malminkartano':'Herttoniemi',north?'Malmgård':'Hertonäs'],
        ['500',north?'Munkkivuori':'Itäkeskus',north?'Munkshöjden':'Östra centrum'],
        ['510',north?'Kivenlahti':'Herttoniemi',north?'Stensvik':'Hertonäs'],
      ]
      for(const [j,[line,fi,sv]] of buses.entries()){
        const v=6+j*105
        rect(8,v,179,96,j?'#ee5b20':'#007ac9')
        text(line,32,v+48,'bold 76px',139)
        text(fi,212,v+48,'bold 61px',408,'#0e4362')
        text(sv,647,v+48,'49px',351,'#215570')
      }
      return
    }
    const guide=guides.find(([id])=>id===plate)
    if(guide){
      const [,arrow,label,detail,icon]=guide
      c.save()
      c.scale(1,1.86)
      c.translate(0,y*(1/1.86-1))
      signSymbol(c,arrow,13,y+20,131)
      if(icon)signSymbol(c,icon,159,y+20,131)
      c.textAlign='left'
      const x=icon?322:165
      text(label,x,59,'bold 71px',987-x)
      text(detail,x,125,'48px',987-x,'#ededeb')
      c.restore()
      return
    }
    if(plate==='clothes'){
      const shade=c.createLinearGradient(0,y,0,y+320)
      shade.addColorStop(0,'#44423e')
      shade.addColorStop(.24,'#f3dbb6')
      shade.addColorStop(.79,'#c7a781')
      shade.addColorStop(1,'#655749')
      c.fillStyle=shade
      c.fillRect(0,y,1024,320)
      for(const x of [70,570]){
        for(const d of [0,373]){
          rect(x+d,95,5,183,night)
          rect(x+d-23,273,56,4,night)
        }
        rect(x,105,378,4,night)
        for(let i=0;i<13;i++){
          const a=x+23+i*27,h=80+i*31%53
          rect(a,106,4,18,brown)
          rect(a-7,118,16,13,brown)
          const fabric=['#9b7952','#3d4c50','#a23d32','#607c80','#ead5c4','#9d8b63','#e8c89f'][(i*3+x)%7]
          rect(a-22,127,45,h,fabric)
          rect(a-28,133,56,28+i%3*13,fabric)
          rect(a-21,130,6,h-2,'#24162586')
          rect(a-4,143,6,h-18,'#fffada21')
          rect(a-16,127,28,2,cream)
        }
      }
      rect(0,288,1024,32,'#8e3f22')
      return
    }
    if(plate==='info'){
      rect(0,0,1024,320,'#e1f4fb')
      rect(114,19,168,34,'#c72f35')
      for(let j=0;j<2;j++){
        const x=94+j*443
        rect(x,94,384,76,j?'#d84f42':'#ca6153')
        rect(x,170,384,19,night)
        for(let k=0;k<6;k++)rect(x+19+58*k,117-k%2*13,49,47+k%2*13,'#fff9ee38')
      }
      for(const x of [112,422,736]){
        rect(x,212,163,29,'#c52b36')
        rect(x+19,215,125,23,'#e8ebea')
        rect(x,247,165,3,'#454e56')
      }
      c.textAlign='center'
      text('R E D I',514,36,'bold 34px',324,night)
      text('REDI-PARKKI',512,293,'bold 19px',380,brown)
      return
    }
    if(plate==='window'){
      rect(0,0,1024,320,'#e6e5e0')
      rect(0,0,160,320,'#1d535e')
      rect(790,0,234,320,'#cec3c3')
      rect(790,226,234,94,'#5e2c32')
      for(let j=0;j<3;j++){
        rect(827,27+j*64,150,52,'#b4978c')
        rect(842,29+j*64,101,46,'#593f43')
      }
      c.textAlign='left'
      text('P A S S I K U V A T',212,94,'bold 52px',513,brown)
      text('Passfoto  /  Passport photos',212,152,'bold 31px',473,night)
      rect(212,211,113,6,'#ed573f')
      return
    }
    if(plate==='cafe'||plate==='deli'){
      const cafe=plate==='cafe'
      rect(0,61,1024,259,cafe?'#5e3931':'#a16a49')
      const bulbs=['#e59e61','#6a393a','#f7e7cf','#536364','#936c49','#c1ccad']
      for(let j=0;j<4;j++){
        for(let k=0;k<23;k++){
          const x=k*44+6,v=j*44+120,h=10+(k*31+j*19)%28
          rect(x,v-h,36,h,bulbs[(j*19+k*13+(cafe?3:5))%6])
          rect(x+4,v-.7*h,28,.32*h,'#fcf3de87')
          rect(x,v-h,36,2,'#fce5cc86')
        }
        rect(0,j*44+120,1024,6,brown)
        rect(0,j*44+120,1024,2,cream)
      }
      rect(0,260,1024,60,brown)
      for(let j=0;j<7;j++)rect(j*147,263,143,53,cafe?'#b47754':'#473735')
      c.textAlign='center'
      text(cafe?'K A H V I L A':'L O U N A S',512,32,'bold 53px',830,cafe?cream:gold)
      return
    }
    if(plate==='gallery'){
      rect(0,0,1024,320,'#e6dcc0')
      rect(0,210,1024,110,'#72b3bd')
      for(let j=0;j<27;j++){
        const h=12+(j*73)%118,x=j*40
        rect(x,210-h,42,h,['#9e5041','#d98349','#3b6b78','#f2d89c'][j%4])
        for(let k=1;k<h/10;k++)rect(x+5,205-k*10,27,5,'#162b40')
        rect(x,212,37,h*.78,'#183b5942')
      }
      rect(676,0,222,320,'#12263cef')
      for(const j of [0,1,2])rect(696,40+29*j,143-j*26,6,cream)
      c.textAlign='center'
      text('R E D I',788,268,'bold 42px',170,gold)
      return
    }
    if(plate==='directory'){
      rect(0,0,1024,320,'#292a30')
      c.textAlign='left'
      text('REDI',35,67,'bold 100px',290,gold)
      for(const [j,label] of ['3   Metro    /    Sköne    /    Stadi','2   Liikkeet    /    Shops','1   Hermannin rantatie'].entries()){
        rect(370,13+j*104,630,3,'#696b6b')
        text(label,382,60+j*104,'bold 46px',604)
      }
      return
    }
    c.textAlign='center'
    if(plate==='floor'){
      text('R E D I',512,174,'900 296px',932,gold)
      return
    }
    if(plate==='liftC'||plate==='liftD'||plate==='liftA'){
      rect(0,0,268,320,plate==='liftC'?'#f78314':plate==='liftA'?'#78228e':'#198557')
      text(plate.slice(-1),132,171,'bold 269px',243)
      text('Hissi   /   Hiss',638,92,'bold 106px',636)
      text(plate==='liftA'?'1   2   3  Bussi 22':'1    2    3   Metro',639,235,'84px',636,gold)
      return
    }
    if(plate==='skone'||plate==='stadi'){
      text(plate==='skone'?'S K Ö N E':'S T A D I',512,98,'bold 152px',883)
      text(plate==='skone'?'C   2    Keskusta   /   Centrum':'D   1    Itään   /   Österut',512,246,'bold 105px',910,gold)
      return
    }
    if(plate==='b'||plate==='cd'||plate==='metro'){
      const mall=plate==='cd'
      rect(0,0,1024,320,cream)
      rect(0,0,103,320,'#0076be')
      c.save()
      c.scale(1,3)
      c.translate(0,-2*y/3)
      signSymbol(c,plate==='metro'?'←':'↑',0,y,103,107)
      text(mall?'REDI   Sköne   /   Stadi':plate==='b'?'Hermannin rantatie':'Metroon    Till metron',569,53,'bold 74px',864,night)
      c.restore()
      return
    }
    c.save()
    c.scale(1,2.4)
    c.translate(0,-y*7/12)
    if(plate==='routes'||plate==='reverse'){
      for(const i of [0,1]){
        const x=(plate==='routes'?i:1-i)*512
        signSymbol(c,x?'→':'←',x+5,y+22,85)
        signSymbol(c,'lift',x+95,y+22,85)
        signSymbol(c,'M',x+185,y+22,85)
        text(i?'1   Itään':'2   Keskusta',x+389,41,'bold 42px',211)
        text(i?'Stadi   /   Österut':'Sköne   /   Centrum',x+389,94,'33px',213)
      }
    }else if(plate==='upC'||plate==='upD'||plate==='toC'||plate==='toD'){
      const north=plate==='upC'||plate==='toC',up=plate==='upC'||plate==='upD'
      signSymbol(c,up?'↑':'→',11,y+17,99)
      signSymbol(c,'escalator',115,y+17,99)
      signSymbol(c,'M',219,y+17,99)
      text(north?'C    Sköne    2    Keskusta':'D    Stadi    1    Itään',650,39,'bold 57px',590)
      text(north?'Centrum   /   City centre':'Österut   /   Eastbound',650,97,'42px',591)
    }else{
      const landing=plate==='down'
      signSymbol(c,landing?'←':'↓',12,y+23,87)
      signSymbol(c,'bus',105,y+23,87)
      text('22    Itäväylä',322,46,'bold 38px',239)
      text(landing?'2. krs / Hissi A':'2. krs / 2nd floor',322,90,'28px',235)
      signSymbol(c,'↓',454,y+23,87)
      signSymbol(c,'escalator',547,y+23,87)
      text('Ulos    Exit',826,31,'bold 35px',302)
      text('Kalasatamankatu',826,73,'bold 32px',313)
      text('1. krs / 1st floor',826,108,'24px',282)
    }
    c.restore()
  })
}

export function createRediRoutes(quality:'high'|'light',tile:Batch,masonry:Batch){
  const group=new Group(),art=new Batch(p=>p),windows=new Batch(p=>p)
  group.name='Kalasatama B · REDI Sköne C · Stadi D'
  group.position.set(1742,0,-1942)
  group.rotation.y=-Math.atan2(.222,.975)
  const signs=concourseSigns(art,'Kalasatama','Fiskehamnen')
  const box=art.box.bind(art)
  const flight=(x:number,end:number,z:number,y:number,to:number)=>{
    const axis:Plan=[Math.sign(end-x),0]
    return passage(section([x,z],axis,half),section([end,z],axis,half),y,to,{lanes:[-1,1],skirt:'glass'})
  }
  const ramps=banks.flatMap(({z})=>[flight(38,firstComb,z,upper,shops),flight(secondComb,59,z,shops,street)])
  ramps.push(flight(114,123.75,41.5,upper,shops),flight(123.75,114,45,shops,southStreet))
  const escalatorAt=(p:Plan,y:number)=>ramps.find(r=>y>=r.y+r.rise-.18&&y<=r.y+.18&&inPassage(r,p))
  const moving=passageEscalators(group,ramps,quality)
  const cars=[...banks.map(({z,letter,lift})=>
    createLiftCar({cx:-z,cz:31.3,width:.92,depth:1,door:.61,levels:[upper,street],upperSide:1,
      travel:6,name:'REDI '+lift,cab:'Hissi · Hiss '+lift,hint:'REDI '+lift,
      intermediate:{y:shops,label:'2  Liikkeet · Butiker'},
      destinations:['3  Metro '+letter,'1  Hermannin rantatie · Hermanstads strandväg']})),
    createLiftCar({cx:-43,cz:135.2,width:.92,depth:1,door:.61,levels:[upper,southStreet],
      upperSide:-1,sameSide:true,travel:6,name:'REDI A',cab:'Hissi · Hiss A',hint:'REDI A',
      intermediate:{y:shops,label:'2  Metro · Liikkeet',upperSide:true},
      destinations:['3  Itäväylä · 22','1  Kalasatamankatu · Fiskehamnsgatan']})]
  for(const car of cars){
    car.group.rotation.y=Math.PI/2
    group.add(car.group)
  }
  const map=typeof document==='undefined'?undefined:paint(1024,panelHeight*plates.length,retail)
  const panels=new Batch(p=>p,map)
  function panel(x:number,y:number,z:number,dx:number,dz:number,h:number,plate:Plate){
    const p=(s:number,t:number):Point=>[x+s*dx,y+t*h,z+s*dz]
    const n=plates.length
    panels.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[1.12,1.12,1.22,1.22],1,.996/n,1-(plates.indexOf(plate)+.998)/n)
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
  function inlay(a:number,b:number,z:number,y:number,swing:number){
    const v=(t:number)=>z+swing*Math.sin(t*Math.PI*2)
    const n=Math.ceil((b-a)*6)
    for(let i=0;i<n;i++){
      const u=a+i*(b-a)/n,w=u+(b-a)/n,f=v(i/n),g=v((i+1)/n)
      art.quad([u,y+.005,f],[w,y+.005,g],[w,y+.005,g+.031],[u,y+.005,f+.031],i%3===0?0xcbd1d2:0x736d67)
    }
  }
  function tiles(a:number,b:number,l:number,r:number,y:number,joined:'near'|'far'|'none'='none'){
    const n=Math.ceil((b-a)/1.52),w=(b-a)/n
    box((a+b)/2,y-.13,(l+r)/2,b-a,.125,r-l,0x787777)
    const shade=(x:number)=>.78+.115*Math.sin(1.7*x)+.12*Math.cos(.74*x)
    const steps=[l,l+.31,l+.35*(r-l),l+.65*(r-l),r-.31,r]
    for(let i=0;i<n;i++){
      const x=a+i*w
      for(let j=1;j<steps.length;j++){
        const z=steps[j-1],v=steps[j]
        const glow=(k:number)=>k===0&&joined!=='near'||k===5&&joined!=='far'?.43:
          k===1||k===4?1.23:.86+.24*Math.cos(k+x*.53)**4
        const f=glow(j-1),g=glow(j)
        tile.quad([x,y,z],[x+w,y,z],[x+w,y,v],[x,y,v],0xe8ddcf,
          [f*shade(x),f*shade(x+w),g*shade(x+w),g*shade(x)])
      }
    }
  }
  function ceiling(a:number,b:number,l:number,r:number,y:number,mirror=a>0){
    const n=Math.ceil((b-a)/4),w=(b-a)/n
    box((a+b)/2,y,(l+r)/2,b-a,.16,r-l,0xaeaead)
    if(!mirror)art.quad([a,y-.012,l],[b,y-.012,l],[b,y-.012,r],[a,y-.012,r],
      0xe9e5db,[.62,.76,.62,.75])
    for(let i=0;i<n;i++){
      const x=a+i*w,p=i%2?l+.28:r-.28,q=l+r-p
      const d=(l+r)/2
      box(x,y-.025,d,.028,.027,r-l,metal)
      if(!mirror&&r-l>3){
        const u=x+w*.54
        for(const v of [l+.56,r-.56]){
          box(u,y-.048,v,.207,.027,.207,black)
          box(u,y-.054,v,.151,.008,.151,white)
        }
      }
      if(mirror){
        for(const [j,color] of [0x384849,0x82766c,0x40464b,0x46484e,0x434247,0x686767,0x57727a,0x434645].entries()){
          const u=l+j*(r-l)/8,v=u+(r-l)/8
          art.quad([x,y-.024,u],[x+w,y-.024,u],[x+w,y-.024,v],[x,y-.024,v],
            color,[.47,.86,.97,.56])
        }
        art.quad([x,y-.032,q],[x+w,y-.032,p],[x+w,y-.032,p+.059],[x,y-.032,q+.059],white,[2,2,2,2])
        for(const v of [l+.104,r-.104])box(x+w/2,y-.044,v,w,.037,.072,black)
      }
      art.quad([x,y-.05,p],[x+w,y-.05,q],[x+w,y-.05,q+.105],[x,y-.05,p+.105],white,[2,2,2,2])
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
    ceiling(a,b,wall,edge,top,false)
    box(a+w/2,shops,wall,w,h,.093,black)
    box(b,shops,mid,.115,h,edge-wall,black)
    panel(b-.064,shops+.34,mid,0,3.37,1.63,'directory')
    windows.quad([a,shops,wall],[a,shops,edge],[a,top,edge],[a,top,wall],glass)
    for(const z of [wall+.12,mid,edge-.09])box(a,shops,z,.117,h,.093,black)
    for(const y of [shops,shops+1.057,top-.12])box(a,y,mid,.097,.083,edge-wall,metal)
    const displays:Plate[]=north?['clothes','gallery','clothes']:['gallery','cafe','deli']
    for(const [i,display] of displays.entries()){
      const x=a+(i+.5)*w/3
      panel(x,shops+.19,wall+.056,w/3-.16,0,h-.51,display)
      box(x,top-.28,wall+.146,w/3-.3,.029,.083,white)
      box(x,shops+.09,wall+.312,w/3-.18,.54,.467,north?0xa58672:0x5c423e)
      box(x,shops+.63,wall+.32,w/3-.13,.067,.56,0xd8bc98)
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
    ceiling(23,30.29,wall,outer,top,false)
    ceiling(30.29,secondComb,wall,edge,top,false)
    box(23,shops,(wall+outer)/2,.095,h,outer-wall,black)
    panel(23.057,shops+.34,z,0,-2.62,1.49,'directory')
    if(side<0)box(36.175,shops,wall,26.35,h,.088,black)
    else box(39.82,shops,wall,19.06,h,.088,black)
    for(let i=side<0?0:2;i<7;i++){
      const x=24.88+i*3.747
      box(x,shops,wall+.084,3.713,h-.145,.073,0x645651)
      panel(x,shops+.14,wall+.13,3.6,0,h-.49,
        (['clothes','clothes','window','gallery','deli','cafe','clothes'] as const)[i])
      for(const d of [-1,1])box(x+d*1.72,shops,wall+.165,.053,h,.034,metal)
      box(x,top-.31,wall+.16,3.65,.054,.072,white)
      windows.quad([x-1.81,shops,wall+.18],[x+1.81,shops,wall+.18],
        [x+1.81,top-.36,wall+.18],[x-1.81,top-.36,wall+.18],glass)
    }
    const mid=(wall+edge)/2
    inlay(23.4,49,mid,shops,.41)
    shopWindow(edge,wall,top,side<0)
    box(34.15,shops,edge,7.7,h,.116,0x41464a)
    for(const d of [-1,1]){
      const x=34.15+d*1.89
      panel(x,shops+.24,edge-.065,-3.69,0,h-.54,d>0?'gallery':'clothes')
      box(x,top-.24,edge-.089,3.42,.022,.054,white)
      for(const offset of [-1.25,1.25])box(x+offset,shops,edge-.072,.042,h,.081,metal)
    }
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
      panel(30.134,shops+1.29,v,0,.292,.2,lift==='C'?'liftC':'liftD')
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
      box(30.05,shops+2.25,z,.22,.46,3.01,0x16658a)
      box(29.92,shops+2.688,z,.064,.043,3.06,0x8cdfeb)
      panel(29.93,shops+2.276,z,0,2.78,.41,'liftD')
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
      panel(30.108,shops+2.174,z,0,.61,.129,'liftC')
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
    ceiling(32.3,59,skoneFront,skoneEdge,17.29,false)
    box(45.65,upper-.25,skoneFront,26.7,4.27,.086,0x463d3a)
    box(59,upper,-27.71,.14,4.04,4.06,black)
    panel(58.912,upper+.52,-27.71,0,3.8,2.52,'gallery')
    for(let i=0;i<7;i++){
      const x=36.4+i*3.48
      box(x,upper,skoneFront+.08,3.44,3.86,.091,i%3===0?0xcabab4:0x8e7970)
      panel(x,upper+.16,skoneFront+.134,3.4,0,3.27,
        (['gallery','window','clothes','clothes','deli','cafe','gallery'] as const)[i])
      for(const d of [-1.62,1.62])box(x+d,upper,skoneFront+.18,.034,3.47,.05,metal)
      windows.quad([x-1.65,upper,skoneFront+.19],[x+1.65,upper,skoneFront+.19],
        [x+1.65,upper+3.41,skoneFront+.19],[x-1.65,upper+3.41,skoneFront+.19],glass)
      box(x,upper+3.51,skoneFront+.19,3.45,.049,.12,white)
      box(x,upper,skoneFront+.17,3.42,.09,.11,metal)
    }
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
    inlay(33,58.4,-27.61,upper,.72)
    for(const a of [34.12,35.42]){
      const edge=(t:number):Point=>[a+3.3*t,upper+.006,-22.79-4.82*t-.22*Math.sin(t*7)]
      for(let j=0;j<46;j++){
        const p=edge(j/46),q=edge((j+1)/46)
        art.quad(p,q,[q[0]+.024,q[1],q[2]],[p[0]+.024,p[1],p[2]],j%3===0?0xc2bcb6:0x5c5a54)
      }
      box(a+.85,upper+3.91,-25.99,.045,.02,3.12,white)
    }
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
  box(20,street+2.38,-8.63,.43,.61,3.37,metal)
  signs.face([19.774,-8.63],[1,0],street+2.416,3.25,.514,{letter:'C/D',fascia:true})
  signs.face([20.23,-8.63],[-1,0],street+2.416,3.25,.514,['C/D','Hermannin rantatie','Hermanstads strandväg','↑'])
  for(const d of [-1,1]){
    box(20,street,-8.63+d*1.405,.22,2.38,.185,metal)
    box(19.92,street,-8.63+d*1.258,.21,2.38,.067,black)
    box(19.931,street+1.05,-8.63+d*1.235,.137,.49,.052,metal)
    box(19.91,street+2.303,-8.63+d*.722,.247,.067,1.19,white)
    box(19.94,street+1.49,-8.63+d*1.773,.117,.618,.637,black)
    signs.face([19.877,-8.63+d*1.773],[1,0],street+1.51,.59,.58,'metro')
  }
  for(const [a,b,l,r] of [[-34.87,-31.53,-24.12,-18.95],[-34.87,-28.44,-18.95,-15.75]]){
    tile.quad([a,grade(l),l],[b,grade(l),l],[b,grade(r),r],[a,grade(r),r],0xc2b7aa,[.67,.76,1,1])
    ceiling(a,b,l,r,7.19)
  }
  for(const [a,b,l,r] of [[-34.87,-34.87,-24,-15.75],[-31.53,-31.53,-24,-18.95],
    [-34.87,-28.44,-15.75,-15.75],[-31.53,-28.44,-18.95,-18.95]])
    masonry.quad([a,3.72,l],[b,3.72,r],[b,7.19,r],[a,7.19,l],0x987265,[.63,.67,.95,1])
  for(const [z,d] of [[-18.95,1],[-15.75,-1]]){
    const u=-29.98
    box(u,3.748,z+d*.053,3.08,.177,.087,metal)
    box(u,4.633,z+d*.116,3.042,.059,.058,0xcac6b9)
    box(u,6.78,z+d*.09,3.075,.066,.132,white)
    for(const x of [-31.42,-29.95,-28.58]){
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
    box(x,6.73,-17.35,.032,.46,.033,metal)
    box(x,7.078,-21.12,.061,.061,5.68,white)
  }
  for(const z of [-21.39,-20.56]){
    box(-34.802,4.59,z,.067,1.42,.77,black)
    box(-34.762,4.62,z,.03,1.36,.71,0xf2eee6)
    for(let i=0;i<11;i++)box(-34.743,4.74+i*.103,z,.012,.034,.592-.11*(i%3),i%4?0x364459:0x016799)
    box(-34.743,5.92,z,.012,.098,.69,0xb32c24)
  }
  for(const z of [-17.2,-19.8,-22.3]){
    for(const x of [-34.81,-31.58]){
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
    box(-33.2+sign*1.52,3.93,-23.9,.45,2.62,.084,black)
    box(-33.2+sign*1.22,3.96,-23.81,.105,2.53,.125,metal)
    box(-33.2+sign*1.19,4.64,-23.7,.04,.63,.048,white)
    box(-33.2+sign*.5,3.978,-23.69,.955,.008,.62,0x444545)
  }
  panel(19.757,street+2.435,-8.928,0,2.52,.207,'cd')
  panel(-32.928,3.97+2.435,-24.289,-2.36,0,.207,'b')
  for(const sign of [-1,1]){
    const z=-8.63+sign*2.08
    box(20.3,street,z,.09,4.13,1.41,black)
    panel(20.248,street+.55,z,0,1.23,1.62,'gallery')
    box(20.55,street,z,.08,.28,1.45,metal)
    box(20.55,street+2.28,z,.08,.045,1.45,white)
    box(20.55,street+.018,-8.63+sign*.617,1.09,.009,1.18,0x484441)
    box(21.54,street+.007,-8.63+sign*.6,.68,.007,1.19,0x383c3e)
  }
  for(const z of [-9.48,-7.78])inlay(22.02,59.7,z,street,.54)
  boardAtLevel(42,street+2.93,-8.63,3.46,'toD')
  for(const [x,z,plate] of [[30.17,-12.85,'gallery'],[30.17,-19.12,'gallery'],[63.88,-6.9,'gallery'],
    [63.88,-12.04,'cafe'],[63.88,-14.97,'clothes']] as const){
    box(x,street+.52,z,.17,2.45,2.84,black)
    panel(x-.091,street+.57,z,0,2.73,2.35,plate)
    box(x,street+3,z,.21,.057,2.86,white)
  }
  panel(23.19,street+1.14,-12.94,0,-2.77,1.24,'directory')
  for(const z of [-2.26,-28.21])box(61.5,street+4.08,z,5,10,.08,0x826f65)
  for(const [x,w] of [[26.64,7.28],[61.5,5]]){
    for(const z of [-3.86,-24.2])box(x,street+4.08,z,w,.16,3.68,0x737a7d)
  }
  for(const z of [-17.2,-22.46]){
    const x=23.192
    box(x,street+.14,z,.079,3.54,4.76,black)
    panel(x+.045,street+.34,z,0,-4.53,2.8,z< -20?'window':'deli')
    for(const v of [-2.27,0,2.27])box(x+.091,street+.14,z+v,.041,3.37,.057,metal)
    box(x+.094,street+3.16,z,.073,.046,4.49,white)
    windows.quad([x+.124,street+.21,z-2.27],[x+.124,street+.21,z+2.27],
      [x+.124,street+3.38,z+2.27],[x+.124,street+3.38,z-2.27],glass)
  }
  tiles(20,23,-11.3,-5.96,street)
  tiles(23,30.29,-28.2,-2.27,street)
  tiles(30.29,59,-11.3,-5.96,street)
  tiles(30.29,59,-28.2,-26,street)
  tiles(59,64,-28.2,-2.27,street)
  for(const [l,r] of [[-11.3,-5.96],[-28.2,-26]]){
    ceiling(l===-11.3?20:23,64,l,r,7.27)
    for(const z of [l,r]){
      const s=z===l?-1:1,depth=l===-11.3&&s<0?.68:.18
      windows.quad([30.3,street,z],[59,street,z],[59,street+4.08,z],[30.3,street+4.08,z],0x75889a)
      for(let i=0;i<8;i++){
        const x=32.09375+i*3.5875
        const pane=(i+(s>0?1:0)+(l< -20?2:0))%8
        const shop=(['window','cafe','gallery','clothes','clothes','deli','gallery','clothes'] as const)[pane]
        box(x,street,z+s*(depth+.032),3.59,4.06,.049,black)
        panel(x,street+.21,z+s*depth,-s*3.51,0,3.27,shop)
        box(x,street,z,3.5875,.20,.13,black)
        box(x,street+3.56,z,3.59,.48,.12,black)
        box(x,street+3.50,z,3.4,.046,.16,white)
        box(x-1.79,street,z,.118,4.07,.116,black)
        for(const d of [-1,1])box(x+d*1.12,street,z,.04,3.55,.061,metal)
        if(shop==='gallery'||shop==='window'||shop==='clothes')continue
        box(x,street+.65,z+s*.068,3.38,.16,.13,0x875b38)
        for(let j=0;j<6;j++){
          const w=.12+(j*19+i)%4*.04
          box(x-1.32+j*.52,street+.81,z+s*.098,w,.39-j%3*.081,.12,j%3===1?0xf9eed6:j%2?0xa46243:0x5d858a)
        }
        if(l===-11.3&&i%2===0){
          box(x-1.63,street+2.76,z-s*.344,.08,.56,.63,black)
          for(const d of [-1,1])panel(x-1.63+d*.046,street+2.79,z-s*.344,0,-d*.61,.5,'floor')
        }
      }
    }
  }
  for(const x of [23,59]){
    ceiling(x,x===23?30.29:64,-26,-11.3,7.27)
    const outside=x===23?23:64,inside=x===23?30.29:59
    if(x===23)box(outside,street,-19.75,.11,4.08,16.9,0x827875)
    box(inside,street,-17.01,.11,4.08,11.42,0x574e4c)
    if(x===59){
      for(const z of [-19.8,-16.3,-12.95]){
        box(59.075,street+.43,z,.097,2.91,3.13,black)
        panel(59.132,street+.49,z,0,-3.02,2.77,z< -19?'gallery':z< -16?'directory':'clothes')
        box(59.16,street+3.33,z,.18,.058,3.06,white)
        box(59.08,street+.07,z,.14,.18,3.13,metal)
      }
    }
    for(let i=0;i<8;i++){
      if(x===59&&i>=2&&i<=5)continue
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
    const s=z< -20?1:-1
    box(43.5,street,z,41,4.08,.073,0x8e8380)
    for(const [x,w] of [[26.59,7.16],[61.48,4.94]]){
      const f=z+s*.069
      box(x,street+.08,f,w,3.85,.052,0x342f2b)
      for(const d of [-1,1]){
        const u=x+d*w/4
        panel(u,street+.24,f+s*.036,s*(w/2-.078),0,3.22,d===s?'clothes':'gallery')
        box(u,street+3.52,f+s*.086,w/2-.12,.056,.073,white)
      }
      box(x,street+.12,f+s*.053,.065,3.59,.066,metal)
      box(x,street+.04,f+s*.046,w,.17,.052,metal)
      windows.quad([x-w/2,street+.19,f+s*.092],[x+w/2,street+.19,f+s*.092],
        [x+w/2,street+3.53,f+s*.092],[x-w/2,street+3.53,f+s*.092],glass)
    }
  }
  boardAtLevel(24.28,street+2.55,-8.63,3.95,'routes')
  signs.hanging([26,-12.4],[0,-1],street,3.21,'lift',['C/D','Hermannin rantatie','Hermanstads strandväg','→'],4.08)
  boardAtLevel(57,street+2.55,-8.63,3.38,'toD')
  boardAtLevel(57,street+2.55,-27.1,2.03,'toC')
  for(const bank of banks){
    const {z,side,edge,letter,lift}=bank
    gallery(bank)
    const l=z-half,r=z+half
    tiles(32.3,38,l,r,upper,side<0?'near':'none')
    ceiling(30.29,59,l,r,17.29)
    const inner=z-side*half
    for(const x of [30.29,59]){
      for(const d of [-1,1])box(x,street,z+d*1.394,.135,4.08,.159,0x686563)
    }
    const backdrop=z+side*(half+.26)
    box(44.65,street,backdrop,28.7,side>0?upper-street:shops-street-.14,.08,0x30414a)
    if(side>0)for(const [a,b] of [[30.3,33.48],[36.52,59]])box((a+b)/2,upper,backdrop,b-a,4.01,.08,0x30414a)
    for(let i=0;i<14;i++){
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
    panel(33.05,upper+.41,z+side*1.425,-side*.771,0,1.49,'info')
    box(33.05,upper+1.973,z+side*1.425,.153,.151,.02,black)
    box(33.05,upper+1.994,z+side*1.442,.035,.065,.016,white)
    box(33.05,upper+2.071,z+side*1.442,.035,.029,.016,white)
    signs.face([33.05,z+side*1.28],[0,side],upper+1.93,.89,.147,'tickets')
    for(let i=0;i<8;i++){
      const y=upper+.4+i*.18
      box(33.05,y,z+side*1.275,.8,.168,.025,i===7?0x0278b2:0xe9eff0)
      for(let j=0;j<3;j++)box(32.76+j*.24,y+.095,z+side*1.257,.16,.022,.018,0x335570)
    }
    box(35,upper+2.86,z,3.03,.4,.105,black)
    panel(35,upper+2.883,z-side*.061,-side*2.96,0,.344,side>0?'stadi':'skone')
    signs.face([35,z+side*.06],[0,-side],upper+2.885,2.95,.34,{letter,fascia:true})
    for(const x of [33.8,36.2])box(x,upper+3.26,z,.027,.73,.027,black)
    for(const x of [33.42,36.58]){
      windows.quad([x,upper,inner],[x+(35-x)*.15,upper,inner],[x+(35-x)*.15,upper+2.36,inner],[x,upper+2.36,inner],glass)
      box(x+(35-x)*.15,upper,inner,.047,2.36,.092,metal)
      box(x,upper,inner,.097,2.38,.155,metal)
      box(x,upper+.92,inner+side*.215,.05,.05,.36,metal)
    }
    for(const x of [33.57,36.43]){
      box(x,upper+.08,inner,.22,.141,.15,metal)
      box(x,upper+1.36,inner,.08,.08,.11,x<35?0xc84338:0x43996d)
    }
    for(const x of [34.35,35.65]){
      box(x,upper+.008,inner+side*.4,1.17,.012,.728,0x383c3e)
      box(x,upper+.012,inner+side*.79,1.2,.009,.054,0xf5bd4a)
    }
    for(const [a,b] of [[32.3,33.42],[36.58,38]]){
      screen(a,b,inner,upper,3.99)
      box((a+b)/2,upper,inner,b-a,.16,.13,metal)
    }
    const p=Math.min(edge-side*1.6,inner),q=Math.max(edge-side*1.6,inner)
    box(35,upper-.132,(p+q)/2,3.16,.128,q-p,0xb9b8af)
    box(35,upper+2.36,inner,3.2,.39,.18,0x494e4e)
    for(const d of [-1,1]){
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
      box(48.5,y,inner-side*.031,21,.14,.05,metal)
      for(let j=0;j<7;j++){
        const x=39.48+j*3
        box(x,y+.12,inner-side*.049,2.77,.075,.062,white)
      }
    }
    for(const y of [street+.47,street+1.26,street+3.46])
      box(48.5,y,inner-side*.033,21,.072,.052,metal)
    for(let j=0;j<7;j++){
      const x=39.5+3*j
      box(x,street+.095,inner-side*.031,.086,3.84,.045,black)
      box(x,street+3.39,inner-side*.03,2.76,.054,.041,white)
    }
    const end=63.74
    box(63.842,street+3.08,z,.178,11.02,3.48,0x38434a)
    ceiling(59,end,l,r,17.29)
    for(const v of [l,r]){
      box((59+end)/2,7.27,v,end-59,10.02,.054,0x333e42)
      for(const x of [59.43,60.93,62.43]){
        box(x,7.27,v,.068,10.02,.109,metal)
        for(const y of [7.6,10.69,13.76])box(x+.707,y,v,1.26,2.67,.074,0x596568)
      }
    }
    panel(63.925,street+.62,z,0,2.74,2.24,'directory')
    for(const v of [z-1.41,z+1.41])box(63.883,street+.12,v,.122,2.91,.082,black)
    for(const [y,display] of [[7.67,'window'],[10.71,'gallery'],[13.83,'floor']] as const){
      panel(end,y,z,0,2.83,2.68,display)
      box(end-.14,y-.217,z,.278,.194,2.98,black)
      box(end-.29,y-.165,z,.036,.083,2.86,white)
    }
    for(const [x,y,s] of [[30.3,street,-1],[32.3,upper,1]]){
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
      box(x,upper,inner+side*.24,.12,.94,.13,metal)
      box(x,upper+.87,inner+side*.24,.21,.32,.165,black)
      box(x,upper+1,inner+side*.33,.164,.135,.023,0x1386bc)
      box(x,upper+.9,inner+side*.33,.095,.052,.025,0x9deea7)
    }
    for(const x of [firstComb-.14,secondComb+.14]){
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
    for(const offset of [-1.12,1.12])inlay(32.3,37.87,z+offset,upper,.184)
    for(const v of [l,r]){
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
  rediTransfers({art,windows,tile,tiles,ceiling,panel,inlay})
  const frees=[art.finish(group),windows.finish(group,.22),signs.finish(group),panels.finish(group),()=>map?.dispose()]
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
  return {group,floor,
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
    update:(clock:number)=>moving.update(clock),
    dispose(){moving.dispose();for(const car of cars)car.dispose();for(const f of frees)f();group.removeFromParent()},
  }
}
