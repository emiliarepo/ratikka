import {exitBoard,stationName} from '../stations/wayfinding.js'
import {rediLight} from '../east/platforms.js'
import {CanvasTexture,Group,RepeatWrapping,SRGBColorSpace,Vector3,type Object3D,type Scene} from 'three'
import {Batch,type Point,type Obstacle} from '../stations/frame.js'

const ink=0x202c34,steel=0x71838a,oak=0xc58a50
const rows=['','2   Itäkeskus   Östra centrum','1   Keskusta   Centrum','','','','']

function texture(width:number,height:number,draw:(c:CanvasRenderingContext2D)=>void){
  if(typeof document==='undefined')return
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  draw(canvas.getContext('2d')!)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  map.wrapS=RepeatWrapping
  return map
}

function paving(c:CanvasRenderingContext2D){
  // Four metres along the platform, inner edge at the bottom of the texture.
  c.fillStyle='#827f79'
  c.fillRect(0,0,800,1000)
  for(let i=0;i<8;i++)for(let j=0;j<10;j++){
    const v=176+(i*17+j*11)%9
    c.fillStyle=`rgb(${v},${v-2},${v-7})`
    c.fillRect(i*100+1,j*100+1,98,98)
  }
  c.fillStyle='#f9cd35'
  c.fillRect(0,894,800,25)
  c.fillStyle='#eeeada'
  for(let i=0;i<8;i++)c.fillRect(100*i,950,99,50)
  for(let j=0;j<4;j++){
    c.fillStyle='#817967'
    c.fillRect(0,798+j*18,800,11)
    c.fillStyle='#e6e1d3'
    c.fillRect(0,798+j*18,800,8)
  }
  const shade=c.createLinearGradient(0,0,0,1000)
  shade.addColorStop(0,'#1c202868')
  shade.addColorStop(.6,'#1c202800')
  shade.addColorStop(1,'#1c202820')
  c.fillStyle=shade
  c.fillRect(0,0,800,1000)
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
  const floor=texture(800,1000,paving)
  const atlas=texture(1024,128*rows.length,c=>{
    rows.forEach((text,i)=>{
      if(!i)return stationName(c,0,128,'Kalasatama','Fiskehamnen')
      if(i>=5)return exitBoard(c,i*128,128,[i===5?'C':'D','REDI','REDI'],'↓')
      if(i>=3)return exitBoard(c,i*128,128,[extended?'A B':'A','Hermannin rantatie','Hermanstads strandväg'],i===3?'↑':'↓')
      c.font='bold 76px Arial'
      c.textAlign='center'
      c.textBaseline='middle'
      c.fillStyle='#f5faff'
      c.fillRect(0,i*128,1024,128)
      c.fillStyle='#152e44'
      c.fillText(text,512,i*128+66,950)
    })
  })
  const local=(p:Point)=>p
  const solid=new Batch(local),letters=new Batch(local,atlas),deck=new Batch(local,floor)
  const box=solid.box.bind(solid)
  function label(x:number,z:number,dx:number,dz:number,y:number,width:number,h:number,row:number){
    const p=(u:number,v:number):Point=>[x+dx*u*width,y+h*v,z+dz*u*width]
    letters.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,[1.45,1.45,1.45,1.45],
      1,.98/rows.length,1-(row+.99)/rows.length)
  }
  function block(u:number,v:number,radius:number){
    const {x,z}=world(u,v)
    obstacles.push({stationId:'1000107',x,z,radius})
  }
  for(const side of [1,-1]){
    const edge=side>0?-10.42:-17.63,back=side>0?-5.47:-22.55
    const v=(inset:number)=>edge+inset*side
    rediLight(solid,v,quality==='high')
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
    if(extended){
      for(let i=0;i<24;i++){
        const a=-77+i*97/24,b=a+97/24
        const pane=(u:number,d:number):Point=>[u,17.74,v(d)]
        solid.quad(pane(a,.78),pane(b,.78),pane(b,4.52),pane(a,4.52),0xd9f4ff,
          [1.32,1.22,1.04,1.16])
        for(const d of [1.7,3.54])box((a+b)/2,17.64,v(d),b-a,.085,.064,0x405964)
        box(a,17.57,v(2.62),.095,.148,3.88,steel)
        if(quality==='high'){
          const truss=(u:number,d:number):Point=>[u,17.51,v(d)]
          solid.quad(truss(a,1.07),truss(a,1.19),truss(b,4.40),truss(b,4.28),0x526167)
        }
        if(i%2||Math.abs(a+24)<3.3)continue
        const z=v(3.43),n=quality==='high'?16:8
        const post=(j:number,y:number,r:number):Point=>[a+r*Math.cos(j*2*Math.PI/n),y,z+r*Math.sin(j*2*Math.PI/n)]
        for(const [lo,hi,r,t] of [[13.3,13.55,.18,0xbcc6ca],[13.55,17.15,.146,0x465f68],[17.15,17.6,.184,steel]]){
          for(let j=0;j<n;j++){
            const light=(k:number)=>.7+.58*Math.sin(Math.PI*k/n)**4
            solid.quad(post(j,lo,r),post(j+1,lo,r),post(j+1,hi,r),post(j,hi,r),t,
              [light(j),light(j+1),light(j+1),light(j)])
          }
        }
        block(a,z,.19)
      }
      for(const a of [-51,-13,19]){
        const z=v(3.4)
        box(a,13.3,z,.43,.075,.46,ink)
        box(a,13.375,z,.48,.67,.5,steel)
        box(a,14.045,z,.48,.13,.495,ink)
        box(a,14.175,z,.51,.055,.515,steel)
        for(let i=-3;i<=3;i++)box(a+i*.062,13.41,z-side*.255,.019,.585,.011,0xb4bdbe)
        block(a,z,.32)
      }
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
    for(const x of [-66,-45,-6,13,26,43]){
      const z=v(4.07)
      box(x,14.75,z,6.65,.85,.1,ink)
      label(x,z-side*.055,-side,0,14.8,6.53,.75,0)
      for(const d of [-2.9,2.9])box(x+d,13.3,z,.075,1.45,.075,steel)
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
    label(exit,v(3.9),-side,0,15.55,3.32,.52,3)
    for(let i=-3;i<=3;i++)block(exit+i*.5,v(4),.27)
    }
    for(const x of [-55,exit,4,extended?35:29]){
      for(const d of [1.01,3.75])box(x,16.56,v(d),.04,1.33,.04,steel)
      box(x,15.96,v(2.38),.15,.62,3.38,ink)
      box(x,15.93,v(2.38),.13,.03,3.24,0xfff1cc)
      for(const dir of [-1,1])label(x+dir*.08,v(2.38),0,-dir,16,3.28,.54,x===exit?4:x===35?side>0?6:5:side>0?1:2)
    }
  }
  const release=[solid,letters,deck].map(batch=>batch.finish(group))
  const centre:Point=world(-13,-14).toArray()
  const result={group,centre,obstacles,dispose(){
    authoredPlatform.delete(result)
    group.removeFromParent()
    for(const free of release)free()
    floor?.dispose()
    atlas?.dispose()
  }}
  if(streetA)authoredPlatform.set(result,Object.freeze({root:group,parts:Object.freeze([...group.children])}))
  return result
}
