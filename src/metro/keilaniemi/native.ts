import {Group,Mesh,MeshBasicMaterial,MeshPhongMaterial} from 'three'
import {keilaDirectory,mountKeilaDirectory} from './directory.js'
import {liftReflection,reflectGrille} from './lighting.js'
import {add,dist,dot,inPassage,normal,passage,passageCarry,passageEscalators,passageFloor,point,section,sub,unit,
  type Passage,type Plan,type Section} from '../access/passage.js'
import {footprint} from '../access/footprint.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {orientedLift} from '../access/lift-car.js'
import {joinStationContact,type StreetThreshold} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import {exitBoard,signSymbol,stationName} from '../stations/wayfinding.js'
import {glazedVestibule,islandOpenings,platformLifts as lower,streetLifts as upper,ticketHall} from './vestibule.js'
import {keilaStone} from './platform.js'
import {KEILA_A,KEILA_B,KEILA_F,keilaShells,direction,radians} from './geometry.js'

function frame(origin:Plan,axis:Plan,sign=1){
  const side=normal(axis)
  const at=(s:number,d=0)=>add(add(origin,axis,s),side,d*sign)
  return {at,axis,side,sign,
    local:(p:Plan)=>[dot(sub(p,origin),axis),dot(sub(p,origin),side)*sign] as Plan,
    world:([s,y,d]:Point)=>point(at(s,d),y)}
}
type Frame=ReturnType<typeof frame>
function keilaGrille(){
  return paint(512,512,c=>{
    c.fillStyle='#7b7873';c.fillRect(0,0,512,512)
    for(let i=0;i<128;i++)for(let j=0;j<85;j++){
      const x=j*6+3*(i%2),y=i*4
      c.fillStyle='#131516';c.fillRect(x,y,4.5,3.55)
      c.fillStyle='#383736';c.fillRect(x,y+1,4,.9)
      c.fillStyle='#aaa39c';c.fillRect(x,y+3.45,3.7,.58)
    }
    for(let i=0;i<512;i+=128){
      c.fillStyle='#373438';c.fillRect(i,0,1.5,512);c.fillRect(0,i,512,1.5)
      c.fillStyle='#c0bdb4';c.fillRect(i+2,0,1,512);c.fillRect(0,i+2,512,1)
    }
    for(const [x,y] of [[64,64],[320,320],[192,448],[448,192]]){
      for(let j=12;j>0;j--){
        c.fillStyle='#fff5d90c'
        c.fillRect(x-j,y-48-j,2*j,96+2*j)
      }
      c.fillStyle='#fffcf5';c.fillRect(x-4,y-37,8,74)
    }
  })
}

function blueGlass(){
  return paint(512,512,c=>{
    c.fillStyle='#e7f6ff';c.fillRect(0,0,512,512)
    for(let i=0;i<512;i++){
      const v=.79-.66*Math.exp(-((i-426)**2)/11500)
      c.fillStyle='rgba(7,22,25,'+v+')'
      c.fillRect(0,i,512,1)
    }
    for(const y of [0,170,340]){
      c.fillStyle='#ffffffcf';c.fillRect(0,y,512,1.35)
      c.fillStyle='#141b3355';c.fillRect(0,y+1.4,512,1)
    }
    for(const x of [0,256]){
      c.fillStyle='#171e39';c.fillRect(x,0,1.1,512)
      c.fillStyle='#ffffffcf';c.fillRect(x+1.1,0,1.1,512)
    }
  })
}

function columnFinish(){
  return paint(96,512,c=>{
    c.fillStyle='#ededeb';c.fillRect(0,0,96,512)
    let seed=68
    const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
    for(let i=0;i<3200;i++){
      c.fillStyle=i%2?'#ffffff49':'#443d340f'
      c.fillRect(noise()*96,noise()*512,noise()*3,noise()*7)
    }
    c.fillStyle='#62584b45';c.fillRect(0,126,96,.86)
    for(const x of [18,78])for(const y of [142,389])c.fillRect(x,y,2,2)
  })
}

function shaft(f:Frame,s:number,d:number,levels:readonly[number,number],out:1|-1,name:string,lower:boolean){
  return orientedLift({cx:0,cz:0,width:.96,depth:1,door:.65,glazed:true,levels,upperSide:out,
    travel:Math.max(6,levels[0]-levels[1]),name,cab:name+' · Hissi / Hiss',hint:'Hissi · Hiss',
    destinations:lower?['Lippuhalli · Biljetthall','Laituri · Plattform']:['Katutaso · Gatuplan','Lippuhalli · Biljetthall']},f.at(s,d),f.axis)
}

export function keilaEnd(station:Station,north:boolean,main:StreetThreshold,side:StreetThreshold,quality:'light'|'high'){
  const group=new Group(),grille=keilaGrille(),stone=keilaStone(true),enamel=blueGlass(),release:(()=>void)[]=[]
  const [x,deck,z]=station.entrances.find(e=>e.id===(north?KEILA_B:KEILA_A))!.landing
  const m=frame([x,z],direction(radians(north?22.5:202.5)),north?-1:1)
  const street=(t:StreetThreshold)=>frame([t.point[0],t.point[2]],direction(t.outward+Math.PI))
  const a=street(main),b=street(side),lobby=glazedVestibule(north,main)
  const high=main.point[1],other=side.point[1],hall=north?-2.2:-1.1
  const primary=north?'B':'A',secondary=north?'G':'F'
  group.name='Keilaniemi '+primary+' / '+secondary
  const mainExit=[primary,north?'Keilaportti':'Keilaniementie',north?'Kägelporten':'Kägeluddsvägen','↑'] as const
  const sideExit=[secondary,north?'Keilaranta · 15':'Keilasatama',north?'Kägelstranden · 15':'Kägelhamnen','↑'] as const
  const tileUV=([x,,z]:Point):[number,number]=>{
    const [u,v]=m.local([x,z])
    return [u/4.8,v/4.8]
  }
  const solid=new Batch(p=>p),art=new Batch(m.world),stairs=new Batch(b.world)
  const floor=new Batch(p=>p,stone,undefined,tileUV),ceiling=new Batch(p=>p,grille,undefined,tileUV)
  const lining=new Batch(p=>p,enamel),shaftRoof=new Batch(p=>p,grille)
  const cast=columnFinish()
  const concrete=new Batch(m.world,cast)
  const signs=concourseSigns(solid,station.fi,station.sv)
  const fixtures=paint(1024,800,c=>{
    {
      const [letter,fi,sv]=sideExit,y=160
      stationName(c,y,80,station.fi,station.sv)
      signSymbol(c,'lift',0,y+80,79,80)
      signSymbol(c,'access',80,y+80,79,80)
      exitBoard(c,y+80,80,[letter,fi,sv],'↑',160,716)
      signSymbol(c,'escapeUp',876,y+80,74,80)
      signSymbol(c,'escape',950,y+80,74,80)
    }
    stationName(c,0,80,station.fi,station.sv)
    c.fillStyle='#fcfdfc';c.fillRect(0,80,1024,79)
    signSymbol(c,'access',0,80,78)
    c.fillStyle='#044896';c.textAlign='left';c.textBaseline='middle'
    c.font='bold 54px Arial';c.fillText('WC',94,122)
    c.font='32px Arial';c.fillText('Esteetön   Tillgänglig   Accessible',247,122)
    c.fillStyle='#f8f8ef';c.fillRect(0,320,1024,326)
    c.fillStyle='#00689c'
    c.font='bold 61px Arial';c.textAlign='center';c.textBaseline='middle'
    c.fillText('Liput  Biljetter  Tickets',512,374,978)
    c.save();c.translate(0,301);c.scale(1,.43)
    c.font='bold 82px Arial';c.fillText('HSL',626,490);c.fillText('HRT',626,573)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      c.beginPath();c.arc(394+Math.sin(a)*58,530+Math.cos(a)*58,31,0,Math.PI*2)
      c.lineWidth=6;c.strokeStyle='#006ba2';c.stroke()
    }
    c.restore()
    for(const [j,id] of (['tickets','tram','bus','M'] as const).entries())signSymbol(c,id,276+j*121,677,116)
    signSymbol(c,'escapeUp',0,672,128)
    signSymbol(c,'escape',128,672,128)
  })
  const info=new Batch(m.world,fixtures)
  const glass=new Batch(m.world)
  const volumes:ReturnType<typeof footprint>[]=[]
  const paths:Passage[]=[],cars:ReturnType<typeof shaft>[]=[]
  const blue=0x0060ac,pale=0xf5ffec,steel=0x98a4aa,black=0x262d30
  const near=north?-6:-3,far=north?24:23.5,link=north?-2.6:4.2
  const {height:hallHeight,corner,pier,well,directory:[mapS,mapCentre],mapWidth}=ticketHall
  const columns:Plan[]=[[44.3,4.35],pier,[52.15,north?4.35:2.08],[52.15,11.26],[52.15,22.64],[32.4,17.09],[35.8,17.09]]
  const glassFront=43.98,leafEnd=42.31
  const blockers:Plan[]=[],validators:Plan[]=[]
  function wall(p:Plan,q:Plan,y:number,h=y===hall?hallHeight:3.45,color=blue){
    const count=Math.ceil(dist(p,q)/3),axis=unit(p,q),run=dist(p,q)/count
    for(let i=0;i<count;i++){
      const a=add(p,axis,i*run),b=add(p,axis,(i+1)*run)
      solid.quad(point(a,y-.08),point(b,y-.08),point(b,y+.115),point(a,y+.115),steel,[.51,.59,.78,.85])
      lining.quad(point(a,y+.115),point(b,y+.115),point(b,y+h),point(a,y+h),color,
        color===blue?[.89,1.05,.74,.72]:[.86,.94,1.72,1.56],1,1)
    }
  }
  function guide(f:Frame,s:number,e:number,d:number,y:number,width=.038){
    const p=(u:number,k:number)=>point(f.at(u,d+k*width/2),y+.004)
    solid.quad(p(s,-1),p(e,-1),p(e,1),p(s,1),0xdad7c8)
  }
  function slab(u:Section,v:Section,y:number,h=3.45,kind?:'underpass'|'link'|'island'|'hall'){
    const path=passage(u,v,y)
    paths.push(path)
    const [p,q,r,t]=path.poly
    if(!h)return
    if(y+h>-.2)volumes.push(footprint([path.poly],y-.08,y+h+.04))
    const mouth=kind==='island'
    const joinIsland=(p:Plan)=>{
      const local=(i:number)=>m.local([station.platform[i][0],station.platform[i][2]])
      const [a,d]=local(north?0:1),[b,e]=local(north?3:2),offset=m.local(p)[1]
      return m.at(a+(b-a)*(offset-d)/(e-d),offset)
    }
    const a=mouth?joinIsland(p):p,b=mouth?joinIsland(q):q
    if(kind!=='hall')floor.quad(point(a,y),point(b,y),point(r,y),point(t,y),kind==='underpass'?0x494547:0x686867,
      mouth?[2.52,2.52,.83,.88]:[.84,1.07,1.16,.94])
    if(kind==='hall'){
      const shade=(s:number,d:number)=>{
        const col=Math.min(...columns.map(([u,v])=>Math.hypot(s-u,d-v)))
        const edge=Math.min(s-42,54-s,d-near,far-d)
        const light=1.38*Math.exp(-((s-well[0])**2+(d-well[1])**2)/20)+.23*Math.cos(s*1.35+d*.38)
        return (.96+light)*(1-.68*Math.exp(-col*col/.59))*(1-.39*Math.exp(-edge*edge/.75))
      }
      for(let i=0;i<24;i++)for(let j=0;j<(far-near)*2;j++){
        const s=42+i*.5,d=near+j*.5,at=(x:number,z:number)=>point(m.at(x,z),y)
        floor.quad(at(s,d),at(s+.5,d),at(s+.5,d+.5),at(s,d+.5),0x686867,
          [shade(s,d),shade(s+.5,d),shade(s+.5,d+.5),shade(s,d+.5)])
      }
      const at=(i:number,j:number,rise=0)=>{
        const inner=i>0&&i<3&&j>0&&j<3
        const s=[42,well[0]-1.35,well[0]+1.35,54][i]+(inner?(1.5-j)*.9:0)
        const d=[near,well[1]-1.35,well[1]+1.35,far][j]+(inner?(i-1.5)*.9:0)
        return point(m.at(s,d),y+h+rise)
      }
      for(let i=0;i<3;i++)for(let j=0;j<3;j++){
        if(i!==1||j!==1)ceiling.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),0xfffdfb,[.6,1.12,.93,.58])
        else{
          const sides=[[1,1],[2,1],[2,2],[1,2]]
          for(const [k,[u,v]] of sides.entries()){
            const [l,r]=sides[(k+1)%4]
            const panel=(t:number,rise:number):Point=>{
              const a=at(u,v,rise),b=at(l,r,rise)
              return [a[0]+(b[0]-a[0])*t,a[1],a[2]+(b[2]-a[2])*t]
            }
            for(let n=0;n<3;n++){
              const a=n/3,b=(n+1)/3
              solid.quad(panel(a+.004,.024),panel(b,.024),panel(b,1.95),panel(a+.004,1.95),0xe2eef6,[.9,.95,1.31,1.15])
              solid.quad(panel(a,.024),panel(a+.004,.024),panel(a+.004,1.95),panel(a,1.95),0x6a8293)
            }
            solid.quad(panel(0,-.013),panel(1,-.013),panel(1,.024),panel(0,.024),0x2b3a43)
          }
          solid.quad(at(1,1,1.95),at(2,1,1.95),at(2,2,1.95),at(1,2,1.95),0xf6fdff)
          for(const t of [-1,0,1]){
            const p=(u:number,v:number)=>point(m.at(well[0]+t*.8+u-.45*v,well[1]+t*.267+u/3+1.35*v),hall+h+1.918)
            solid.quad(p(-.019,-1),p(.019,-1),p(.019,1),p(-.019,1),0x6a8390)
          }
        }
      }
    }else ceiling.quad(point(p,y+h),point(q,y+h),point(r,y+h),point(t,y+h),y===deck?0x8c8987:0xe0dfe4)
    if(kind==='underpass'||kind==='link'){
      wall(p,t,y,h,pale);wall(r,q,y,h,blue)
      const dir=unit(q,r),offset=normal(dir)
      const at=(u:number,v:number,z:number)=>point(add(add(q,dir,u),offset,v),y+z)
      const run=dist(q,r)
      for(const level of [.69,.94]){
        solid.quad(at(.1,.092,level),at(run-.1,.092,level),at(run-.1,.092,level+.049),at(.1,.092,level+.049),
          0xccc8be,[.51,.51,1.22,1.22])
        solid.quad(at(.1,.092,level+.049),at(run-.1,.092,level+.049),at(run-.1,.047,level+.049),at(.1,.047,level+.049),steel)
      }
      for(let d=.6;d<run;d+=2.1)solid.quad(at(d,.01,.62),at(d,.084,.62),at(d,.084,1.01),at(d,.01,1.01),steel)
      if(kind==='underpass')for(const [a,b] of [[p,t],[q,r]] as const){
        const axis=unit(a,b),inner=normal(axis),k=a===p?-1:1
        for(const u of [.25,dist(a,b)-2.15]){
          const panel=(d:number,h:number)=>point(add(add(a,axis,d),inner,k*.018),y+h)
          solid.quad(panel(u,0),panel(u+.95,0),panel(u+.95,2.25),panel(u,2.25),0x11151e,[.49,.62,1.23,1.18])
          const handle=(d:number,h:number)=>point(add(add(a,axis,d),inner,k*.039),y+h)
          solid.quad(handle(u+.12,.96),handle(u+.33,.96),handle(u+.33,1),handle(u+.12,1),steel)
        }
      }
      const guidePoint=(a:Plan,b:Plan,k:number)=>point(add(a,sub(b,a),.5+.02*k/dist(a,b)),y+.004)
      solid.quad(guidePoint(p,q,-1),guidePoint(p,q,1),guidePoint(t,r,1),guidePoint(t,r,-1),0xeeeace)
    }
  }
  function rect(f:Frame,s:number,end:number,d:number,e:number,y:number,h=y===hall?hallHeight:3.45){
    slab([f.at(s,d),f.at(s,e)],[f.at(end,d),f.at(end,e)],y,h)
  }
  function lift(f:Frame,s:number,d:number,levels:readonly[number,number],out:1|-1,name:string,lower=false){
    const car=shaft(f,s,d,levels,out,name,lower)
    cars.push(car);group.add(car.group)
    if(!lower)volumes.push(footprint([[f.at(s-1,d-.96),f.at(s-1,d+.96),f.at(s+1,d+.96),f.at(s+1,d-.96)]],
      levels[1]-.12,levels[0]+.72))
    for(const [i,y] of levels.entries()){
      const k=i===0?out:-out
      const gap=f===b?1.23:1.14
      for(const sign of [-1,1])wall(f.at(s+k,d+sign*1.02),f.at(s+k,d+sign*gap),y,f===b?3.05:3.45,steel)
      const top=f===b?3.05:3.45
      const jamb=(side:number,h:number)=>point(f.at(s+k,d+side*1.02),y+h)
      solid.quad(jamb(-1,2.45),jamb(1,2.45),jamb(1,top),jamb(-1,top),steel)
      const frame=f===b?stairs:art
      for(const j of [-1,1]){
        frame.box(s+k*1.07,y,d+j*.982,.19,2.77,.074,0x353942)
        frame.box(s+k*1.18,y+.012,d+j*.958,.052,2.7,.028,0xdddee2)
        frame.box(s+k*1.101,y+.035,d+j*.824,.017,2.13,.027,0xe5e6db)
      }
      frame.box(s+k*1.09,y+2.285,d,.138,.42,1.91,black)
      frame.box(s+k*1.19,y+2.242,d,.052,.04,1.63,0xfffaeb)
      const face:Plan=[-k*f.axis[0],-k*f.axis[1]]
      if(f===b)signs.face(f.at(s+k*1.18,d),face,y+2.32,1.67,.31,'lift')
      else{
        frame.box(s+k*1.102,y+2.41,d,.123,1.04,2.28,0x151f2c)
        for(const v of [-1,1])frame.box(s+k*1.123,y,d+v*1.045,.098,2.45,.182,0x233541)
        frame.box(s+k*1.186,y+2.092,d,.055,.16,.254,0x343b3c)
        frame.box(s+k*1.225,y+2.152,d,.022,.023,.074,0xf5ebca)
        for(const v of [-1,1]){
          frame.box(s+k*1.175,y+.02,d+v*.893,.046,2.119,.172,0x293f4c)
          frame.box(s+k*1.19,y+.08,d+v*.659,.055,2.04,.024,0xf7edd7)
        }
        frame.box(s+k*1.173,y+2.09,d,.033,.026,1.326,0xfffcdd)
      }
    }
  }
  function pair(bank:typeof upper,s:number,levels:readonly[number,number],out:1|-1,name:string){
    const d=bank.centre,width=bank.end-bank.start
    bank.doors.forEach((v,i)=>lift(m,s,v,levels,out,name+' '+(i+1),bank===lower))
    for(const [i,y] of levels.entries()){
      const k=i===0?out:-out,face:Plan=[-k*m.axis[0],-k*m.axis[1]]
      const at=m.at(s+k*1.236,d)
      art.box(s+k*1.19,y+2.393,d,.086,.49,width,black)
      signs.face(at,face,y+2.64,width,.215,'name')
      signs.face(at,face,y+2.422,width,.218,'lift')
      art.box(s+k*1.18,y,d,.072,2.395,.235,0x44484a)
      art.box(s+k*1.224,y+.87,d,.028,.41,.136,0x878a8b)
      art.box(s+k*1.245,y+1.014,d,.022,.082,.08,0x133546)
      art.box(s+k*1.258,y+1.031,d,.007,.047,.046,0xe9eff5)
      if(y===hall&&bank===upper){
        for(const [i,v] of bank.doors.entries()){
          const panel=(u:number,h:number):Point=>[s-k*.953,y+h,v+u]
          art.quad(panel(-.84,.12),panel(.84,.12),panel(.84,2.1),panel(-.84,2.1),
            i===0?0xcff8ff:0x233440,[1.17,.71,.83,1.26])
        }
      }
      if(y===hall){
        for(const j of [-1,1])art.box(s+k*1.25,y+.092,d+j*.177,.029,2.29,.049,0xb4c3c4)
        const panel=(u:number,h:number):Point=>[s+k*1.19,y+h,d+u]
        art.quad(panel(-2.27,2.86),panel(2.27,2.86),panel(2.27,hallHeight),panel(-2.27,hallHeight),0x819faf,[.35,1.05,.47,.12])
      }
    }
  }
  function flight(f:Frame,s:number,end:number,d:number,y:number,target:number,bank:boolean,lintel?:number){
    const width=bank?2.7:1.42,axis=unit(f.at(s,d),f.at(end,d))
    const path=passage(section(f.at(s,d),axis,width),section(f.at(end,d),axis,width),y,target,
      {lanes:bank?[-1,-1,1]:[0],skirt:'metal'})
    paths.push(path)
    const count=path.n,h=bank?hallHeight:3.05
    const w=(p:number,t:number,j:number)=>point(f.at(p,d+j*width),t)
    const upper=bank&&y===high
    const firstHeight=lintel===undefined?(upper?4.95:h):lintel-y
    if(lintel!==undefined)solid.quad(w(s,lintel,-1),w(s,lintel,1),w(s,y+h,1),w(s,y+h,-1),0x6a6b75)
    const levels=upper?[s,31,end]:[s,end]
    for(let i=1;i<levels.length;i++){
      const a=levels[i-1],b=levels[i],roof=lintel??y+path.rise*(a-s)/(end-s)+h
      const open=upper&&i===1,grade=(path.rise+(lintel===undefined?0:h-firstHeight))/path.len
      if(roof>-.2)volumes.push(footprint([[f.at(a,d-width),f.at(a,d+width),f.at(b,d+width),f.at(b,d-width)]],
        y+path.rise*(b-s)/(end-s)-.15,open?high+.14:roof+.025,.014,open?undefined:[axis[0]*grade,axis[1]*grade]))
    }
    if(!bank){
      for(let i=0;i<count;i++){
        const u=s+(end-s)*i/count,v=s+(end-s)*(i+1)/count
        const lo=y+path.rise*i/count,hi=y+path.rise*(i+1)/count
        const v0=v-.041
        solid.quad(w(u,lo,-1),w(v0,lo,-1),w(v0,lo,1),w(u,lo,1),0xaaa7a2,[.58,.99,.96,.59])
        solid.quad(w(v0,lo,-1),w(v,lo,-1),w(v,lo,1),w(v0,lo,1),i===0||i===count-1?0xf8e8b3:0xd9d3be)
        solid.quad(w(v,lo,-1),w(v,hi,-1),w(v,hi,1),w(v,lo,1),0x555660)
      }
      for(const k of [-1,1]){
        for(const level of [.69,.94]){
          const v=k*.92
          solid.quad(w(s,y+level,v),w(end,target+level,v),w(end,target+level+.044,v),w(s,y+level+.044,v),0xd3cdbe)
          solid.quad(w(s,y+level,v),w(end,target+level,v),w(end,target+level,v+k*.027),w(s,y+level,v+k*.027),0x494848)
          if(end<17)stairs.box(end+.5,target+level,k*1.306,1,.045,.043,steel)
        }
        for(let i=0;i<4;i++){
          const t=(i+.5)/4
          stairs.box(s+(end-s)*t,y+path.rise*t+.62,k*1.36,.039,.35,.122,steel)
        }
      }
    }
    const panels=upper?16:Math.ceil(path.len/1.45)
    const pose=(i:number)=>{
      const t=i/panels
      return {p:s+(end-s)*t,y:y+path.rise*t,h:h+(firstHeight-h)*Math.max(0,1-(upper?3:1)*t)}
    }
    for(let i=0;i<panels;i++){
      const a=pose(i),b=pose(i+1)
      const left=w(a.p,a.y+a.h,-1),right=w(b.p,b.y+b.h,-1)
      if(!upper||i>=9)shaftRoof.quad(left,w(a.p,a.y+a.h,1),w(b.p,b.y+b.h,1),right,bank&&!upper?0x929092:0xe3e1df,
        [.97,.96,1.06,1.04],2*width/4.8,path.len/(4.8*panels),i*path.len/(4.8*panels))
      for(const k of [-1,1]){
        const tint=bank&&!upper?k<0?0xcde6d9:0x9ca9a8:k<0?pale:blue
        if(upper&&k<0&&i>=10){
          lining.quad(w(a.p,hall-.13,k),w(b.p,hall-.13,k),w(b.p,b.y+.96,k),w(a.p,a.y+.96,k),blue)
          const soffit=(u:typeof a)=>point(f.at(u.p,17.09),hall+hallHeight)
          solid.quad(soffit(a),soffit(b),w(b.p,b.y+b.h,k),w(a.p,a.y+a.h,k),0x425366)
          art.box(a.p+.5,hall+.93,17.24,1,.038,.12,steel)
          continue
        }
        if(upper&&i<9){
          lining.quad(w(a.p,a.y-.45,k),w(b.p,b.y-.45,k),w(b.p,y-.16,k),w(a.p,y-.16,k),k<0?0xafb0b9:blue)
          continue
        }
        lining.quad(w(a.p,a.y-.45,k),w(b.p,b.y-.45,k),w(b.p,b.y+b.h,k),w(a.p,a.y+a.h,k),
          tint,[.77,.74,1.12,1.24],.5,1)
        if(bank){
          const l=(t:typeof a,h:number)=>w(t.p,t.y+t.h-h,k*.997)
          const light=k<0?0xc2ded9:0x9ec5df
          solid.quad(l(a,.023),l(b,.023),l(b,.061),l(a,.061),light)
          if(i%2===0){
            const u={p:(a.p+b.p)*.5,y:(a.y+b.y)*.5,h:(a.h+b.h)*.5}
            solid.quad(l(a,.83),l(u,.83),l(u,.85),l(a,.85),light,[.54,.8,.82,.55])
          }
        }
      }
    }
  }
  for(const [door,f] of [[main,a],[side,b]] as const){
    rect(f,-.24,2.4,-door.halfWidth+.23,door.halfWidth-.23,door.point[1],0)
  }
  if(main.secondOffset)rect(a,-.24,2.4,-main.secondOffset-main.halfWidth+.22,-main.secondOffset+main.halfWidth-.22,high,0)
  flight(m,22,38,20,high,hall,true)
  const shaftS=north?32:32.8,sill=shaftS+1,toe=shaftS-1
  const liftMid=(7+toe)/2
  pair(upper,23,[high,hall],-1,primary)
  const inner=north?upper.start:lower.end
  rect(m,24,38,inner,upper.end,hall)
  rect(m,sill,38,lower.start,lower.end,hall)
  rect(m,38,42,lower.start,lower.end,hall)
  rect(m,38,corner,inner,22.7,hall)
  rect(m,corner,42,lower.end,22.7,hall)
  if(north){
    wall(m.at(24,inner),m.at(corner,inner),hall)
    wall(m.at(sill,lower.end),m.at(corner,lower.end),hall)
    wall(m.at(corner,lower.end),m.at(corner,inner),hall)
    art.box(corner+.045,hall,11.18,.084,2.38,1.08,0x15191d)
    art.box(corner+.094,hall,11.18,.018,2.31,.985,0x28251f)
    art.box(corner+.12,hall+.93,10.82,.044,.032,.145,steel)
    for(let i=0;i<11;i++)art.box(corner+.108,hall+1.79+i*.033,11.18,.014,.017,.757,0x151514)
    const inset=.185
    for(const side of [-1,1]){
      const outer=lower.centre+side*(2.28-inset),inner=lower.centre+side*1.62
      const jamb=side>0?corner:42
      const pane=(s:number,h:number,d:number):Point=>[s,hall+h,d]
      const d=lower.centre+side*2.28
      glass.quad(pane(jamb,0,d),pane(glassFront,0,outer),pane(glassFront,hallHeight,outer),pane(jamb,hallHeight,d),0x07141c)
      glass.quad(pane(glassFront,0,outer),pane(glassFront,0,inner),pane(glassFront,2.38,inner),pane(glassFront,2.38,outer),0x0c1a21)
      for(const u of [outer,inner]){
        art.box(glassFront,hall,u,.123,2.45,.078,0x0a0e10)
        art.box(glassFront+.065,hall,u,.009,2.4,.013,0x6a6462)
      }
      const fold=(s:number,h:number):Point=>[s,hall+h,inner]
      glass.quad(fold(leafEnd,0),fold(glassFront,0),fold(glassFront,2.38),fold(leafEnd,2.38),0x071118)
      const mid=(glassFront+leafEnd)/2,len=glassFront-leafEnd
      art.box(leafEnd,hall,inner,.092,2.4,.089,0x0b0c0e)
      art.box(mid,hall+.017,inner,len,.083,.087,0x161512)
      art.box(mid,hall+2.335,inner,len,.067,.088,0x0b0c0d)
      for(const h of [1.01,1.08])for(let i=1;i<17;i++)art.box(leafEnd+i*len/17,hall+h,inner,.034,.021,.022,0x908e84)
      for(const k of [-1,1]){
        const d=inner+k*.086
        art.box(leafEnd+.194,hall+.84,d,.029,.826,.029,0xd4cbb9)
        for(const y of [.84,1.64])art.box(leafEnd+.194,hall+y,(inner+d)/2,.028,.026,.097,0x918a7e)
      }
      art.box(leafEnd,hall,outer,.051,2.4,.064,0x151515)
      art.box(glassFront+.144,hall+.83,inner+side*.079,.026,.713,.029,steel)
      for(const h of [.84,1.51])art.box(glassFront+.106,hall+h,inner+side*.079,.096,.027,.027,steel)
      art.box(glassFront,hall+.012,(inner+outer)/2,.095,.082,.48,black)
      art.box(glassFront,hall+2.388,(inner+outer)/2,.118,.053,.51,0x0d0e0e)
      for(const h of [1.01,1.08])for(let i=0;i<5;i++)art.box(glassFront,hall+h,inner+side*(.06+i*.089),.021,.022,.024,0x8b9b9b)
    }
    art.box(glassFront,hall+2.402,lower.centre,.16,hallHeight-2.402,4.27,0x0b161b)
    art.box((glassFront+corner)/2,hall+2.46,lower.centre,glassFront-corner,hallHeight-2.46,4.17,0x111f27)
    art.box((glassFront+leafEnd)/2,hall+2.381,lower.centre,glassFront-leafEnd,.066,4.19,0x141d23)
    art.box(glassFront-.29,hall+2.363,lower.centre,.092,.032,3.54,0xe8faff)
    art.box((glassFront+leafEnd)/2,hall+.001,lower.centre,glassFront-leafEnd,.001,3.43,0x403f3c)
    signs.face(m.at(glassFront+.098,lower.centre),[-m.axis[0],-m.axis[1]],hall+2.45,4.13,.51,'liftPair')
    const label=m.at(glassFront-.68,lower.end-.084)
    art.box(glassFront-.68,hall+2.392,lower.end-.148,1.39,.656,.11,0x111518)
    signs.face(label,m.side,hall+2.678,1.31,.246,'name')
    signs.face(label,m.side,hall+2.458,1.31,.219,'lift')
  }else{
    wall(m.at(24,lower.end),m.at(24,upper.start),hall)
    wall(m.at(24,lower.end),m.at(sill,lower.end),hall)
  }
  wall(m.at(sill,lower.start),m.at(42,lower.start),hall)
  wall(m.at(24,upper.end),m.at(32,upper.end),hall)
  art.box(35,hall,17.2,6,.96,.19,0x032557)
  for(let i=0;i<6;i++){
    const s=32+i
    lining.quad(point(m.at(s,17.093),hall+.08),point(m.at(s+1,17.093),hall+.08),point(m.at(s+1,17.093),hall+.96),point(m.at(s,17.093),hall+.96),blue,[.9,.94,.46,.38],.5,.33,.06)
  }
  art.box(37.96,hall,17.2,.085,.975,.24,0x292d34)
  art.box(35,hall+.96,17.2,6,.028,.19,steel)
  art.box(35,hall+hallHeight,17.2,6,.085,.23,0x373f41)
  for(const s of [32,38])art.box(s,hall,17.2,.032,hallHeight,.226,0x243b51)
  for(const h of [.72,.98])art.box(35,hall+h,17.058,6,.037,.046,0xb5b0aa)
  for(const d of [17.32,22.68]){
    const k=d===17.32?1:-1
    for(const h of [.89,.937]){
      const p=(s:number,v:number):Point=>[s,hall+(38-s)*(high-hall)/16+v,d+k*.023]
      art.quad(p(32,h),p(38,h),p(38,h+.018),p(32,h+.018),0x30414d)
    }
  }
  wall(m.at(38,22.7),m.at(42,22.7),hall)
  slab([m.at(42,near),m.at(42,far)],[m.at(54,near),m.at(54,far)],hall,hallHeight,'hall')
  for(const [p,q] of [[near,-1.2],[4.2,lower.start],[22.7,far]])wall(m.at(42,p),m.at(42,q),hall)
  for(const d of [near,far])wall(m.at(42,d),m.at(54,d),hall)
  for(const [p,q] of [[near,link-2],[link+2,far]])wall(m.at(54,p),m.at(54,q),hall)
  flight(m,42,7,1.5,hall,deck,true)
  pair(lower,shaftS,[hall,deck],1,primary+' '+secondary)
  rect(m,7,toe,lower.start,lower.end,deck)
  for(const d of [lower.start,lower.end])wall(m.at(7,d),m.at(toe,d),deck,3.45,d===lower.start?0x7c8680:0x717e7b)
  const {bank,divider,lift:liftSide,panels}=islandOpenings
  slab([m.at(3.8,bank),m.at(3.8,liftSide)],[m.at(7,bank),m.at(7,liftSide)],deck,3.45,'island')
  for(const d of [bank,liftSide])wall(m.at(3.84,d),m.at(7,d),deck,3.45,pale)
  rect(m,0,3.8,bank,liftSide,deck,0)
  wall(m.at(3.84,divider),m.at(7,divider),deck,3.45,pale)
  for(const d of [bank,divider,liftSide]){
    art.box(3.805,deck,d,.095,3.46,.06,0x151618)
    art.box(3.753,deck,d,.028,2.46,.017,0x888684)
  }
  guide(m,3.55,7,lower.centre,deck)
  guide(m,3.55,7,1.5,deck)
  wall(m.at(7,4.2),m.at(7,lower.start),deck)
  for(const h of [.72,.98]){
    const edge=north?inner+.11:upper.end-.115,end=north?corner:32
    art.box((24+end)/2,hall+h,edge,end-24,.044,.058,0x797977)
    art.box((24+end)/2,hall+h+.029,edge,end-24,.011,.061,0xfef5eb)
    for(let i=25;i<end;i+=1.55)art.box(i,hall+h-.078,edge+(north?-.06:.06),.032,.096,.119,0x64666a)
  }
  rect(b,1.1,2.4,-1.42,3.76,other,0)
  lift(b,3.4,2.65,[other,hall],-1,secondary)
  rect(b,4.4,17,1.42,3.88,hall,3.05)
  wall(b.at(4.4,3.88),b.at(17,3.88),hall,3.05)
  wall(b.at(4.4,1.433),b.at(17,1.433),hall,3.05,pale)
  for(let i=0;i<3;i++){
    const s=2.4+i*5.2,y=other+(hall-other)*i/3,end=other+(hall-other)*(i+1)/3
    flight(b,s,s+4.2,0,y,end,false,!north&&i===1?keilaShells[KEILA_F]!.foundation-.04:undefined)
    if(i<2){
      rect(b,s+4.2,s+5.2,-1.42,1.42,end,3.05)
      for(const d of [-1.42,1.42])wall(b.at(s+4.2,d),b.at(s+5.2,d),end,3.05)
    }
  }
  rect(b,17,20,-1.42,3.88,hall,3.05)
  for(const d of [-1.42,3.88])wall(b.at(17,d),b.at(20,d),hall,3.05)
  const bend=m.at(north?58.5:59.2,north?-3.4:.35)
  const bendFace=section(bend,unit(b.at(20,1.23),bend),north?2.25:2.1)
  slab([b.at(20,3.88),b.at(20,-1.42)],bendFace,hall,3.05,'underpass')
  slab(bendFace,section(m.at(54,link),[-m.axis[0],-m.axis[1]],2),hall,3.05,'link')
  solid.quad(point(m.at(54,link-2),hall+3.05),point(m.at(54,link+2),hall+3.05),
    point(m.at(54,link+2),hall+hallHeight),point(m.at(54,link-2),hall+hallHeight),pale)
  signs.hanging(b.at(18.5,1),b.axis,hall,3.8,'platform',sideExit,3.05)
  {
    const s=53.35,d=link,u=s-.084,k=m.sign
    art.box(s,hall+2.274,d,.15,.586,3.68,black)
    for(const j of [-1,1])art.box(s,hall+2.86,d+j*1.25,.031,hallHeight-2.86,.031,steel)
    info.quad([u,hall+2.288,d-k*1.81],[u,hall+2.288,d+k*1.81],[u,hall+2.847,d+k*1.81],[u,hall+2.847,d-k*1.81],
      0xffffff,[1.09,1.1,1.09,1.1],1,158/800,481/800)
    signs.face(m.at(s+.084,d),[-m.axis[0],-m.axis[1]],hall+2.288,3.62,.559,'platform')
  }
  signs.hanging(m.at(43.6,1.5),m.axis,hall,4.4,sideExit,'platform',hallHeight)
  for(const lane of [18.2,20,21.8])for(const k of [-1,1]){
    const edge=lane+k*.721
    const arc=(t:number,r:number,v:number):Point=>[38.115+r*Math.sin(t),hall+.601+r*Math.cos(t),edge+v]
    for(let i=0;i<18;i++){
      const a=i*Math.PI/18,b=(i+1)*Math.PI/18
      const light=.38+1.7*Math.pow(Math.sin(2*a),10)
      art.quad(arc(a,.374,-.057),arc(b,.374,-.057),arc(b,.374,.057),arc(a,.374,.057),0x262b30,[light,light,.68,.78])
      for(const side of [-1,1]){
        const w=side*.057
        art.quad(arc(a,.374,w),arc(b,.374,w),arc(b,.318,w),arc(a,.318,w),0x101419)
        art.quad(arc(a,.318,w),arc(b,.318,w),arc(b,.298,w*1.23),arc(a,.298,w*1.23),0x9ca5ae,[light,.78,.62,.94])
        art.quad(arc(a,.298,w*1.23),arc(b,.298,w*1.23),arc(b,0,w*1.23),arc(a,0,w*1.23),0x1b2b32,[1.34,.86,.54,.73])
      }
    }
    art.box(37.939,hall+.224,edge,.354,.685,.146,0x203138)
    art.box(37.939,hall+.912,edge,.354,.062,.114,0x191f24)
    art.box(38.03,hall+.023,edge,.49,.204,.156,0x253139)
  }
  for(const [s,d] of [[38.65,20],[42.34,1.5]]){
    const upper=d===20
    for(const k of [-3,-1,1,3]){
      const v=d+.9*k
      art.box(s,hall,v,.16,1.43,.144,0x2d3539)
      art.box(s,hall+.018,v,.173,.046,.183,0xc3c1b6)
      art.box(s+.085,hall+.09,v,.009,1.23,.019,0x6c767a)
      art.box(s,hall+.17,v-.074,.117,1.22,.014,0x8c938f)
      const stop=k*m.sign>0
      art.box(s+.08,hall+1.238,v,.023,.132,.124,0x141619)
      art.box(s+.095,hall+1.276,v,.014,.042,.049,stop?0xff331c:0x5cff8f)
      if(!upper&&Math.abs(k)===1){
        art.box(s,hall+1.049,v,.173,.304,.235,0x171f29)
        art.box(s+.09,hall+1.202,v,.014,.109,.187,0x315e74)
        art.box(s+.09,hall+1.122,v,.014,.061,.14,0x085aa7)
      }
      validators.push(m.at(s,v))
    }
    const p=d+(upper?1.67:0)
    art.box(s,hall+2.901,p,.04,hallHeight-2.9,.044,black)
    art.box(s,hall+2.826,p,.175,.094,.172,black)
  }
  const bearing=Math.atan2(m.side[1],m.side[0])
  const departureScreens=[
    {at:m.world([44.92,hall+2.18,4.36]),bearing,width:1.52,roof:hall+hallHeight},
    {at:m.world([18.95,high+2.6,22.07]),bearing:bearing-m.sign*.42,width:1.54,roof:high+4.95},
  ]
  signs.hanging(m.at(20,20),m.axis,high+.49,4.95,'platform',mainExit,4.49)
  for(const [s,y,d] of [[7,deck,.14],[7,deck,2.89],[39.35,hall,20.68],[39.35,hall,upper.centre]]){
    const k=y===deck?1:-1,top=y===deck?3.45:hallHeight
    const p=(u:number,h:number):Point=>[s-.099*k,y+top+h,d+u*m.sign*k]
    art.box(s,y+top-.338,d,.188,.339,.619,black)
    info.quad(p(-.29,-.313),p(.29,-.313),p(.29,-.044),p(-.29,-.044),
      0xffffff,[1.74,1.74,1.74,1.74],255/1024,127/800,.5/800)
  }
  guide(b,17,20,1.23,hall)
  guide(b,4.4,17,2.65,hall)
  for(const h of [.72,.98]){
    art.box(liftMid,deck+h,lower.end-.105,toe-7,.046,.048,0xcac9c6)
    for(let i=8;i<toe;i+=1.65)art.box(i,deck+h-.09,lower.end-.05,.028,.102,.107,0x64666a)
  }
  for(const s of [-1,1])art.box(liftMid,deck+.004,lower.centre+2.07*s,toe-7,.003,.075,0xb7b2a8)
  guide(m,7,toe,lower.centre,deck)
  guide(m,24,47.78,upper.centre,hall)
  guide(m,48.22,54,link,hall)
  guide(m,sill,47.78,lower.centre,hall)
  const upLane=north?21.8:18.2,join=upLane+m.sign*3.47
  for(const [offset,width] of [[0,.77],[-.44,.038],[.44,.038]]){
    const p=(s:number,d:number,j:number):Point=>[s,hall+.004,d+offset+j*width/2]
    art.quad(p(39,upLane+.17*m.sign,-1),p(47.78,join,-1),p(47.78,join,1),p(39,upLane+.17*m.sign,1),0xe2decd)
  }
  for(const [s,d] of [[38.48,20],[42.41,1.5]]){
    const stud=(u:number,v:number):Point=>[s+u,hall+.007,d+v]
    for(let i=-16;i<=16;i++)for(let r=0;r<3;r++){
      const u=.17+r*.124,v=.15*i
      art.quad(stud(u,v),stud(u+.044,v),stud(u+.044,v+.044),stud(u,v+.044),0xe8dfce)
    }
  }
  guide(m,42,47.78,1.5,hall)
  const firstGuide=Math.min(1.5,link),span=join-firstGuide+.85
  art.box(48,hall+.002,(join+firstGuide)/2,.44,.004,span,0xd5cfbf)
  for(const i of [-1,1])art.box(48+i*.27,hall+.002,(join+firstGuide)/2,.034,.004,span,0xe5dfcf)
  const topP=(d:number,h:number)=>point(m.at(22,d),high+h)
  wall(m.at(22,upper.end),m.at(22,17.3),high,4.95)
  lining.quad(topP(upper.start,3.45),topP(upper.end,3.45),topP(upper.end,4.95),topP(upper.start,4.95),blue)
  for(const d of [17.3,22.7]){
    art.box(21.86,high,d,.14,4.95,.128,0x777777)
    art.box(21.76,high,d,.06,4.92,.045,0xd5cfc4)
  }
  art.box(21.84,high+4.9,20,.054,.041,5.23,0xfff9ec)
  const handrail=(s:number,d:number,h:number)=>point(m.at(s,d),high+h)
  for(const [d,shade] of [[17.3,0xa4a4ab],[22.7,blue]]){
    const sill=d===17.3?1.12:4.95
    for(let i=0;i<6;i++){
      const s=22+i*1.5
      lining.quad(handrail(s,d,-.19),handrail(s+1.5,d,-.19),handrail(s+1.5,d,sill),handrail(s,d,sill),
        shade,[.65,.85,1.22,1.17])
      if(d===17.3)art.box(s+.75,high+1.1,d,1.5,.04,.18,steel)
    }
  }
  art.box(30.97,high-1.21,20,.11,2.59,5.46,0x434a50)
  art.box(30.97,high+1.37,20,.16,.041,5.46,steel)
  for(let i=0;i<4;i++){
    const d=17.3+i*1.35
    const p=(u:number,h:number)=>handrail(30.912,d+u,h)
    lining.quad(p(.01,-1.2),p(1.34,-1.2),p(1.34,1.37),p(.01,1.37),blue,[.48,.67,1.03,1.09],.5,1)
  }
  for(const s of [23.38,29.88]){
    art.box(s,high-.1,17.07,.38,5.09,.42,0xada9a4)
    art.box(s,high+.11,17.07,.43,.22,.46,steel)
  }
  for(const [s,t] of [[lobby.limit,22],[22,31]]){
    wall(m.at(s,lobby.back),m.at(t,lobby.back),high,4.95)
  }
  const back=lobby.back-.041
  art.box((lobby.limit+31)/2,high+4.78,back,31-lobby.limit,.061,.092,0xfffcf0)
  for(const height of [1.71,3.33]){
    art.box((lobby.limit+31)/2,high+height,back+.029,31-lobby.limit,.014,.026,0xacc4d7)
  }
  for(let s=20.72;s>lobby.limit;s-=1.51){
    art.box(s,high+.12,back+.024,.017,4.67,.031,0x465b78)
    art.box(s-.011,high+.12,back+.018,.009,4.67,.021,0xc0c6d0)
  }
  wall(m.at(lobby.limit,north?17.15:19.1),m.at(lobby.limit,lobby.back),high,4.95,0x656773)
  const [approachS,approachD]=m.local(a.at(1.3,-(main.secondOffset??0)))
  const downLane=20+m.sign*1.8
  guide(m,approachS-.22,21.7,downLane,high,.44)
  guide(m,approachS+.22,21.7,upper.centre,high)
  const u=(s:number,d:number)=>point(m.at(s,d),high+.004)
  solid.quad(u(approachS-.22,approachD),u(approachS+.22,approachD),u(approachS+.22,downLane-.22),u(approachS-.22,downLane-.22),0xdad7c8)
  for(const [s,d] of columns){
    const corners=[[-.23,.09],[.04,-.259],[.266,-.12],[.054,.294]]
    const p=(i:number,h:number,scale=1):Point=>[s+corners[i][0]*scale,hall+h,d+corners[i][1]*scale]
    for(let i=0;i<4;i++){
      const j=(i+1)%4,v=[.68,.59,1.72,.99][i]
      concrete.quad(p(i,0),p(j,0),p(j,hallHeight),p(i,hallHeight),0xc5b6a4,[v*.58,v*.82,v*.25,v*.12])
      art.quad(p(i,0,1.066),p(j,0,1.066),p(j,.143,1.066),p(i,.143,1.066),0x736d65,[.49,.78,v,v])
    }
    if(s===pier[0]&&d===pier[1]){
      art.box(s+.245,hall+2.82,d+.106,.167,.244,.148,0x414345)
      for(const k of [-1,1])art.box(s+.212,hall+2.54,d+.111+k*.044,.019,.37,.017,steel)
    }
    blockers.push(m.at(s,d))
  }
  const washS=north?54:24,inward=north?-1:1,mid=north?19:10.85
  for(const [u,w] of (north?[[-1.42,1.3],[-.2,1.08],[.91,1.08],[2.02,1.08]]:[[-.67,1.42],[.66,1.17]])){
    const d=mid+u
    const front=(depth:number)=>washS+inward*depth
    art.box(front(.027),hall,d,.053,2.4,w,0x1f282d)
    art.box(front(.063),hall+.02,d,.03,2.29,w-.067,0xc0c1c1)
    const brush=(x:number,h:number):Point=>[front(.084),hall+h,d+x*(w-.094)/2]
    for(const [a,b,v,l] of [[.06,.94,.52,.86],[.94,1.13,.86,.54],[1.13,1.26,.54,.91],[1.26,1.69,.99,1.19],[1.69,2.28,1.19,.53]]){
      art.quad(brush(-1,a),brush(1,a),brush(1,b),brush(-1,b),0xbfc4c9,[v,v*.78,l*.75,l])
    }
    art.box(front(.087),hall+.84,d-w*.33,.019,.31,.054,0x424648)
    art.box(front(.106),hall+1.01,d-w*.33+.08,.042,.034,.21,steel)
    art.box(front(.099),hall+1.91,d,.026,.153,.127,0x1762a1)
  }
  {
    const w=north?2.54:1.635,d=north?mid+.226:mid
    art.box(washS+.071*inward,hall+2.36,d,.129,.538,2*w+.035,black)
    const p=(k:number,h:number):Point=>[washS+.142*inward,hall+h,d-k*m.sign*inward*w]
    info.quad(p(-1,2.381),p(1,2.381),p(1,2.875),p(-1,2.875),0xffffff,[1.09,1.09,1.09,1.09],1,158/800,641/800)
    if(north)for(const d of [15.7,22.53]){
      art.box(washS-.048,hall,d,.089,2.396,1.142,0x0b1621)
      art.box(washS-.102,hall,d,.032,2.332,1.048,0x292c33)
      art.box(washS-.147,hall+.98,d-.31,.073,.035,.15,steel)
    }
  }
  {
    const [d,s,k]=north?[9.725,corner,1]:[13.56,54,-1]
    const part=(x:number,y:number,z:number,w:number,h:number,l:number,c:number)=>art.box(s+k*x,hall+y,z,w,h,l,c)
    const orient=m.sign*k
    part(.41,0,d,.78,1.91,.956,0x0b6896)
    part(.42,0,d,.821,.067,.948,0x0e2d38)
    part(.814,.674,d-.305*orient,.019,.423,.244,0x0b72a6)
    for(let i=0;i<4;i++)part(.828,.753+i*.063,d-.305*orient,.018,.012,.14,0x2d6171)
    part(.41,.14,d,.793,.49,.966,0xe4e1d9)
    part(.41,1.84,d,.797,.105,.967,0xd4e7ed)
    part(.818,.66,d+.198*orient,.075,.982,.497,0x003764)
    part(.87,1.031,d+.198*orient,.119,.351,.38,0x172b3b)
    part(.935,1.074,d+.198*orient,.014,.254,.293,0xc0e2f2)
    for(const i of [-1,1])part(.945,1.116,d+(.198+i*.065)*orient,.007,.058,.119,i>0?0x127c9f:0x5084ac)
    part(.945,1.277,d+.198*orient,.007,.039,.293,0x1d7cac)
    part(.85,.687,d+.198*orient,.067,.074,.347,0x181821)
    part(.498,.707,d-.48*orient,.52,1.107,.018,0x062948)
    for(let i=0;i<7;i++)part(.494,.853+i*.12,d-.493*orient,.21,.028,.009,0x386081)
    part(.828,1.237,d-.28*orient,.064,.125,.146,black)
    part(.863,1.265,d-.28*orient,.016,.036,.087,0xffc840)
    part(.817,1.197,d-.102*orient,.04,.108,.073,steel)
    part(.808,1.881,d-.45*orient,.052,.03,.046,0x64ff68)
    for(const [h,t,a,b,u,v,half] of [[1.845,1.939,320,426,0,1024,.477],[.16,.627,428,645,0,1024,.477],[1.662,1.805,676,795,275,757,.331]]){
      const p=(r:number,h:number):Point=>[s+k*.819,hall+h,d-r*orient*half]
      info.quad(p(-1,h),p(1,h),p(1,t),p(-1,t),0xffffff,[1.09,1.07,1.12,1.17],v/1024,(b-a)/800,1-b/800,u/1024)
    }
    blockers.push(m.at(s+.47*k,d))
  }
  signs.hanging(m.at(48,8.35),[m.side[0]*m.sign,m.side[1]*m.sign],hall,4.4,
    [primary,mainExit[1],mainExit[2],north?'←':'→'],[secondary,sideExit[1],sideExit[2],north?'←':'→'],hallHeight)
  const directory=keilaDirectory()
  const signWidth=2.45
  art.box(46,hall+.71,near+.094,signWidth+.11,1.12,.117,0x162231)
  const wallMap=new Batch(m.world,directory)
  const display=(u:number,h:number):Point=>[46+u*m.sign*signWidth/2,hall+h,near+.164]
  wallMap.quad(display(-1,.76),display(1,.76),display(1,1.78),display(-1,1.78),0xffffff,[.96,1.04,1.04,.96])
  release.push(wallMap.finish(group))
  for(let i=0;i<6;i++){
    const s=42.9+i*1.71
    art.box(s,hall+2.974,near+.043,1.703,.035,.064,0xb7e1ff)
    art.box(s,hall+.124,near+.05,1.703,.04,.06,0x878b8f)
  }
  for(const s of [50.31,51.57]){
    const panel=(u:number,h:number):Point=>[s+u,hall+h,near+.101]
    art.box(s,hall+.09,near+.045,1.234,1.075,.07,0x454954)
    art.quad(panel(-.597,.13),panel(.597,.13),panel(.597,1.14),panel(-.597,1.14),0xeffcfa,[.97,.91,1.21,1.3])
  }
  release.push(mountKeilaDirectory(group,directory,([u,h,v])=>m.world([mapS+v,hall+h,mapCentre-m.sign*u]),mapWidth))
  const flights=new Group()
  const belts=passageEscalators(flights,paths,quality)
  flights.traverse(part=>{
    if(!(part instanceof Mesh))return
    if(part.material instanceof MeshPhongMaterial)part.material.color.setHex(0x7794ad)
    if(part.material instanceof MeshBasicMaterial)part.material.color.setHex(0x7d99b2)
  })
  group.add(flights)
  release.push(glass.finish(group,.68),signs.finish(group),...[solid,art,stairs,concrete,shaftRoof,ceiling,info,lining].map(o=>o.finish(group)))
  const reflection=liftReflection(station)
  const landings={shaftS,hall,deck,reflection,directory}
  reflectGrille(group,grille,m.axis,m.sign,m.at(0),'glass',landings)
  release.push(floor.finish(group))
  reflectGrille(group,grille,m.axis,m.sign,m.at(0),'stone',landings)
  function surface([,y]:Point,x:number,z:number){
    const p:Plan=[x,z]
    for(const path of paths){
      if(y>path.y+.205||y<path.y+path.rise-.205||!inPassage(path,p))continue
      const h=passageFloor(path,p)
      if(h!==undefined&&Math.abs(h-y)<.205)return {path,h}
    }
  }
  const base:StationContact={
    floor:(from,x,z)=>surface(from,x,z)?.h??(Math.abs(from[1]-high)<.205&&lobby.inside([x,z],...m.local([x,z]))?high:undefined),
    obstructed:(_,[x,y,z])=>{
      if(Math.abs(y-high)<.2){
        return lobby.blocks([x,z],...m.local([x,z]))
      }
      if(Math.abs(y-deck)<.2){
        const [s,d]=m.local([x,z])
        return (s>3.18&&s<4.64&&panels.some(k=>Math.abs(k-d)<.265))||
          (s>=4.64&&s<7.3&&Math.abs(d-divider)<.25)
      }
      if(Math.abs(y-hall)>.2)return false
      const [s,d]=m.local([x,z])
      if(s>=42&&s<=54&&(d<near+.38||d>far-.24||s>53.74&&Math.abs(d-link)>1.75))return true
      if(!north&&s>24&&s<24.34&&d<upper.start)return true
      if(north){
        if(s<corner+.22&&s>24&&d>lower.end-.18&&d<upper.start+.19)return true
        if(s>corner&&s<glassFront&&d>lower.end-.38&&d<lower.end+.15)return true
        if(s>corner&&s<glassFront+.27&&Math.abs(d-lower.centre)>(s>leafEnd-.24?1.38:1.9)&&Math.abs(d-lower.centre)<2.33)return true
      }
      return (Math.abs(s-mapS)<.336&&Math.abs(d-mapCentre)<mapWidth/2+.33)||blockers.some(([u,v])=>Math.hypot(u-x,v-z)<.64)||
        validators.some(([u,v])=>Math.hypot(u-x,v-z)<.4)
    },
    carry(at){
      const p=surface(at,at[0],at[2])
      return p&&passageCarry(p.path,[at[0],at[2]])
    }
  }
  const contact=cars.reduce((c,car)=>joinStationContact(car.contact,c),base)
  const contains=(p:Point)=>contact.floor(p,p[0],p[2])!==undefined
  return {group,contact,contains,m,b,departureScreens,lobby:{...lobby,grille,directory,ceiling:hall+hallHeight},volumes,
    update(seconds:number){belts.update(seconds);cars.forEach(c=>c.update())},
    dispose(){belts.dispose();cars.forEach(c=>c.dispose());release.forEach(f=>f());grille.dispose();stone.dispose();reflection.dispose();cast.dispose();directory.dispose();enamel.dispose();fixtures.dispose();group.clear()}}
}
