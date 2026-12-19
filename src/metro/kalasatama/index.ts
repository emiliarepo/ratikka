import {exitBoard,stationName} from '../stations/wayfinding.js'
import {paint,terrazzo} from '../stations/finishes.js'
import {rediLight} from '../east/platforms.js'
import {Group,Vector3,type Object3D,type Scene} from 'three'
import {Batch,type Point,type Obstacle} from '../stations/frame.js'

const ink=0x202c34,steel=0x71838a,oak=0xdba870
const white=[2,2,2,2]
type Canvas=CanvasRenderingContext2D

function paving(c:Canvas){
  const {stone,noise}=terrazzo()
  c.fillStyle='#777978'
  c.fillRect(0,0,800,1000)
  for(let j=0;j<20;j++)for(let i=-1;i<8;i++){
    const v=Math.floor(177+noise()*10+(j===17?-38:j>=18?20:0))
    c.fillStyle=`rgb(${v},${v-1},${v-5})`
    c.fillRect(i*100+j%2*50,50*j,99,49)
  }
  c.fillStyle='#f9c042'
  c.fillRect(0,830,800,20)
  c.fillStyle='#6b6660'
  c.fillRect(0,994,800,6)
  c.globalAlpha=.38
  c.drawImage(stone.image,0,0,800,1000)
  c.globalAlpha=1
  stone.dispose()
  const shade=c.createLinearGradient(0,0,0,1000)
  shade.addColorStop(0,'#1c202873')
  shade.addColorStop(.35,'#1c202800')
  shade.addColorStop(.8,'#1c202810')
  shade.addColorStop(1,'#1c202842')
  c.fillStyle=shade
  c.fillRect(0,0,800,1000)
}

function lattice(c:Canvas){
  const g=c.createLinearGradient(0,0,12,16)
  g.addColorStop(0,'#25272a')
  g.addColorStop(.74,'#b3ada5')
  g.addColorStop(1,'#696764')
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    c.save()
    c.translate(i*16,j*16)
    c.fillStyle=g
    c.fillRect(0,0,16,16)
    c.fillStyle='#d3cbc6'
    c.fillRect(0,0,16,1)
    c.fillRect(0,0,1,16)
    c.restore()
  }
  for(const p of [0,256]){
    c.fillStyle='#484546'
    c.fillRect(p,0,4,512)
    c.fillRect(0,p,512,4)
    c.fillStyle='#c1bcb4'
    c.fillRect(p,0,2,512)
    c.fillRect(0,p,512,2)
  }
}

function ballast(c:Canvas){
  const {stone,noise}=terrazzo()
  c.fillStyle='#352e2a'
  c.fillRect(0,0,512,512)
  for(let i=0;i<5200;i++){
    const x=noise()*512,y=noise()*512,v=Math.floor(51+noise()*100)
    c.fillStyle=`rgb(${v},${v*.91},${v*.86})`
    c.fillRect(x,y,4+noise()*11,4+noise()*9)
    c.fillStyle='#ebe3ca56'
    c.fillRect(x,y,6,2)
  }
  c.globalAlpha=.08
  c.drawImage(stone.image,0,0)
  stone.dispose()
}

function glazing(c:Canvas){
  c.fillStyle='#f4f4ed'
  c.fillRect(0,0,512,512)
  c.fillStyle='#b8c8cc'
  for(let i=0;i<512;i+=8)c.fillRect(i,0,1.4,512)
  for(let i=0;i<512;i+=128){
    c.fillStyle='#929fa1'
    c.fillRect(i,0,4,512)
    c.fillRect(0,i,512,3)
    c.fillStyle='#fff'
    c.fillRect(i+4,0,2,512)
  }
}

const rows=['name','east','west','street','stairs','C','D','east track','west track','emergency','danger'] as const
type Plate=typeof rows[number]
function signs(c:Canvas,extended:boolean){
  c.textBaseline='middle'
  rows.forEach((row,i)=>{
    const y=i*128
    const text=(s:string,x:number,dy:number,f:string,w:number,col='white')=>{
      c.textAlign='left'
      c.font=f+' Arial'
      c.fillStyle=col
      c.fillText(s,x,y+dy,w)
    }
    const rect=(x:number,dy:number,w:number,h:number,t:string)=>{
      c.fillStyle=t
      c.fillRect(x,y+dy,w,h)
    }
    const blue='#017bbc',black='#1e2732'
    if(row==='name')return stationName(c,y,128,'Kalasatama','Fiskehamnen')
    if(row==='C'||row==='D')return exitBoard(c,y,128,[row,'REDI',row==='C'?'Sköne':'Stadi'],'↓')
    if(row==='stairs'||row==='street')return exitBoard(c,y,128,[extended?'A B':'A','Hermannin rantatie','Hermanstads strandväg'],row==='street'?'↑':'↓')
    const east=row.startsWith('east')
    const fi=east?'Vuosaari   Mellunmäki':'Kivenlahti   Tapiola'
    const sv=east?'Nordsjö   Mellungsbacka':'Stensvik   Hagalund'
    if(row==='emergency'){
      rect(0,0,1024,128,'#05724d')
      c.save()
      c.scale(4,1)
      text('↑',16,61,'bold 120px',92)
      rect(137,20,91,90,'white')
      text('↪',139,63,'bold 110px',90,'#05724d')
      c.restore()
      return
    }
    if(row==='danger'){
      rect(0,0,1024,128,'#f8f6ec')
      text('Pääsy kielletty',58,36,'bold 48px',692,black)
      text('Tillträde förbjudet',58,96,'40px',692,black)
      text('⚡',816,64,'bold 102px',152,'#bf3319')
      return
    }
    if(row.endsWith('track')){
      rect(0,0,1024,65,'#d71c1d')
      rect(0,65,1024,63,'#f7f8f6')
      text('Kalasatama',240,35,'bold 53px',253)
      text('Fiskehamnen',509,35,'53px',275)
      text(fi,708,82,'bold 26px',232,black)
      text(sv,708,112,'26px',232,black)
      rect(961,65,63,63,blue)
      text('→',967,91,'bold 53px',54)
      return
    }
    rect(0,0,1024,128,'#f7f9fa')
    rect(0,0,132,128,blue)
    text(east?'2':'1',34,68,'bold 105px',72)
    text(east?'Itäkeskus':'Keskusta',157,39,'bold 56px',351,black)
    text(east?'Östra centrum':'Centrum',157,97,'49px',351,black)
    text(fi,540,39,'bold 56px',465,black)
    text(sv,540,97,'49px',465,black)
  })
}

function eastEnclosure(art:Batch,bed:Batch,high:boolean){
  const box=art.box.bind(art),mid=-14.01
  for(const s of [-1,1]){
    const rail=s===1?-12.10:-15.95
    bed.quad([51,12.064,rail-1.42],[207,12.064,rail-1.42],[207,12.064,rail+1.42],[51,12.064,rail+1.42],
      0x79716c,undefined,61,1)
    const outer=mid+5.04*s
    box(50.77,13.21,outer+s*.61,.41,4.52,1.42,0x353942)
    box(50.64,17.42,outer+s*1.63,.18,.33,3.54,0x303641)
    box(129,12.68,outer-s*.36,156,.079,.12,0x9ea5a8)
    box(129,16.75,outer-s*.34,156,.11,.14,0x4b5357)
    box(129,12.33,rail-s*1.39,156,.099,.156,0x845322)
    for(let i=0;i<26;i++){
      const a=51+i*6,b=a+6,x=a+3,z=outer-s*.29
      const p=(u:number,y:number,d=0):Point=>[u,y,z-d*s]
      art.quad(p(a,12.05),p(b,12.05),p(b,16.74),p(a,16.74),0x48515a,[.25,.25,.98,.62])
      art.quad(p(a,16.74),p(b,16.74),p(b,17.62),p(a,17.62),0x20262d,[.56,.5,1,1])
      art.quad(p(a,17.62),p(b,17.62),[b,17.86,mid],[a,17.86,mid],0x293442,[1,.91,.52,.57])
      box(x,12.04,z-s*.08,.14,5.25,.17,0x687078)
      const n=high?2:1
      for(let j=0;j<n;j++){
        const u=a+j*6/n
        const ha:Point=[u,16.57,z-s*.21],hb:Point=[u,17.39,z-s*.84],hc:Point=[u,17.66,mid]
        const up=([x,y,z]:Point):Point=>[x,y+.22,z]
        art.quad(ha,hb,up(hb),up(ha),0x7d8a95,[.34,.66,.54,.32])
        art.quad(hb,hc,up(hc),up(hb),0x667784,[.64,.45,.4,.59])
        box(u,12.02,z-s*.155,.134,4.72,.126,0x656f73)
      }
      if(i%2===0){
        box(x+1.51,14.55,z-s*.034,1.49,.72,.034,0x778484)
        for(const d of [1.01,1.62,2.1])box(x+d,14.53,z-s*.063,.06,.78,.062,0x657785)
      }
      art.quad(p(a+.25,13,.08),p(a+.45,13,.08),p(x-.16,16.68,.08),p(x-.36,16.68,.08),0x66757c,[.54,.46,.9,.82])
      if(high||i%2===0){
        const q=(u:number,y:number):Point=>p(u,y,.116)
        art.quad(q(x-.86,16.74),q(x+.83,16.74),q(x+1.45,15.82),q(x-1.32,15.82),
          [0xafb6b2,0xa9aea4,0x495158,0x40464e],[1.68,1.34,.81,.62])
        box(x,16.69,z-s*.17,1.22,.066,.148,0xfffce9)
      }
    }
  }
}

const authoredPlatform=new WeakMap<object,Readonly<{root:Group;parts:readonly Object3D[]}>>()
export function originalKalasatamaCabPlatform(source:object,scene:Scene,landmarks:Group){
  const recorded=authoredPlatform.get(source)
  if(!recorded||recorded.root.parent!==landmarks||recorded.parts.some(x=>x.parent!==recorded.root))return
  let mounted=false
  for(let p:Object3D|null=landmarks;p;p=p.parent)if(p===scene){mounted=true;break}
  if(!mounted)return
  let duplicate=false
  scene.traverse(p=>{if(p!==recorded.root&&p.name===recorded.root.name)duplicate=true})
  if(!duplicate)return recorded
}

export function createKalasatama(quality:'light'|'high',streetA=false,extended=false){
  const group=new Group(),obstacles:Obstacle[]=[]
  group.name='Kalasatama'
  group.position.set(1742,0,-1942)
  group.rotation.y=-Math.atan2(.222,.975)
  group.updateMatrixWorld()
  const world=(x:number,z:number)=>group.localToWorld(new Vector3(x,13.3,z))
  function sheet(w:number,h:number,draw:(c:Canvas)=>void){
    return typeof document==='undefined'?undefined:paint(w,h,draw)
  }
  const floor=sheet(800,1000,paving),atlas=sheet(1024,128*rows.length,c=>signs(c,extended))
  const grid=extended?sheet(512,512,lattice):undefined,stone=extended?sheet(512,512,ballast):undefined
  const roof=extended?sheet(512,512,glazing):undefined
  const wire=extended?sheet(384,384,c=>{
    c.fillStyle='#242728'
    for(let i=0;i<384;i+=16)c.fillRect(i,0,2,384)
    for(let i=0;i<384;i+=64)c.fillRect(0,i,384,3)
  }):undefined
  const local=(p:Point)=>p
  const solid=new Batch(local),letters=new Batch(local,atlas),deck=new Batch(local,floor)
  const grate=new Batch(local,grid),bed=new Batch(local,stone),glass=new Batch(local,roof),net=new Batch(local,wire)
  const box=solid.box.bind(solid)
  function label(x:number,z:number,dx:number,dz:number,y:number,width:number,h:number,plate:Plate){
    const row=rows.indexOf(plate)
    const p=(u:number,v:number):Point=>[x+dx*u*width,y+h*v,z+dz*u*width]
    letters.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[1.34,1.34,1.34,1.34],
      1,.98/rows.length,1-(row+.99)/rows.length)
  }
  function block(u:number,v:number,radius:number){
    const {x,z}=world(u,v)
    obstacles.push({stationId:'1000107',x,z,radius})
  }
  function round(x:number,z:number,base:number,top:number,r:number,R:number,color:number){
    const n=quality==='high'?16:8
    const p=(j:number,y:number,a:number):Point=>[x+a*Math.cos(j*2*Math.PI/n),y,z+a*Math.sin(j*2*Math.PI/n)]
    const light=(k:number)=>.5+.7*Math.sin(Math.PI*k/n)**4+.52*Math.sin(Math.PI*k*2/n)**16
    for(let j=0;j<n;j++)
      solid.quad(p(j,base,r),p(j+1,base,r),p(j+1,top,R),p(j,top,R),color,
        [light(j),light(j+1),light(j+1),light(j)])
  }
  if(extended){
    eastEnclosure(solid,bed,quality==='high')
    const mid=-14.03
    net.quad([-77,12.12,mid],[50,12.12,mid],[50,14.87,mid],[-77,14.87,mid],0xffffff,undefined,127,2.75)
    for(let x=-77;x<51;x+=2.8){
      if(x>20)box(x,12.05,mid,.064,2.82,.072,ink)
      else box(x,14.87,mid,.064,.63,.072,ink)
    }
    for(const y of [12.4,13.21,14.18,14.85])box(-13.5,y,mid,127,.03,.046,ink)
    for(const x of [-63,-40,-12,13,39]){
      box(x,14.39,mid,11.24,.75,.092,ink)
      for(const side of [1,-1])label(x,mid+side*.053,side,0,14.405,11.20,.72,side>0?'east track':'west track')
    }
    box(-13,17.1,mid,128,.15,.23,ink)
    for(const s of [-1,1]){
      const z=mid+s*.061
      solid.quad([-77,17.096,z-.038],[51,17.096,z-.038],[51,17.096,z+.038],[-77,17.096,z+.038],0xffe6a3,white)
    }
  }
  for(const side of [1,-1]){
    const edge=side>0?-10.42:-17.63,back=side>0?-5.47:-22.55
    const v=(inset:number)=>edge+inset*side
    if(!extended)rediLight(solid,v,quality==='high')
    else{
      const rail=side>0?-12.10:-15.95
      bed.quad([-77,12.064,rail-1.42],[51,12.064,rail-1.42],[51,12.064,rail+1.42],[-77,12.064,rail+1.42],
        0xffffff,[.26,.41,.42,.3],50,1)
      bed.quad([-77,11.914,rail-side*1.41],[51,11.914,rail-side*1.41],[51,11.914,-14.03],[-77,11.914,-14.03],
        0x574842,undefined,50,.21)
      box(-13,11.91,v(.19),128,1.19,.31,0x514b47)
      box(-13,13.1,v(.21),128,.197,.42,0xaaa69c)
      for(let x=-76;x<51;x+=1.92){
        box(x,12.08,rail-side*1.35,.116,.34,.1,0x604633)
        box(x,12.1,rail-side*1.14,.11,.08,.42,ink)
      }
      box(-13,12.336,rail-side*1.39,128,.094,.16,0x986125)
      const lip=v(.56)
      box(-13,17.07,lip,128,.23,.09,0x343b40)
      box(-13,17.135,v(3.82),128,.25,.16,0x26373e)
      for(let i=0;i<32;i++){
        const a=-77+i*4,b=a+4,x=a+2
        const pane=(u:number,d:number,h:number):Point=>[u,h,v(d)]
        const lit=i<24?1:.56
        grate.quad(pane(a,-3.50,17.14),pane(b,-3.50,17.14),pane(b,.54,17.14),pane(a,.54,17.14),
          0xffffff,[.61,.62,lit*.48,lit*.52],2,2)
        glass.quad(pane(a,.52,17.74),pane(b,.52,17.74),pane(b,4.92,17.74),pane(a,4.92,17.74),
          0xffffff,[1.15*lit,1.10*lit,.84*lit,.77*lit],1,1)
        box(x,17.35,v(2.67),.097,.21,4.31,0xe3e2d9)
        box(x,17.1,v(3.82),4,.08,.28,0x41525b)
        box(a,17.11,v(2.65),.14,.19,4.31,0x465660)
        for(const t of [-1,1]){
          const p=(k:number,h:number):Point=>[x+k*t,h,v(2.23+k*t*.42)]
          solid.quad(p(0,16.75),p(0,16.79),p(2,17.24),p(2,17.20),0x6a7778)
          solid.quad(pane(x,1.99,17.39),pane(x,2.08,17.39),pane(x+t*2,t*1.52+2.08,17.39),
            pane(x+t*2,t*1.52+1.99,17.39),0x47616d)
        }
        const z=v(2.23)
        round(x,z,16.53,16.72,.208,.31,0x858583)
        round(x,z,16.72,16.72,.31,.36,0x737676)
        round(x,z,16.72,16.84,.36,.36,0xb4bdc1)
        round(x,z,16.84,16.84,.36,0,steel)
        round(x,z,16.53,16.53,.125,.208,0x67696a)
        round(x,z,16.529,16.529,.01,.126,0xffffff)
        if(i%2||a===35)continue
        const d=v(3.43)
        round(a,d,13.3,13.54,.18,.18,0xc1bcb5)
        round(a,d,13.54,17.19,.147,.147,0x384f59)
        round(a,d,17.06,17.20,.184,.184,steel)
        if(quality==='high'){
          box(a+.22,13.31,d,.05,3.8,.05,0xb9c0c1)
          for(const h of [13.52,14.76,16.7])box(a+.17,h,d,.122,.042,.062,steel)
        }
        block(a,d,.19)
      }
      for(const a of [-50,-15,17.4]){
        const z=v(3.4)
        box(a,13.3,z,.43,.075,.46,ink)
        box(a,13.375,z,.48,.67,.5,steel)
        box(a,14.045,z,.48,.13,.495,ink)
        box(a,14.175,z,.51,.055,.515,steel)
        for(let i=-3;i<=3;i++)box(a+i*.062,13.41,z-side*.255,.019,.585,.011,0xb4bdbe)
        block(a,z,.32)
      }
      for(const x of [-57,-17,9,39]){
        box(x,16,v(3.3),.115,.34,.67,ink)
        box(x,16.34,v(3.3),.05,1.06,.05,ink)
        for(const d of [1,-1]){
          label(x+d*.061,v(3.3),0,-d,16.01,.651,.318,'emergency')
        }
      }
      for(const [a,b] of [[-77,-31],[-21,20],[20,33.42],[36.58,50]]){
        const d=v(side>0?4.83:4.49)
        net.quad([a,13.36,d],[b,13.36,d],[b,14.41,d],[a,14.41,d],0xdfe6eb,undefined,b-a,1)
        for(const y of [13.35,14.45])box((a+b)/2,y,d,b-a,.066,.094,steel)
      }
      for(const x of [-55,-33,-17,9,29,45]){
        const d=v(3.05)
        box(x,13.307,d,.24,.007,.24,steel)
        for(let j=0;j<7;j++)box(x+(j-3)*.024,13.314,d,.01,.002,.148,ink)
      }
      const z=v(3.66)
      box(50.36,13.3,z,.32,4.43,2.46,0x7d5342)
      for(let j=0;j<15;j++)box(50.19,13.36+j*.29,z,.04,.016,2.46,0x472a24)
      box(49.94,13.94,v(1.42),.074,.44,1.67,steel)
      label(49.898,v(1.42),0,1,13.966,1.6,.39,'danger')
    }
    const surface=(a:number,b:number,l:number,r:number)=>deck.quad([a,13.3,l],[b,13.3,l],
      [b,13.3,r],[a,13.3,r],0xffffff,undefined,(b-a)/4)
    if(streetA&&side<0){
      surface(-77,-30.56,edge,back)
      surface(-30.56,-22.95,edge,-20.80)
      surface(-22.95,51,edge,back)
    }else surface(-77,51,edge,back)
    // The south screen ends at u=20. The north side meets the mall at v=-22.14.
    const rear=side>0?4.79:4.43
    const opening=(x:number)=>extended&&Math.abs(x-35)<1.61
    if(side>0){
      for(let i=0;i<=15;i++)if(!opening(20+2*i))box(20+2*i,13.3,v(rear),.07,1.18,.07,steel)
      for(const [a,b] of extended?[[20,33.42],[36.58,50]]:[[20,50]])
        for(const h of [13.52,14.01,14.48])box((a+b)/2,h,v(rear),b-a,.055,.07,steel)
    }else{
      for(let x=20;x<51;x+=2)if(!opening(x))box(x,13.3,v(rear),.105,4.57,.14,steel)
      box(35.5,16.98,v(4.37),31,.16,.17,ink)
      box(35.5,16.93,v(4.35),31,.05,.11,0xffefcf)
    }
    // Centres behind the wall bound the back of the aisle with fewer circles.
    for(let x=20;x<=50;x+=1.5)if(!opening(x))block(x,v(rear+1.12),1.25)
    if(side<0)for(let i=0;i<=24;i++){
      const u=-77+i*97/24
      if(!streetA||u< -26.6||u> -22.8)block(u,v(4.54),.31)
    }
    box(50,14.48,v((rear+.34)/2),.07,.055,rear-.34,steel)
    for(const d of [.34,2.56,rear])box(50,13.3,v(d),.07,1.18,.07,steel)
    for(let i=0;i<6;i++)block(50,v(.34+i*.8),.28)
    for(const x of [-65,-41,-9,15,23,40]){
      const z=v(4.07)
      const h=extended?15.7:14.75
      box(x,h,z,6.65,.82,.1,ink)
      label(x,z-side*.055,-side,0,h+.033,6.53,.75,'name')
      for(const d of [-2.9,2.9])box(x+d,extended?h+.82:13.3,z,.075,extended?1.18:1.45,.075,steel)
      if(extended){
        const a=x-2.37,b=x+2.37
        const p=(u:number,h:number):Point=>[u,13.304,v(h)]
        solid.quad(p(a,3.31),p(b,3.31),p(b,4.15),p(a,4.15),0x706c63,[1.36,1.36,.71,.71])
        box(x,13.67,v(3.84),3.7,.056,.065,ink)
      }
      for(let i=-6;i<=6;i++)block(x+i*.5,z,.29)
      for(const d of [-1.52,0,1.52]){
        box(x+d,13.3,v(3.83),.09,.4,.46,steel)
        if(quality==='high')box(x+d,13.78,v(3.84),.055,.15,.37,ink)
      }
      for(let i=0;i<4;i++)box(x,13.7,v(3.59+i*.13),3.72,.07,.117,oak)
      for(let i=0;i<3;i++)box(x,13.83+i*.123,v(4),3.72,.106,.06,oak)
      for(let i=-3;i<=3;i++)block(x+i*.5,v(3.78),.39)
    }
    // A lands beside the pavilion, between the two seating bays.
    const exit=side>0?-24.574:-24.45
    if(!streetA){
    box(exit,13.3,v(4.38),3.46,2.85,.92,ink)
    for(const dir of [-1,1]){
      box(exit+dir*1.65,13.3,v(3.84),.14,2.24,.19,steel)
      box(exit+dir*1.65,15.55,v(3.82),.14,.55,.23,ink)
    }
    box(exit,15.48,v(3.76),3.26,.05,.31,0xffefcf)
    box(exit,15.39,v(3.87),3.02,.08,.14,steel)
    for(const d of [-.74,.74]){
      box(exit+d,13.32,v(3.89),1.43,2.13,.08,0x405962)
      box(exit+d,14.2,v(3.83),1.4,.065,.045,steel)
      box(exit+d,14.82,v(3.84),1.31,.04,.03,0xb7d2d3)
      box(exit+d*.24,14.11,v(3.8),.044,.47,.055,0xc0caca)
      box(exit+d,13.42,v(3.84),1.26,.24,.03,steel)
    }
    label(exit,v(3.9),-side,0,15.55,3.32,.52,'street')
    for(let i=-3;i<=3;i++)block(exit+i*.5,v(4),.27)
    }
    for(const x of extended?[exit,35]:[-55,exit,4,29]){
      for(const d of [1.01,3.75])box(x,16.56,v(d),.04,1.33,.04,steel)
      box(x,15.96,v(2.38),.15,.62,3.38,ink)
      box(x,15.93,v(2.38),.13,.03,3.24,0xfff1cc)
      for(const dir of [-1,1])label(x+dir*.08,v(2.38),0,-dir,16,3.28,.54,x===exit?'stairs':x===35?side>0?'D':'C':side>0?'east':'west')
    }
  }
  const release=[solid,letters,deck].map(batch=>batch.finish(group))
  if(extended){
    release.push(grate.finish(group),glass.finish(group),bed.finish(group),net.finish(group,.96))
  }
  const centre:Point=world(-13,-14).toArray()
  const result={group,centre,obstacles,dispose(){
    authoredPlatform.delete(result)
    group.removeFromParent()
    for(const free of release)free()
    for(const map of [floor,atlas,grid,stone,roof,wire])map?.dispose()
  }}
  if(streetA)authoredPlatform.set(result,Object.freeze({root:group,parts:Object.freeze([...group.children])}))
  return result
}
