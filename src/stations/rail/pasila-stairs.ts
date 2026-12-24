import {BufferAttribute,CanvasTexture,DataTexture,DynamicDrawUsage,InstancedMesh,LinearMipmapLinearFilter,Matrix4,Mesh,MeshBasicMaterial,MeshPhongMaterial,DoubleSide,
  RepeatWrapping,SRGBColorSpace,type Group} from 'three'
import {Batch,paint,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck} from './access.js'
import {LIST,WIDTH} from './departures.js'
import type {Work} from './ground-cuts.js'
import {BELT,moving,type Walker} from './moving-stair.js'
import {PASILA_LOW as LOW,PASILA_PORCH as PORCH,PASILA_RUN as RUN,PASILA_TOP as TOP,doorsOf,footOf,type Tube} from './pasila-plan.js'
import type {Clock} from './stair-vault.js'
import {glowing,type StationBatch} from './station-batch.js'

type Place=(u:number,v:number,h:number)=>Point

const GAP=.06
/** The middle of the escalator, which runs up, and of the fixed stairs beside it. */
export const pasilaLanes=({step,width}:Tube)=>({up:step-width/2+BELT/2+.02,down:step+(BELT+GAP)/2,stairs:width-BELT-GAP})

// Along the way, metres from the first step.
const RISE=(TOP-LOW)/RUN,FOOT=0,HEAD=RUN,DOORS=-PORCH,stairs=(v:number)=>LOW+Math.max(0,v)*RISE
const WALL=.2,HIGH=3.05
const roof=(v:number)=>stairs(v)+HIGH,belly=(v:number)=>Math.max(LOW-.06,stairs(v)-.6)
/** Where the belly leaves the platform. */
const LIFT=FOOT+.54/RISE
const steel=0xaeb2b1,brushed=0xc6c8c4,dark=0x2f3437,white=0xdcdcd6,lining=0xc9cbc7
const MIDDLE=.5,LEAF=2.16
/** Seconds that doors stay open after the last person. */
const HOLD=1.6

/** One repeat of the cladding, 2.4 m square: four pressed panels of soft holes in a net of silver metal. */
function* cells():Work<DataTexture>{
  const n=256,count=9,data=new Uint8Array(n*n*4)
  const seed=(i:number,j:number,k:number)=>{
    const a=Math.sin(((i+count)%count*127.1+(j+count)%count*311.7+k*74.7)%6283)*43758.5453
    return a-Math.floor(a)
  }
  const spots=Array.from({length:count*count},(_,at)=>{
    const i=at%count,j=Math.floor(at/count),turn=seed(i,j,3)*Math.PI
    return {x:.16+.68*seed(i,j,1),y:.16+.68*seed(i,j,2),c:Math.cos(turn),s:Math.sin(turn),long:1+.75*seed(i,j,4),size:.8+.4*seed(i,j,5)}
  })
  for(let y=0;y<n;y++){
    if(y%24===0)yield
    for(let x=0;x<n;x++){
      const px=(x+.5)/n*count,py=(y+.5)/n*count,ci=Math.floor(px),cj=Math.floor(py)
      let first=9,second=9,low=0
      for(let j=cj-1;j<=cj+1;j++)for(let i=ci-1;i<=ci+1;i++){
        const q=spots[(i+count)%count+(j+count)%count*count],dx=px-i-q.x,dy=py-j-q.y
        const a=dx*q.c+dy*q.s,b=dy*q.c-dx*q.s,d=Math.hypot(a/q.long,b)*q.size
        if(d<first){second=first;first=d;low=dy}else if(d<second)second=d
      }
      // The net is widest where holes are far apart. Holes are dark at the top and catch light at the bottom.
      const net=second-first,hole=Math.min(1,Math.max(0,(net-.13)/.12))
      const bevel=Math.max(0,1-Math.abs(net-.13)/.09)*(low>0?.17:-.2)
      const seam=Math.min(x%(n/2),n/2-1-x%(n/2),y%(n/2),n/2-1-y%(n/2))<1?.72:1
      const light=Math.round(255*seam*Math.max(.08,Math.min(1,(.8+bevel)*(1-hole)+(.27-.5*low)*hole)))
      const at=(y*n+x)*4
      data[at]=light;data[at+1]=light;data[at+2]=Math.min(255,light+2);data[at+3]=255
    }
  }
  const map=new DataTexture(data,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  return map
}

const ROW=96,PRINT=1024,SHEET=ROW*5
/** The blue band over the doors: the ways to the hall, and the way to the lift beside the tube. */
function lettering(){
  const canvas=document.createElement('canvas')
  canvas.width=PRINT;canvas.height=SHEET
  const c=canvas.getContext('2d')
  if(!c)throw Error('The signs of Pasila require a 2D canvas context')
  c.fillStyle='#14357f';c.fillRect(0,0,PRINT,SHEET)
  c.fillStyle=c.strokeStyle='#fff';c.lineWidth=8;c.lineCap='round';c.lineJoin='round'
  const arrow=(x:number,y:number,turn:number)=>{
    c.save();c.translate(x,y);c.rotate(turn);c.beginPath()
    c.moveTo(0,27);c.lineTo(0,-27);c.moveTo(-20,-7);c.lineTo(0,-27);c.lineTo(20,-7);c.stroke();c.restore()
  }
  const text=(value:string,x:number,y:number,size:number,weight=700)=>{c.font=weight+' '+size+'px Arial';c.fillText(value,x,y)}
  const vehicle=(x:number,y:number,tall:boolean)=>{
    c.fillRect(x,y+(tall?14:22),44,tall?56:44)
    c.fillStyle='#14357f';c.fillRect(x+7,y+(tall?22:29),30,18);c.fillStyle='#fff'
    c.fillRect(x+4,y+(tall?72:67),10,8);c.fillRect(x+30,y+(tall?72:67),10,8)
  }
  for(const [row,tracks] of ['1–11','1–10'].entries()){
    const y=row*ROW
    arrow(44,y+48,0)
    vehicle(100,y,true);vehicle(164,y,false)
    c.font='700 23px Arial';c.fillText('TAXI',232,y+57)
    for(const [i,name] of ['Raiteet','Spår','Tracks'].entries())text(name,326,y+31+i*26,25,i?400:700)
    text(tracks,440,y+76,78)
  }
  for(const [row,side] of [1,-1].entries()){
    const y=(row+2)*ROW,x=side>0?0:180
    arrow(side>0?44:300,y+48,side*Math.PI/4)
    // A lift with people in it, and a wheelchair.
    c.lineWidth=6;c.strokeRect(x+100-(side>0?0:148),y+16,64,64);c.lineWidth=8
    for(const q of [118,146]){const at=x+q-(side>0?0:148);c.beginPath();c.arc(at,y+35,6,0,7);c.fill();c.fillRect(at-6,y+44,12,28)}
    const w=x+214-(side>0?0:148)
    c.beginPath();c.arc(w-4,y+20,7,0,7);c.fill()
    c.lineWidth=6;c.beginPath();c.arc(w+4,y+60,20,-2.2,2.6);c.moveTo(w-4,y+30);c.lineTo(w-2,y+54);c.lineTo(w+22,y+54);c.lineTo(w+32,y+78);c.stroke();c.lineWidth=8
  }
  for(const [i,letter] of ['A','B','C'].entries())text(letter,18+i*ROW,ROW*4+77,82)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  return map
}

/** Letters that tell where along a platform the coaches stop, hall end first. */
export const pasilaSectors=[-167,-236,-303] as const

/**
 * The covered ways between the platforms and the hall of Pasila, from the photographs in docs/ring-stations.md:
 * an escalator and stairs in a tube of pressed metal under green glass, with steel doors on the platform.
 */
export function* pasilaStairs(tubes:readonly Tube[],root:Group,m:StationBatch,frame:LinePose,point:Place,letters:readonly {u:number,v:number,h:number}[]){
  const cover=new Batch(),covering:number[]=[],print=new Batch(),printing:number[]=[],glass=new Batch(),screens:Clock[]=[]
  const box=(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>m.axis(frame,u,h,-v,w,t,d,colour)
  /** A part of the lettering that faces north, towards people who come along the platform, or south. */
  function sign(u:number,v:number,h:number,w:number,t:number,[x,y,width,height]:readonly number[],south=false){
    const s=south?1:-1,at=(a:number,b:number)=>point(u+s*a*w/2,v,h+b*t/2)
    print.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),0xffffff)
    const l=x/PRINT,r=(x+width)/PRINT,high=1-y/SHEET,low=1-(y+height)/SHEET
    printing.push(l,low,r,low,r,high,l,high)
  }
  const ways:{tube:Tube,walk:ReturnType<typeof accessDeck>,belt:ReturnType<typeof moving>,shell:number,open:number,seen:number}[]=[]
  const leaf=new Batch(),pane=new Batch(),own:LinePose={x:0,y:0,z:0,tx:0,tz:1}
  // The leaf stands on its hinge and reaches one metre along x.
  for(const x of [-.045,-.955])leaf.axis(own,x,LEAF/2,0,.09,LEAF,.05,brushed)
  for(const [h,t] of [[.09,.18],[LEAF-.05,.1]])leaf.axis(own,-.5,h,0,.82,t,.05,brushed)
  for(const d of [-.06,.06]){
    leaf.post([.87,.75,d],.017,.75,0xe4e5e1,.017,6)
    for(const h of [.8,1.45])leaf.axis(own,-.87,h,d/2,.03,.03,.06,0xe4e5e1)
  }
  pane.axis(own,-.5,LEAF/2,0,.84,LEAF-.24,.012,0x6d8285)
  for(const h of [1.02,1.46])for(let i=0;i<7;i++)leaf.axis(own,-.17-i*.11,h,0,.05,.05,.016,0xe8ebe8)
  yield
  for(const tube of tubes){
    yield
    const {id,step,car,width,tracks}=tube,half=width/2,shell=half+WALL,lanes=pasilaLanes(tube),foot=footOf(tube)
    const at=(du:number,v:number,h:number)=>point(step+du,foot+v,h)
    const local:LinePose={...frame,x:frame.x-frame.tx*foot,z:frame.z-frame.tz*foot}
    const box=(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink)=>m.axis(local,u,h,-v,w,t,d,colour)
    const walk=accessDeck({id,points:[at(lanes.down-step,FOOT,LOW),at(lanes.down-step,HEAD,TOP)],steps:50,width:lanes.stairs,covered:false},m)
    const belt=moving({id:id+'-ylös',up:true},at(lanes.up-step,FOOT,LOW),at(lanes.up-step,HEAD,TOP),root)
    ways.push({tube,walk,belt,shell,open:0,seen:-Infinity})
    yield
    // The floor behind the doors, a grating to wipe shoes on, and the belly under the steps.
    box(step,(DOORS+LIFT)/2,LOW-.13,2*shell,LIFT-DOORS,.26,0x8d8f8c)
    for(const [from,to] of [[DOORS-1.6,DOORS-.1],[DOORS+.1,DOORS+2.4]])box(step,(from+to)/2,LOW+.012,width-.3,to-from,.025,0x5c6163)
    m.beam(at(0,LIFT,LOW-.14),at(0,HEAD,belly(HEAD)-.08),2*shell,.14,white)
    m.beam(at(lanes.up+BELT/2+GAP/2-step,FOOT,LOW+.1),at(lanes.up+BELT/2+GAP/2-step,HEAD,TOP+.1),GAP+.04,.5,steel)
    // Cladding outside, plain metal inside, in lengths of one panel.
    const cuts=[DOORS+.28,-2.2,FOOT,LIFT]
    for(let v=LIFT+1.2;v<HEAD-.4;v+=1.2)cuts.push(v)
    cuts.push(HEAD)
    for(const side of [-1,1]){
      yield
      for(let i=1;i<cuts.length;i++){
        const a=cuts[i-1],b=cuts[i],r=side*shell,q=side*(half+.02)
        cover.quad(at(r,a,belly(a)),at(r,b,belly(b)),at(r,b,roof(b)),at(r,a,roof(a)),0xffffff)
        for(const [v,h] of [[a,belly(a)],[b,belly(b)],[b,roof(b)],[a,roof(a)]])covering.push(v/2.4,(h-LOW)/2.4)
        m.quad(at(q,a,stairs(a)-.3),at(q,b,stairs(b)-.3),at(q,b,roof(b)),at(q,a,roof(a)),lining)
        m.quad(at(q-side*.012,b-.025,stairs(b)),at(q-side*.012,b,stairs(b)),at(q-side*.012,b,roof(b)),at(q-side*.012,b-.025,roof(b)),0x8f9492)
      }
      const eaves=side*(half+WALL/2)
      m.beam(at(eaves,DOORS+.1,roof(DOORS)),at(eaves,FOOT,roof(FOOT)),WALL+.06,.14,steel)
      m.beam(at(eaves,FOOT,roof(FOOT)),at(eaves,HEAD,roof(HEAD)),WALL+.06,.14,steel)
      // A line of light under the eaves.
      m.glow.beam(at(side*(half-.03),FOOT,roof(FOOT)-.16),at(side*(half-.03),HEAD+.2,roof(HEAD)-.16),.05,.06,glowing)
      m.glow.beam(at(side*(half-.03),DOORS+.4,roof(FOOT)-.16),at(side*(half-.03),FOOT,roof(FOOT)-.16),.05,.06,glowing)
      // Small lamps on the outside, and leaning posts under the end that hangs over the platform.
      for(const v of [1.5,6.5,11.5]){
        box(step+side*(shell+.09),v,stairs(v)+1.32,.18,.34,.07,dark)
        m.glow.axis(local,step+side*(shell+.09),stairs(v)+1.275,-v,.13,.02,.28,glowing)
      }
      m.solid.beam(at(side*(half-.35),4.4,LOW-.05),at(side*(half-.35),6.8,belly(6.8)),.16,.16,dark)
    }
    yield
    for(const v of [-2,7,14])m.lamp(at(0,v,roof(v)-.3),8,34)
    // Green glass on steel bars.
    const bars=[DOORS+.1,-2.2,FOOT]
    for(let v=FOOT+1.48;v<HEAD-.2;v+=1.48)bars.push(v)
    bars.push(HEAD)
    for(let i=0;i<bars.length;i++){
      const v=bars[i],b=bars[i+1]
      box(step,v,roof(v)+.03,width,.07,.09,steel)
      if(b!==undefined)glass.quad(at(-half,v,roof(v)+.09),at(half,v,roof(v)+.09),at(half,b,roof(b)+.09),at(-half,b,roof(b)+.09),i%2?0x86c9b8:0x7cbfb0)
    }
    // The steel front with two doors and a narrow pane between them.
    const clear=Math.min(1.25,(width-MIDDLE)/2-.12),opening=MIDDLE/2+clear,jamb=shell+.05-opening
    for(const side of [-1,1]){
      m.solid.axis(local,step+side*(opening+jamb/2),LOW+HIGH/2,-DOORS-.02,jamb,HIGH+.1,.34,brushed)
      box(step+side*(opening+jamb/2),DOORS-.155,LOW+HIGH/2,.012,.012,HIGH,0x7e8482)
      m.solid.axis(local,step+side*(MIDDLE/2-.045),LOW+LEAF/2,-DOORS,.09,LEAF,.1,brushed)
      // A post of steel at the head of the stairs, in the glass wall of the hall.
      box(step+side*(half+WALL/2),HEAD+.1,(TOP+roof(HEAD))/2,WALL+.08,.3,HIGH+.2,brushed)
    }
    box(step,DOORS,LOW+.09,MIDDLE,.08,.18,brushed)
    m.axis(local,step,LOW+1.35,-DOORS+.03,.16,.22,.03,0x2f9b62)
    glass.quad(at(-MIDDLE/2,DOORS,LOW+.18),at(MIDDLE/2,DOORS,LOW+.18),at(MIDDLE/2,DOORS,LOW+LEAF),at(-MIDDLE/2,DOORS,LOW+LEAF),0x6d8285)
    box(step,DOORS+.02,LOW+(LEAF+HIGH)/2+.03,2*opening+.02,.34,HIGH-LEAF+.04,brushed)
    box(step,HEAD+.1,roof(HEAD)+.08,2*shell+.08,.3,.2,brushed)
    yield
    // Signs over the doors, and two screens with the next trains above them.
    const tall=.34,band=tall*640/ROW,lift=tall*360/ROW,total=band+lift
    box(step,DOORS-.2,LOW+2.62,total+.06,.07,tall+.05,0x14357f)
    // Seen from the north, west is on the right.
    const west=car<step?1:-1
    sign(step+west*(total/2-band/2),foot+DOORS-.24,LOW+2.62,band,tall,[0,tracks==='11'?ROW:0,640,ROW])
    sign(step-west*(total/2-lift/2),foot+DOORS-.24,LOW+2.62,lift,tall,[0,west>0?ROW*2:ROW*3,360,ROW])
    for(const du of [-.68,.68]){
      const size=1.24,h=roof(DOORS)+.56
      box(step+du,DOORS-.05,h,size+.07,.09,size*LIST/WIDTH+.07,0x14171a)
      for(const e of [-.3,.3])box(step+du+e,DOORS,roof(DOORS)+.1,.05,.05,.2,dark)
      const a=point(step+du,foot+DOORS-.1,h),b=point(step+du,foot+DOORS-1.1,h),c=point(step+du-1,foot+DOORS-.1,h)
      screens.push({centre:a,right:[c[0]-a[0],c[2]-a[2]],out:[b[0]-a[0],b[2]-a[2]],size})
    }
  }
  yield
  for(const {u,v,h} of letters)for(const [i,along] of pasilaSectors.entries()){
    const w=.6,y=h+(LOW-24.02)+(-162-along)*.0037
    box(u,along,y,w+.04,.06,w+.04,0x14357f)
    box(u,along,y+w/2+.12,.04,.04,.24,dark)
    for(const south of [false,true])sign(u,along+(south?.035:-.035),y,w,w,[i*ROW,ROW*4,ROW,ROW],south)
  }
  yield
  const relief=yield* cells(),map=lettering()
  const metal=new MeshPhongMaterial({map:relief,vertexColors:true,side:DoubleSide,specular:0x3a3d3f,shininess:18})
  const ink=new MeshBasicMaterial({map}),plain=paint(),green=paint({transparent:true,opacity:.55,depthWrite:false}),clear=paint({transparent:true,opacity:.34,depthWrite:false})
  yield
  cover.add(root,metal,'Pasilan portaiden verhous')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(covering),2))
  print.add(root,ink,'Pasilan laituriopasteet')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(printing),2))
  glass.add(root,green,'Pasilan portaiden lasikatto')
  yield
  // Two leaves for each tube, the west one first.
  const leaves=([[leaf,plain],[pane,clear]] as const).map(([batch,material])=>{
    const {geometry}=new Mesh(batch.mesh(material,'Ovet')?.geometry)
    const mesh=new InstancedMesh(geometry,material,tubes.length*2)
    mesh.name='Pasilan laituriovet'
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.frustumCulled=false
    root.add(mesh)
    return mesh
  })
  const origin=point(0,0,0),east=point(1,0,0),south=point(0,1,0),across=Math.atan2(-(east[2]-origin[2]),east[0]-origin[0])
  const matrix=new Matrix4(),size=new Matrix4()
  function hang(i:number){
    const {tube,open}=ways[i],{step,width}=tube,clear=Math.min(1.25,(width-MIDDLE)/2-.12),swing=open*open*(3-2*open)*1.5
    for(const side of [-1,1]){
      const [x,y,z]=point(step+side*(MIDDLE/2+clear),doorsOf(tube),LOW)
      matrix.makeRotationY(across+(side<0?swing:Math.PI-swing)).multiply(size.makeScale(clear,1,1)).setPosition(x,y,z)
      for(const mesh of leaves){
        mesh.setMatrixAt(i*2+(side<0?0:1),matrix)
        mesh.instanceMatrix.needsUpdate=true
      }
    }
  }
  for(let i=0;i<ways.length;i++)hang(i)
  const local=(x:number,z:number)=>{
    const dx=x-origin[0],dz=z-origin[2]
    return {u:dx*(east[0]-origin[0])+dz*(east[2]-origin[2]),v:dx*(south[0]-origin[0])+dz*(south[2]-origin[2])}
  }
  let last=NaN
  /** Somebody comes near a door on the platform, and it opens. */
  function approach(x:number,z:number,y:number){
    if(Math.abs(y-LOW)>1.2)return
    const {u,v}=local(x,z)
    const way=ways.find(({tube,shell})=>Math.abs(u-tube.step)<shell+.4&&Math.abs(v-doorsOf(tube))<=3)
    if(way)way.seen=last
  }
  return {screens,approach,
    /** Whether the wall of the hall is open here. */
    leads:(u:number,v:number)=>ways.some(({tube})=>Math.abs(u-tube.step)<tube.width/2-.2&&Math.abs(v-tube.head)<.38),
    surface(x:number,z:number,y:number){
      const {u,v:south}=local(x,z)
      const way=ways.find(({tube,shell})=>Math.abs(u-tube.step)<shell+.2)
      if(!way)return null
      const {tube,walk,belt}=way,v=south-footOf(tube)
      if(v<DOORS-.6||v>HEAD+.12)return null
      const hit=walk(x,z,y)??belt.surface(x,z,y)
      if(hit)return hit
      if(Math.abs(y-LOW)>.9)return null
      const du=Math.abs(u-tube.step),floor=(blocked:boolean)=>({x,z,y:LOW,blocked,kind:'passage' as const,id:tube.id,object:frame})
      if(v>DOORS-.35&&v<FOOT+.12&&du<tube.width/2-.2)return floor(Math.abs(v-DOORS)<.28&&du<MIDDLE/2+.16)
      // The metal around it, down to where people can pass under the belly.
      return v>DOORS-.35&&belly(v)<y+1.8?floor(true):null
    },
    ride(p:Walker,dt:number){
      approach(p.x,p.z,p.y)
      for(const {belt} of ways)belt.ride(p,dt)
    },
    update(clock:number){
      const dt=clock-last,jump=!(dt>=0&&dt<2)
      last=clock
      ways.forEach((way,i)=>{
        way.belt.bank.update(clock)
        if(jump)way.seen=-Infinity
        const wanted=clock-way.seen<HOLD?1:0,step=jump?1:dt/.75,open=Math.max(way.open-step,Math.min(way.open+step,wanted))
        if(open===way.open)return
        way.open=open
        hang(i)
      })
    },
    dispose(){
      for(const {belt} of ways)belt.bank.dispose()
      for(const mesh of leaves){mesh.dispose();mesh.geometry.dispose()}
      for(const item of [relief,map,metal,ink,plain,green,clear])item.dispose()
    }}
}
