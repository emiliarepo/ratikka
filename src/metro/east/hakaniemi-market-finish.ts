import type {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {paint,terrazzo} from '../stations/finishes.js'
import {exitBoard,hallStrip,signSymbol,stationName} from '../stations/wayfinding.js'
import type {concourseSigns} from '../access/concourse-signs.js'

type Canvas=CanvasRenderingContext2D
const charcoal=0x202529,steel=0x858889,white=0xfaffff
const sides=[-1,1]
export const hakaniemiTramStops=['D','Pysäkit 12–15','Hållplatser 12–15'] as const
const canvas=(f:(g:Canvas)=>void)=>typeof document!=='undefined'?paint(512,512,f):undefined
const project=([x,,z]:Point):[number,number]=>[x/4,(z+1)/4]

function lining(g:Canvas){
  g.fillStyle='#a1896b';g.fillRect(0,0,512,512)
  for(let i=0;i<512;i++){
    g.fillStyle='rgba(80,57,38,'+(.055+.05*Math.sin(i*i))+')'
    g.fillRect(i,0,1,512)
    if(i%4===0){
      g.fillStyle='#61432977'
      for(let j=1;j<512;j+=4)g.fillRect(i,j,1,1)
    }
  }
  g.fillStyle='#6b5b4b'
  for(let i=0;i<512;i+=128)g.fillRect(i,0,.8,512)
  for(let j=0;j<512;j+=256)g.fillRect(0,j,512,.8)
  for(const x of [72,340])for(const y of [74,437]){
    const halo=g.createRadialGradient(x,y,0,x,y,70)
    halo.addColorStop(0,'#ffffff8e');halo.addColorStop(1,'#ffffff00')
    g.fillStyle=halo;g.fillRect(x-70,y-70,140,140)
    for(const [r,c] of [[11,'#443933'],[9,'#b3b0aa'],[8,'white']] as const){
      g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
    }
  }
  for(const [r,c] of [[18,'#61544b'],[15,'#2a2523'],[11,'#705f51'],[9,'#443c36']] as const){
    g.beginPath();g.fillStyle=c;g.arc(223,227,r,0,Math.PI*2);g.fill()
  }
}

export function hakaniemiWindows(g:Canvas){
  const sky=g.createLinearGradient(0,0,0,512)
  sky.addColorStop(0,'#15222d');sky.addColorStop(.24,'#526169');sky.addColorStop(.61,'#303537');sky.addColorStop(.96,'#62605a')
  g.fillStyle=sky;g.fillRect(0,0,512,512)
  for(let i=0;i<3;i++)for(let j=0;j<2;j++){
    const x=88+i*170,y=128+j*256
    g.strokeStyle=(i+j)%2===0?'#142d63':'#e0e0df'
    g.lineWidth=44
    g.beginPath();g.arc(x,y,74,i*2.7,i*2.7+(i===j?2:1.04)*Math.PI);g.stroke()
  }
  for(let i=0;i<8;i++){
    g.fillStyle='#ded9b450';g.fillRect(18+66*i,199,3,7)
    g.fillStyle='#e961514d';g.fillRect(18+66*i,190,20,7)
    g.fillStyle='#bcc8d439';g.fillRect(18+66*i,185,20,4)
  }
  for(let i=0;i<6;i++){
    g.fillStyle='#efeaea29';g.fillRect(18+i*103,0,2,512)
    g.fillStyle='#f6ffff70';g.fillRect(i*103,64,69,2)
  }
}

export function marketFinishes(){
  const floor=canvas(g=>{
    const {stone}=terrazzo()
    g.fillStyle='#c9c7c0';g.fillRect(0,0,512,512)
    g.globalAlpha=.19;g.drawImage(stone.image,0,0);stone.dispose()
    g.globalAlpha=1
    for(let i=0;i<512;i+=64){
      g.fillStyle='#635e5650';g.fillRect(0,i,512,1);g.fillRect(i,0,1,512)
    }
    for(const x of [72,340])for(const y of [74,437]){
      const shine=g.createRadialGradient(x,y,0,x,y,73)
      shine.addColorStop(0,'#f8ffff9b');shine.addColorStop(.18,'#f8ffff59');shine.addColorStop(1,'#f8ffff00')
      g.fillStyle=shine;g.fillRect(x-73,y-73,146,146)
    }
  })
  const ceiling=canvas(lining),shop=canvas(hakaniemiWindows),rib=canvas(g=>{
    for(let i=0;i<512;i++){
      const n=Math.floor(212+Math.sin(i*Math.PI/8)*14)
      g.fillStyle='rgb('+n+','+n+','+(n-7)+')';g.fillRect(i,0,1,512)
    }
    g.fillStyle='#686866'
    for(let j=0;j<512;j+=128)g.fillRect(0,j,512,1)
    g.fillRect(0,0,1,512)
  })
  const slab=new Batch(p=>p,floor,undefined,project),roof=new Batch(p=>p,ceiling,undefined,project)
  const glass=new Batch(p=>p),bay=new Batch(p=>p,shop),tile=new Batch(p=>p,rib)
  return {slab,roof,glass,tile,bay,
    finish(group:Group){
      const releases=[slab,roof,bay,tile,glass].map(b=>b.finish(group,b===glass?.43:1))
      return ()=>{for(const r of releases)r();for(const t of [floor,ceiling,shop,rib])t?.dispose()}
    }}
}
type Finishes=ReturnType<typeof marketFinishes>

export function marketShops(q:Batch,{bay,glass}:Finishes,y:number){
  const box=q.box.bind(q)
  const h=y+3.05,columns=[[215,-1081.2],[223,-1081.2],[215.6,-1073.4],[223.8,-1073.4],[235.35,-1073.46]]
  for(const [a,b,z,side] of [[215.2,236.18,-1072.6,-1],[239.82,265,-1072.6,-1],[227,265,-1080.9,1]]){
    const count=Math.ceil((b-a)/1.36),w=(b-a)/count
    for(let i=0;i<count;i++){
      const x=a+w*i,l=x+w,m=x+w*.5
      const cafe=side===1&&i<6,kiosk=side===-1&&x<223.6
      if(cafe){
        box(m,y+.065,z+.042,w,2.925,.073,0x344348)
        box(m,y+.75,z+.12,w,1.99,.042,i%2?0x4d4641:0x52453c)
        for(let k=0;k<4;k++)box(x+(k+.5)*w/4,y+1.15,z+.147,.082,.084,.021,k%2?0x734834:0xbd8340)
        box(m,y,z+side*.08,w,.73,.11,0x966d42)
        box(m,y+.732,z+side*.17,w,.078,.26,charcoal)
        for(let k=0;k<5;k++)box(x+(k+.5)*w/5,y+.81,z+side*.17,.025,2.09,.043,charcoal)
        for(let k=0;k<6;k++)box(m,y+.85+.31*k,z+side*.18,w,.03,.033,charcoal)
      }else if(kiosk){
        box(m,y,z+.03,w,2.96,.061,0x212933)
        const palette=[0xefb95d,0xcac1ab,0x775250,0x677c8e,0x658465,0xa77b65,0x336079]
        for(let row=0;row<5;row++){
          const base=y+.25+row*.35
          box(m,base,z+side*.074,w,.048,.095,steel)
          for(let j=0;j<8;j++){
            const start=x+j*w/8,c=palette[(row*4+j*3+i)%7],top=base+.23+.06*((i+j+row)%2)
            const p=(u:number,v:number):Point=>[start+u,v,z+side*.08]
            q.quad(p(.01,base),p(w/8,base),p(w/8,top),p(.01,top),c)
          }
        }
        box(m,y+2.01,z-.14,w,.5,.21,0x184678)
        box(m,y+2.46,z-.25,w,.06,.021,0xffd837)
      }else{
        const p=(u:number,v:number):Point=>[u,y+v,z+side*.036]
        bay.quad(p(x,.12),p(l,.12),p(l,2.93),p(x,2.93),0xffffff,[.42,.51,1.08,.76],.78)
      }
      if(kiosk||cafe){
        glass.quad([x,y,z+side*.27],[l,y,z+side*.27],[l,y+2.9,z+side*.27],[x,y+2.9,z+side*.27],0x57839d,[.11,.16,.47,.23])
        box(m,y+1.893,z+side*.27,w*.69,.019,.01,0x647074)
      }
      box(x,y,z+side*.1,.071,3.04,.115,charcoal)
      box(m,y,z+side*.101,w,.108,.103,steel)
      box(m,y+2.87,z+side*.108,w,.165,.22,charcoal)
    }
    box((a+b)/2,y+2.19,z+side*.124,b-a,.033,.034,0x5c605f)

  }
  for(const [x,z] of columns){
    for(let i=0;i<20;i++){
      const p=(j:number,t:number):Point=>[x+.34*Math.cos(j*Math.PI/10),y+t,z+.34*Math.sin(j*Math.PI/10)]
      const tone=(j:number)=>.35+Math.cos(j*Math.PI/10+.7)**2
      q.quad(p(i,0),p(i+1,0),p(i+1,1.06),p(i,1.06),0x958877,[tone(i)*.56,tone(i+1)*.56,tone(i+1),tone(i)])
      q.quad(p(i,1.06),p(i+1,1.06),p(i+1,3.05),p(i,3.05),0xf5f2ee,[tone(i)*.94,tone(i+1)*.94,tone(i+1),tone(i)])
    }
  }
  for(const z of [-1076.88,-1076.51])box(240,y+.004,z,49,.005,.034,0x4b504f)
  box(240,y+.004,-1076.7,49,.006,.31,0x3b3836)
  box(238,y+.004,-1074.6,.33,.007,3.8,0x3b3836)
  for(let x=218;x<265;x+=8.7){
    const z=x<227?-1079.3:-1076.75,w=x<227?13.38:8.33
    box(x,h-.087,z,.22,.077,w,charcoal)
    q.quad([x-.026,h-.089,z-w/2],[x+.026,h-.089,z-w/2],[x+.026,h-.089,z+w/2],[x-.026,h-.089,z+w/2],white)
  }
  for(let i=0;i<9;i++){
    box(211.13+i*1.869,y,-1085.96,.044,3.05,.094,steel)
    box(264.956,y,-1080.47+i*.926,.094,3.05,.044,steel)
  }
  for(const z of [-1085.86,-1080.8]){
    const x=z<-1081?218.7:230.11
    box(x,h-.16,z,6.01,.087,.19,charcoal)
    box(x,h-.18,z,5.88,.03,.17,white)
  }
  box(201.25,y+.002,-1058.66,.25,.006,8.52,charcoal)
  for(const z of [-1064.15,-1064.23,-1064.31])box(197.64,y+.001,z,5.93,.009,.038,steel)
  box(201.25,y+.001,-1064.78,.25,.006,4.08,charcoal)
  const p=(x:number,z:number):Point=>[x,y+.006,z]
  q.quad(p(201.125,-1066.82),p(201.375,-1066.82),p(213.83,-1076.54),p(213.55,-1076.84),charcoal)
  box(214.65,y+.001,-1076.7,2.04,.006,.31,charcoal)
  for(const [x,z] of columns){
    const l=(a:number,r:number):Point=>[x+r*Math.cos(a),y+.002,z+r*Math.sin(a)]
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=a+Math.PI/8
      glass.quad(l(a,.32),l(b,.32),l(b,.78),l(a,.78),0x726856,[.01,.01,1.77,1.77])
    }
  }
}

export function marketEntrances(q:Batch,{glass}:Finishes,signs:ReturnType<typeof concourseSigns>,dY:number,eY:number){
  const box=q.box.bind(q)
  signs.face([202.976,-1047.28],[1,0],eY+2.538,3.55,.391,['E','Siltasaarenkatu','Broholmsgatan','↑'])
  signs.face([201.23,-1051.939],[0,-1],eY+2.37,1.23,.312,'lift')
  box(201.23,eY+2.33,-1052,1.29,.40,.093,charcoal)
  box(199.26,eY+.003,-1047.28,7.68,.005,.26,charcoal)
  for(const x of [195.54,201.23])box(x,eY+.003,-1049.58,.26,.0049,4.36,charcoal)
  for(const z of [-1051.2,-1051.28,-1051.36])box(197.09,eY+.007,z,5.71,.003,.038,steel)
  const pole=240.17
  box(pole,dY-.12,-1058.85,.092,4.55,.092,steel)
  box(pole,dY+4.16,-1058.85,.68,1.05,.68,0xd32721)
  for(const [x,z] of [[0,1],[0,-1],[-1,0],[1,0]])
    signs.face([pole-.342*x,-1058.85-.342*z],[x,z],dY+4.51,.676,.68,'metro')
  for(const x of [236.18,239.82]){
    for(let i=0;i<8;i++){
      const a=-1059-i*1.4,b=a-1.4
      box(x,dY+.295,a,.088,3.2,.063,charcoal)
      glass.quad([x,dY+.29,a],[x,dY+.29,b],[x,dY+3.51,b],[x,dY+3.51,a],0x426577,[.16,.22,.93,.87])
      box(x,dY+1.91,(a+b)/2,.072,.054,1.41,charcoal)
    }
    for(const h of [.28,2.43,3.41])box(x,dY+h,-1064.6,.096,.088,11.21,charcoal)
    for(const h of [.86,1.23])box(x,dY+h,-1064.6,.046,.026,11.15,0x939998)
    box(x,dY+.3,-1070.2,.117,3.18,.117,charcoal)
  }
  for(const side of sides){
    const x=238+side*.99
    box(x,dY+3.41,-1064.6,.131,.08,11.1,charcoal)
    q.quad([x-.041,dY+3.328,-1059.35],[x+.041,dY+3.328,-1059.35],[x+.041,dY+3.328,-1069.6],[x-.041,dY+3.328,-1069.6],white)
    for(const h of [1.01,2.36])box(x,dY+h,-1070.115,1.98,.061,.14,charcoal)
  }
  box(238,dY+.02,-1070.115,.071,3.42,.14,charcoal)
  for(const streetD of [true,false]){
    const y=streetD?dY:eY
    const at=(u:number,h:number,s:number):Point=>streetD?[238+u,y+h,-1059+s]:[203.22+s,y+h,-1047.28-u]
    function trim(u:number,h:number,s:number,w:number,r:number,d:number,tint:number){
      box(...at(u,h,s),streetD?w:d,r,streetD?d:w,tint)
    }
    for(const sign of sides){
      const a=sign*1.095,b=sign*1.69
      for(const u of [a,b])trim(u,.02,.094,.084,2.46,.136,charcoal)
      glass.quad(at(a,.07,.092),at(b,.07,.092),at(b,2.39,.092),at(a,2.39,.092),0x526576)
      const edge=sign*1.073
      for(const h of [.026,.94,2.31])trim(edge,h,-.38,.074,.071,.96,charcoal)
      trim(edge,.026,-.84,.074,2.33,.075,charcoal)
      trim(edge-sign*.042,.78,-.684,.057,.59,.056,steel)
      glass.quad(at(edge,.06,.085),at(edge,.06,-.83),at(edge,2.32,-.83),at(edge,2.32,.085),0x486778)
      trim(sign*.556,2.335,-.017,1.12,.115,.15,charcoal)
      trim(sign*.556,2.326,-.07,1.04,.022,.041,white)
      for(let j=1;j<5;j++)trim(edge,1.32,-j*.156,.036,.038,.038,white)
    }
    trim(0,0,-.08,2.15,.011,.44,0x525354)
    for(let i=0;i<9;i++)trim(0,.01,-.26+i*.044,2.08,.005,.009,steel)
  }
  for(let i=0;i<5;i++){
    box(203.36,eY-.04,-1051.75+i*.525,.06,2.514,.067,charcoal)
    box(203.35,eY+.12,-1051.53+i*.525,.06,2.25,.408,0x40525e)
  }
  box(203.44,eY+2.982,-1047.28,.725,.076,4.17,charcoal)
  box(203.69,eY+2.948,-1047.28,.076,.035,3.68,white)
}

export function marketBoards(group:Group,q:Batch,y:number,dY:number,eY:number){
  const labels=['D','E','lift','work','notice','cafe','kiosk','street-D','street-E'] as const
  type Label=typeof labels[number]
  const atlas=typeof document==='undefined'?undefined:paint(1024,144*labels.length,c=>{
    labels.forEach((s,i)=>{
      const t=144*(labels.length-i-1)
      if(s==='notice'){
        c.fillStyle='#ffde33';c.fillRect(0,t,1024,144)
        c.fillStyle='#1f2020';c.textAlign='center';c.textBaseline='middle'
        c.save();c.scale(4,1);c.font='bold 30px Arial'
        c.fillText('Ei kulkua metroon',128,t+26,239)
        c.font='23px Arial';c.fillText('Ingen passage',128,t+56);c.fillText('till metron',128,t+82)
        c.font='bold 29px Arial';c.fillText('Metro A / B',128,t+118);c.restore()
      }else if(s==='work'){
        c.fillStyle='#ffde33';c.fillRect(0,t,1024,144)
        c.fillStyle='#1f2020';c.textAlign='center';c.textBaseline='middle'
        c.font='bold 59px Arial'
        c.fillText('Ei kulkua metroon  ·  Metro A / B',512,t+42,963)
        c.font='46px Arial';c.fillText('Ingen passage till metron',512,t+106)
      }else if(s==='kiosk'||s==='cafe'){
        c.fillStyle=s==='cafe'?'#181614':'#004483';c.fillRect(0,t,1024,144)
        c.fillStyle=s==='cafe'?'#cadac7':'#ffffff';c.textAlign='center';c.textBaseline='middle'
        c.font=s==='cafe'?'bold 92px Georgia':'bold 120px Arial'
        c.fillText(s==='cafe'?'ESPRESSO HOUSE':'R-kioski',512,t+79,967)
      }else if(s==='lift'){
        exitBoard(c,t,144,['E','Siltasaarenkatu','Broholmsgatan'],'↑',0,1024,144,true)
      }else if(s==='D'||s==='E'){
        stationName(c,t,72,'Hakaniemi','Hagnäs')
        if(s==='D')exitBoard(c,t+72,72,[...hakaniemiTramStops,['tram']],'↑')
        else exitBoard(c,t+72,72,['E','Siltasaarenkatu','Broholmsgatan'],'↑',0,1024,72,true)
      }else{
        hallStrip(c,t,144,'Hakaniemi','Hagnäs',s.slice(-1))
        c.save();c.translate(72,0);stationName(c,t,72,'Hakaniemi','Hagnäs',952);c.restore()
        signSymbol(c,'M',0,t,72)
        signSymbol(c,s==='street-D'?'↓':'access',801,t+72,71)
        signSymbol(c,'camera',875,t+72,71)
      }
    })
  })
  const b=new Batch(p=>p,atlas)
  const face=(s:Label,x:number,base:number,z:number,w:number,h:number,dx:number,dz:number)=>{
    const at=(d:number,t:number):Point=>[x+dx*d,base+t,z+dz*d]
    const offset=(labels.indexOf(s)+.008)/labels.length
    q.quad(at(-w*.51,-.024),at(w*.51,-.024),at(w*.51,h+.024),at(-w*.51,h+.024),charcoal)
    const p=(u:number,v:number):Point=>[x+dx*u*w+dz*-.008,base+v,z+dz*u*w+dx*.008]
    b.quad(p(-.5,0),p(.5,0),p(.5,h),p(-.5,h),white,undefined,1,.984/labels.length,offset)
  }
  face('street-D',238,dY+2.475,-1058.865,3.57,.51,1,0)
  face('street-E',203.378,eY+2.507,-1047.28,3.78,.464,0,-1)
  face('notice',236.61,dY+1.03,-1058.804,.61,.41,1,0)
  face('notice',203.405,eY+1.04,-1049.95,1.12,.52,0,-1)
  face('D',238,y+2.41,-1072.72,3.62,.579,-1,0)
  face('E',197.12,y+2.403,-1063.63,5.96,.572,-1,0)
  face('lift',201.23,y+2.31,-1054.454,1.49,.304,-1,0)
  face('kiosk',219.5,y+2.039,-1072.899,3.56,.374,-1,0)
  face('cafe',231,y+.17,-1080.687,3.22,.393,1,0)
  face('work',218.7,y+1.37,-1085.9,3.43,.67,1,0)
  face('work',264.92,y+1.37,-1076.77,3.43,.67,0,1)
  const dispose=b.finish(group)
  return ()=>{dispose();atlas?.dispose()}
}
