import {exitBoard,platformStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import {batchArtwork,terrazzo} from '../stations/finishes.js'
import {rediLight} from '../east/platforms.js'
import {Group,Vector3,type Object3D,type Scene} from 'three'
import {Batch,type Point,type Obstacle} from '../stations/frame.js'

const ink=0x202c34,steel=0x71838a,oak=0xd6a675
const white=[2,2,2,2]
type Canvas=CanvasRenderingContext2D

function paving(c:Canvas){
  const {stone,noise}=terrazzo()
  c.fillStyle='#65625b'
  c.fillRect(0,0,800,1000)
  for(let j=0;j<20;j++)for(let i=-1;i<8;i++){
    const v=Math.floor(169+noise()*13+(j===17?-38:j>=18?18:0))
    c.fillStyle=`rgb(${v},${v-1},${v-6})`
    c.fillRect(i*100+j%2*50,50*j,98.8,48.9)
  }
  c.fillStyle='#f6b634'
  c.fillRect(0,830,800,20)
  for(let i=0;i<800;i+=5){
    c.fillStyle='#60401740'
    c.fillRect(i,831,1.3,18)
  }
  c.fillStyle='#5e5654'
  c.fillRect(0,994,800,6)
  c.globalAlpha=.29
  c.drawImage(stone.image,0,0,800,1000)
  c.globalAlpha=1
  stone.dispose()
  const shade=c.createLinearGradient(0,0,0,1000)
  shade.addColorStop(0,'#1c2028bc')
  shade.addColorStop(.26,'#1c202839')
  shade.addColorStop(.46,'#fffada11')
  shade.addColorStop(.8,'#1c202806')
  shade.addColorStop(1,'#1c20283b')
  c.fillStyle=shade
  c.fillRect(0,0,800,1000)
  for(const x of [-400,400,1200]){
    const pool=c.createRadialGradient(x,510,8,x,510,434)
    pool.addColorStop(0,'#fff8df55')
    pool.addColorStop(.44,'#fff6dd23')
    pool.addColorStop(1,'#fff6dd00')
    c.fillStyle=pool
    c.fillRect(0,0,800,1000)
  }
}

function lattice(c:Canvas){
  const g=c.createLinearGradient(3,3,14,14)
  g.addColorStop(0,'#332f2c')
  g.addColorStop(.7,'#8e8a85')
  g.addColorStop(1,'#5b5956')
  for(let i=0;i<32;i++)for(let j=0;j<32;j++){
    c.save()
    c.translate(i*16,j*16)
    c.fillStyle=g
    c.fillRect(0,0,16,16)
    c.fillStyle='#251f1e'
    c.fillRect(1,1,13,6)
    c.fillRect(1,6,6,8)
    c.fillStyle='#d3cbc6'
    c.fillRect(0,0,16,1.75)
    c.fillRect(0,0,1.75,16)
    c.restore()
  }
  for(const p of [0,256]){
    c.fillStyle='#332f2e'
    c.fillRect(p,0,6,512)
    c.fillRect(0,p,512,6)
    c.fillStyle='#c1bcb4'
    c.fillRect(p,0,3,512)
    c.fillRect(0,p,512,3)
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
  c.fillStyle='#fffcf2'
  c.fillRect(0,0,512,512)
  c.fillStyle='#adbdc0'
  for(let i=0;i<512;i+=8)c.fillRect(i,0,1.4,512)
  for(let i=0;i<512;i+=128){
    c.fillStyle='#929fa1'
    c.fillRect(i,0,4,512)
    if(i===0||i===384)c.fillRect(0,i,512,3)
    c.fillStyle='#fff'
    c.fillRect(i+4,0,2,512)
  }
}

const rows=['name','east','west','street','stairs','C','D','east track','west track','emergency','danger','south','north','stop','access','north AB','north mall','south AB','south mall'] as const
type Plate=typeof rows[number]
function signs(c:Canvas,extended:boolean){
  c.textBaseline='middle'
  rows.forEach((row,i)=>{
    const y=i*128
    const text=(s:string,x:number,dy:number,f:string,w:number,col='white')=>{
      c.textBaseline=row==='east'||row==='west'?'middle':'alphabetic'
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
    if(row==='C'||row==='D')return exitBoard(c,y,128,[row,'REDI',row==='C'?'Sköne':'Stadi',['bus']],'↓',0,1024,128,'escalator')
    const ab=extended?'A B':'A'
    if(row==='stairs'||row==='street')return exitBoard(c,y,128,[ab,'Hermannin rantatie','Hermanstads strandväg'],row==='street'?'↑':'↓',0,1024,128,extended)
    if(row.startsWith('north')||row.startsWith('south')){
      const north=row.startsWith('north')
      const left=[ab,'Hermannin rantatie','Hermanstads strandväg',['tram']] as const
      const right=[north?'C':'D','REDI',north?'Sköne':'Stadi',['bus']] as const
      stationName(c,y,64,'Kalasatama','Fiskehamnen',1024,16.7,true)
      if(row.endsWith('AB'))exitBoard(c,y+64,64,left,north?'→':'←',0,1024,62,true)
      else if(row.endsWith('mall'))exitBoard(c,y+64,64,right,north?'←':'→',0,1024,62,true)
      else platformStrip(c,y+64,64,left,right,!north,1024,8.35)
      return
    }
    if(row==='access'){
      rect(0,0,1024,128,'#f8f6ec')
      signSymbol(c,'↓',0,y,128)
      signSymbol(c,'escape',132,y,128)
      text('Hätäuloskäynti',300,56,'bold 48px',675,black)
      text('Nödutgång',300,111,'46px',675,black)
      return
    }
    if(row==='stop'){
      rect(0,0,1024,128,'#f8f6ec')
      signSymbol(c,'↓',0,y,512,56)
      rect(512,0,512,56,'#bf2218')
      c.save()
      c.scale(8,1)
      text('STOP',67,41,'bold 28px',57)
      for(const [j,s] of ['Hätäpysäytys','Nödstopp','Emergency stop'].entries())
        text(s,6,77+j*22,'bold 15px',113,black)
      c.restore()
      return
    }
    const east=row.startsWith('east')
    const fi=east?'Vuosaari / Mellunmäki':'Tapiola / Kivenlahti'
    const sv=east?'Nordsjö / Mellungsbacka':'Hagalund / Stensvik'
    if(row==='emergency'){
      signSymbol(c,'escapeUp',0,y,512,128)
      signSymbol(c,'escape',512,y,512,128)
      return
    }
    if(row==='danger'){
      rect(0,0,1024,128,'#f8f6ec')
      text('Pääsy kielletty',58,56,'bold 45px',692,black)
      text('Tillträde förbjudet',58,108,'40px',692,black)
      c.save()
      c.translate(879,y+63)
      c.scale(2,1)
      c.strokeStyle='#c12422'
      c.lineWidth=7
      c.beginPath();c.arc(0,0,50,0,Math.PI*2);c.stroke()
      c.beginPath();c.moveTo(-35,35);c.lineTo(35,-35);c.stroke()
      c.restore()
      return
    }
    if(row.endsWith('track')){
      stationName(c,y,64,'Kalasatama','Fiskehamnen',1024,35,true)
      rect(0,64,1024,64,'#efeee9')
      text(fi,839,90,'bold 24px',141,black)
      text(sv,839,116,'24px',141,black)
      signSymbol(c,'→',993,y+64,31,64)
      return
    }
    rect(0,0,1024,128,'#f7f9fa')
    rect(0,0,132,128,blue)
    text(east?'1':'2',34,68,'bold 105px',72)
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
    box(50.77,13.21,outer+s*.98,.41,4.52,.68,0x353942)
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
      if(!high)box(x,12.04,z-s*.08,.14,5.25,.17,0x687078)
      const n=high?2:1
      for(let j=0;j<n;j++){
        const u=a+j*6/n
        const ha:Point=[u,16.57,z-s*.21],hb:Point=[u,17.18,z-s*.84],hc:Point=[u,17.35,mid]
        const up=([x,y,z]:Point):Point=>[x,y+.22,z]
        art.quad(ha,hb,up(hb),up(ha),0x7d8a95,[.34,.66,.54,.32])
        const shift=([x,y,z]:Point):Point=>[x+.12,y,z]
        art.quad(ha,hb,shift(hb),shift(ha),0x5d686e)
        art.quad(hb,hc,shift(hc),shift(hb),0x586673)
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
  const group=new Group(),obstacles:Obstacle[]=[],crowdObstacles:Obstacle[]=[]
  group.name='Kalasatama'
  group.position.set(1742,0,-1942)
  group.rotation.y=-Math.atan2(.222,.975)
  group.updateMatrixWorld()
  const world=(x:number,z:number)=>group.localToWorld(new Vector3(x,13.3,z))
  function sheet(w:number,h:number,draw:(c:Canvas)=>void){
    return typeof document==='undefined'?undefined:batchArtwork(w,h,draw)
  }
  const floor=sheet(800,1000,paving),atlas=sheet(1024,128*rows.length,c=>signs(c,extended))
  const grid=extended?sheet(512,512,lattice):undefined,stone=extended?sheet(512,512,ballast):undefined
  const roof=extended?sheet(512,512,glazing):undefined
  const wire=extended?sheet(384,384,c=>{
    c.fillStyle='#181b1c'
    for(let i=0;i<384;i+=16)c.fillRect(i,0,2,384)
    for(let i=0;i<384;i+=32)c.fillRect(0,i,384,2)
  }):undefined
  const local=(p:Point)=>p
  const solid=new Batch(local),letters=new Batch(local,atlas)
  const deck=new Batch(local,floor,undefined,([x,,z])=>[(x+77)/4,z> -14?(z+10.42)/4.95:(-17.63-z)/4.92])
  const grate=new Batch(local,grid),bed=new Batch(local,stone),glass=new Batch(local,roof),net=new Batch(local,wire)
  const box=solid.box.bind(solid)
  function label(x:number,z:number,dx:number,dz:number,y:number,width:number,h:number,plate:Plate){
    const row=rows.indexOf(plate)
    const p=(u:number,v:number):Point=>[x+dx*u*width,y+h*v,z+dz*u*width]
    letters.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,plate.endsWith('track')?[.71,.73,.92,.89]:[1,1,1,1],
      1,.98/rows.length,1-(row+.99)/rows.length)
  }
  function block(u:number,v:number,radius:number,targets=obstacles){
    const {x,z}=world(u,v)
    targets.push({stationId:'1000107',x,z,radius})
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
    net.quad([-77,12.12,mid],[50,12.12,mid],[50,14.01,mid],[-77,14.01,mid],0xffffff,undefined,127,1.89)
    for(let x=21;x<51;x+=2.8)box(x,12.05,mid,.064,1.95,.072,ink)
    for(const y of [12.4,13.21,14.01])box(-13.5,y,mid,127,.03,.046,ink)
    for(const x of [-63,-40,-12,13,39]){
      for(const d of [-5.64,5.64]){
        box(x+d,12.04,mid,.063,3.14,.078,ink)
        box(x+d,12.11,mid,.113,.17,.126,steel)
      }
      box(x,14.46,mid,11.22,.658,.092,ink)
      for(const side of [1,-1])label(x,mid+side*.053,side,0,14.476,11.18,.626,side>0?'east track':'west track')
    }
    for(let x=-66;x<=47;x+=16){
      box(x,12.59,mid,.49,.21,.067,ink)
      for(const side of [1,-1])label(x,mid+side*.039,side,0,12.6,.47,.19,'danger')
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
      for(let x=-76;x<51;x+=1.92){
        box(x,12.08,rail-side*1.35,.116,.34,.1,0x604633)
        box(x,12.1,rail-side*1.14,.11,.08,.42,ink)
      }
      box(-13,12.336,rail-side*1.39,128,.094,.16,0x986125)
      if(quality==='high')for(let j=246;j<443;j++){
        const x=207-(j+.5)*.64
        for(const z of [rail-.76,rail+.76]){
          box(x,12.085,z,.171,.025,.31,0x413c34)
          for(const d of [-.091,.091])box(x,12.11,z+d,.077,.037,.058,0x564738)
        }
      }
      const lip=v(.56)
      box(-13,17.07,lip,128,.23,.09,0x343b40)
      box(-13,17.135,v(3.82),128,.25,.16,0x26373e)
      for(let i=0;i<32;i++){
        const a=-77+i*4,b=a+4,x=a+2
        const pane=(u:number,d:number,h:number):Point=>[u,h,v(d)]
        const lit=i<24?1:.72
        const glow=1.04+.18*Math.cos(2.06*i)
        for(const d of [-3.32,-2.36,-1.4,-.44])box(a,17.114,v(d+.47),.03,.024,.91,0x675f5a)
        grate.quad(pane(a,-3.50,17.14),pane(b,-3.50,17.14),pane(b,.54,17.14),pane(a,.54,17.14),
          0xffffff,[.69,.75,lit*glow,lit*.91],1.5,1.5)
        glass.quad(pane(a,.52,17.74),pane(b,.52,17.74),pane(b,4.92,17.74),pane(a,4.92,17.74),
          0xffffff,[lit*1.54,lit*1.4,lit*1.15,lit*.98],1,1)
        box(x,17.35,v(2.67),.097,.21,4.31,0xf3f1e9)
        box(x,17.1,v(3.82),4,.08,.28,0x41525b)
        box(x,17.23,v(2.23),.065,.16,3.38,0x37484e)
        box(a,17.11,v(2.65),.14,.19,4.31,0x465660)
        box(a,17.28,v(2.65),.065,.45,4.31,0xdddacf)
        for(const t of [-1,1]){
          const p=(k:number,h:number):Point=>[x+k*t,h,v(2.23+k*t*.42)]
          solid.quad(p(0,16.75),p(0,16.79),p(2,17.24),p(2,17.20),0x6a7778)
          solid.quad(pane(x,1.99,17.39),pane(x,2.08,17.39),pane(x+t*2,t*1.52+2.08,17.39),
            pane(x+t*2,t*1.52+1.99,17.39),0x47616d)
        }
        if(quality==='high'&&i%4===3){
          const z=v(.82)
          box(x-.46,16.98,z,.31,.069,.72,steel)
          round(x-.46,z,16.77,17,.133,.088,0xd4d8d5)
          round(x-.46,z,16.69,16.77,.061,.126,0x181e29)
          round(x-.46,z,16.69,16.69,.061,0,ink)
        }
        const z=v(2.23)
        round(x,z,16.53,16.72,.208,.31,0x858583)
        round(x,z,16.72,16.72,.31,.36,0x737676)
        round(x,z,16.72,16.84,.36,.36,0xb4bdc1)
        round(x,z,16.84,16.84,.36,0,steel)
        round(x,z,16.53,16.53,.125,.208,0x67696a)
        round(x,z,16.529,16.529,.01,.126,0xffffff)
        if(i%2||a===35||a===-29)continue
        const d=v(3.43)
        round(a,d,13.306,13.334,.24,.221,0xb0aaa2)
        round(a,d,13.334,13.54,.159,.159,0xaea9a3)
        round(a,d,13.54,17.19,.147,.147,0x293f47)
        round(a,d,17.06,17.20,.184,.184,steel)
        if(quality==='high'){
          round(a+.22,d,13.31,17.16,.025,.025,0xb9c0c1)
          box(a+.17,17.105,v(3.62),.138,.064,.43,steel)
          for(const h of [13.52,14.76,16.7])box(a+.17,h,d,.122,.042,.062,steel)
        }
        block(a,d,.19)
      }
      for(const a of [-53,-13,19]){
        const z=v(3.43)
        for(const d of [-1,1]){
          const u=a+d*.293
          round(u,z,13.93,14.21,.118,.141,0xc0c1be)
          round(u,z,14.21,14.21,.14,.12,0xe1e0df)
          round(u,z,14.17,14.21,.114,.12,0x36393a)
          round(u,z,14.17,14.17,.114,0,ink)
          block(u,z,.13)
        }
        box(a+.32,15.77,z,.101,.63,.54,ink)
        box(a+.32,16.39,z,.048,.8,.046,ink)
        for(const d of [1,-1])label(a+.32+d*.054,z,0,-d,15.79,.511,.59,'stop')
        box(a,14.42,z-side*.161,.184,.284,.085,0x973330)
        box(a,14.49,z-side*.215,.122,.125,.054,0xe04831)
      }
      for(const x of [-57,-17,9,39]){
        box(x,16,v(3.3),.115,.34,.67,ink)
        box(x,16.34,v(3.3),.05,1.06,.05,ink)
        for(const d of [1,-1])label(x+d*.061,v(3.3),0,-d,16.01,.651,.318,'emergency')
      }
      for(const [a,b] of [[-77,-31],[-21,20]]){
        const d=v(side>0?4.83:4.49)
        net.quad([a,13.36,d],[b,13.36,d],[b,14.41,d],[a,14.41,d],0xf3f0e2,undefined,b-a,1.8)
        for(const y of [13.35,14.45])box((a+b)/2,y,d,b-a,.066,.094,steel)
      }
      for(const x of [-55,-33,-17,9,29,45]){
        const d=v(3.05)
        box(x,13.307,d,.24,.007,.24,steel)
        for(let j=0;j<7;j++)box(x+(j-3)*.024,13.314,d,.01,.002,.148,ink)
      }
      const z=v(3.66)
      box(50.36,13.3,z,.32,4.43,2.52,0x845d4b)
      for(let j=0;j<17;j++){
        box(50.19,13.36+j*.26,z,.027,.014,2.52,0x472a24)
        if(quality==='high')for(const dz of [-.84,0,.84])box(50.18,13.47+j*.26,z+dz,.032,.016,.023,steel)
      }
      box(50.09,13.31,v(2.29),.23,4.03,.21,steel)
      box(50.14,16.72,v(1.48),.17,.23,1.58,0x353942)
      for(const h of [15.91,16.36])box(50.034,h,v(2.14),.12,.192,.15,0xfff5e1)
      box(49.94,13.94,v(1.42),.074,.44,1.67,steel)
      label(49.898,v(1.42),0,1,13.966,1.6,.39,'danger')
      for(const d of [1.71,2.08])box(49.98,16.79,v(d),.075,.63,.075,ink)
      box(49.98,16.34,v(1.88),.51,.49,.54,steel)
      box(49.71,16.42,v(1.88),.044,.32,.32,ink)
      box(-75.48,13.3,v(2.36),.12,3,2.03,0x283c42)
      for(const d of [1.92,2.8]){
        box(-75.414,13.41,v(d),.023,2.28,.815,0x435f63)
        box(-75.38,14.32,v(d),.04,.062,.81,steel)
        box(-75.36,14.26,v(d+Math.sign(2.36-d)*.32),.041,.51,.041,steel)
      }
      label(-75.40,v(2.36),0,-1,15.83,1.92,.319,'access')
      for(const x of [20.1,50.09])box(x,13.3,v(4.81),.115,4.4,.15,steel)
    }
    function surface(a:number,b:number,l:number,r:number){
      const light=(x:number)=>extended?.75+(x+77)*.0014:1
      deck.quad([a,13.3,l],[b,13.3,l],[b,13.3,r],[a,13.3,r],0xffffff,[light(a),light(b),light(b),light(a)])
    }
    if(streetA&&side<0){
      const left=-30.56,right=-22.95,aisle=-20.8
      surface(-77,left,edge,back)
      surface(left,right,edge,aisle)
      surface(right,51,edge,back)
      for(let u=left;u<right;u+=.8)block(u,aisle-.45,.47,crowdObstacles)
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
      const z=v(4.08),h=extended?15.7:14.75,w=extended?4.18:6.65,H=extended?.52:.82
      box(x,h,z,w,H,.087,ink)
      const strip:Plate=side>0?
        x< -25?'south AB':x>35?'south mall':'south':
        x< -25?'north AB':x>35?'north mall':'north'
      label(x,z-side*.049,-side,0,h+.016,w-.043,H-.032,extended?strip:'name')
      for(const d of [-1,1])box(x+d*(w/2-.23),h+H,z,.037,17.51-h-H,.042,steel)
      const d=v(3.86)
      if(extended){
        const p=(u:number,h:number):Point=>[u,13.304,v(h)]
        solid.quad(p(x-2,3.4),p(x+2,3.4),p(x+2,4.16),p(x-2,4.16),0x6d6963,[1.22,1.19,.63,.68])
      }
      box(x,13.609,d,3.61,.075,.105,ink)
      for(const u of [-1.52,0,1.52]){
        box(x+u,13.304,d,.14,.317,.113,steel)
        box(x+u,13.59,d,.087,.11,.44,ink)
      }
      for(let i=-3;i<=3;i++){
        const u=x+i*.523
        for(let j=0;j<4;j++)box(u,13.717-j*.008,v(3.61+j*.118),.509,.047,.111,oak)
        for(let j=0;j<3;j++)box(u,13.77+j*.132,v(4.018+j*.037),.51,.123,.052,oak)
        block(u,d,.359)
      }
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
    for(const x of extended?[exit+1.91,33.24]:[-55,exit,4,29]){
      const h=extended?16.23:15.96
      for(const d of [1.01,3.75])box(x,h+.49,v(d),.04,17.74-h-.49,.04,steel)
      box(x,h,v(2.38),.15,.49,3.02,ink)
      box(x,h-.03,v(2.38),.13,.03,2.94,0xfff1cc)
      for(const dir of [-1,1])label(x+dir*.08,v(2.38),0,-dir,h+.025,2.948,.433,extended?x<0?'stairs':side>0?'D':'C':x===exit?'stairs':side>0?'east':'west')
    }
  }
  const release=[solid,letters,deck].map(batch=>batch.finish(group))
  if(extended){
    release.push(grate.finish(group),glass.finish(group),bed.finish(group),net.finish(group,.96))
  }
  const centre:Point=world(-13,-14).toArray()
  const result={group,centre,obstacles,crowdObstacles,dispose(){
    authoredPlatform.delete(result)
    group.removeFromParent()
    for(const free of release)free()
    for(const map of [floor,atlas,grid,stone,roof,wire])map?.dispose()
  }}
  if(streetA)authoredPlatform.set(result,Object.freeze({root:group,parts:Object.freeze([...group.children])}))
  return result
}
