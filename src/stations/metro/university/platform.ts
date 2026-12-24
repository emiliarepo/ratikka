import {bandRed,bandWhite} from '../../parts/platforms/symbols.js'
import type {PlatformInterior} from '../../parts/platforms/interior.js'
import type {Point} from '../../parts/platforms/frame.js'
import {finishes,platformBoard,trackBoard} from './finishes.js'
import {universityBank as bank} from './public-fit.js'

type Finish=ReturnType<typeof finishes>
const granite=0xe6e1d9,steel=0xc6c1b6,ink=0x262528,cream=0xfffaf0,red=0xc42a13
const width=6.6,apron=14.4,roof=3.79
const sides=[-1,1],even=[1,1,1,1]

function* track(room:PlatformInterior,{stone,screen,grid,glass,art,safetySigns,board}:Finish,k:number){
  const {frame:{half,length},solid:b,block,sign,boards,rock,dots,high}=room
  const p=(x:number,d:number,y:number):Point=>[x,y,k*(half(x)-d)]
  const box=(x:number,y:number,d:number,w:number,h:number,t:number,c:number)=>b.box(x,y,p(x,d,0)[2],w,h,t,c)
  const wall=(a:number,l:number,d:number,y:number,t:number,c:number,shade=[.65,.63,1,.97])=>
    b.quad(p(a,d,y),p(l,d,y),p(l,d,t),p(a,d,t),c,shade)
  const slab=(a:number,l:number,d:number,e:number,y:number,c:number,light=1)=>
    b.quad(p(a,d,y),p(l,d,y),p(l,e,y),p(a,e,y),c,[light,light,light,light])
  const h=3.47,outer=-4.71
  wall(0,length,0,-1.62,0,0x646469)
  wall(0,length,-.006,-.19,-.015,0xaba9a4)
  rock.quad(p(0,outer,-1.72),p(length,outer,-1.72),p(length,outer,3),p(0,outer,3),0x293d5c,[.28,.27,.68,.68],length/3,1.3)
  for(const [d,y,t,c] of [[-4.51,-.55,-.43,0xe3aa29],[-4.53,-.19,-.15,ink],[-4.53,-.32,-.28,ink],
    [-4.54,.48,2.13,0x3a393a],])wall(0,length,d,y,t,c)
  wall(0,length,-4.55,2.22,2.53,bandWhite,even)
  wall(0,length,-4.55,2.53,2.84,bandRed,even)
  const count=high?18:10
  const arch=(x:number,i:number)=>p(x,outer+2.6*(1-Math.cos(i*Math.PI/count)),2.84+3.68*Math.sin(i*Math.PI/count))
  for(let i=0;i<count;i++){
    yield
    const a=arch(0,i),c=arch(length,i+1),light=(j:number)=>.13+.59*Math.cos(j*Math.PI/count)**4
    rock.quad(a,arch(length,i),c,arch(0,i+1),0x223555,[light(i),light(i),light(i+1),light(i+1)],length/3,.27,i*.27)
    for(const x of [0,length]){
      yield
      const [,,z]=arch(x,i),[,,u]=arch(x,i+1)
      const bottom=Math.max(2.84,Math.min(arch(x,i)[1],arch(x,i+1)[1],4.17))
      b.quad(arch(x,i),arch(x,i+1),[x,bottom,u],[x,bottom,z],ink)
    }
  }
  const pitch=length/12,halfBoard=k*trackBoard.width/2
  for(let i=0;i<12;i++){
    yield
    const a=i*pitch,l=a+pitch,x=(a+l)*.5
    board(p(x+halfBoard,-4.535,2.22),p(x-halfBoard,-4.535,2.22),trackBoard.height,k>0?0:1)
    const panel=(m:number,n:number,id:number)=>{
      const start=k>0?n:m,end=k>0?m:n
      if(id===1)sign(p(start,-4.495,.63),p(end,-4.495,.63),1.37,boards.diagram)
      else art.quad(p(start,-4.498,.56),p(end,-4.498,.56),p(end,-4.498,2.056),p(start,-4.498,2.056),
        granite,[.46,.53,.78,.69],1,.235,id===0?.241:.003)
      wall(m,m+.04,-4.486,.5,2.1,steel)
    }
    panel(a+.024,l-1.42,i%4===1?1:i%3===0?2:0)
    grid.quad(p(l-1.36,-4.5,.58),p(l,-4.5,.58),p(l,-4.5,2.06),p(l-1.36,-4.5,2.06),steel)
    for(let j=0;j<6;j++)wall(a+j*pitch/6,a+j*pitch/6+.054,-4.49,-.47,.36,ink)
  }

  const d=[0,.48,.78,.87,1.15,1.5,1.8,2.25,2.97,3.8,4.35,5,5.55,6.1,width]
  const edgeLight=[.98,1.01,1.19,1.19,1.05,.94,.85,.76,.61,.57,.67,.81,.76,.57,.29]
  const tileCount=Math.ceil(length/.9)
  for(let j=0;j<tileCount;j++)for(let i=0;i<d.length-1;i++){
    yield
    const a=length*j/tileCount,l=length*(j+1)/tileCount
    const light=(x:number,n:number)=>edgeLight[n]+.11*Math.cos(Math.PI*x/1.8+Math.PI)*d[n]/width+(x<apron&&d[n]>5?.29:0)
    const batch=i===2?dots:stone
    batch.quad(p(a,d[i],0),p(l,d[i],0),p(l,d[i+1],0),p(a,d[i+1],0),i===1?0x575353:i===2?0xffefbb:granite,
      [light(a,i),light(l,i),light(l,i+1),light(a,i+1)],3,.32)
  }
  const accent=k>0?0x40516b:0x71352c
  for(let x=2.1;x<length-.3;x+=4.5)slab(x,x+.3,1.5,1.8,.002,accent,.86)

  const bays=Math.ceil(length/1.2)
  for(let i=0;i<bays;i++){
    yield
    const a=i*length/bays,l=(i+1)*length/bays
    screen.quad(p(a,-.08,h),p(l,-.08,h),p(l,1.81,h),p(a,1.81,h),0xd6cfc3,[.96,.97,.55,.53],1,2)
    slab(a+.018,l-.018,-.08,.29,h-.018,0xf7fbff,1.44)
    wall(a,l,1.81,h,roof,0xaba397)
    wall(a+.018,l-.018,-.078,h-.055,h+.039,0xfffcfa,[1.44,1.36,1.44,1.45])
    wall(a,a+.018,1.816,h,roof,ink)
    grid.quad(p(a,1.81,roof),p(l,1.81,roof),p(l,width,roof),p(a,width,roof),0xe7dcd0,[.39,.38,1.2,.94],1,4)
    if(i%3===1){
      wall(a+.032,l-.032,width-.034,3.34,3.411,0xfffcf6,[.74,1.22,1.28,.96])
      slab(a,l,4.81,5.19,roof-.021,0x989088)
      slab(a+.039,l-.039,4.86,5.14,roof-.025,cream,1.35)
    }
  }
  const xEnd=length-.013
  const face=(x:number,d:number,e:number,y:number,t:number,color:number)=>
    b.quad(p(x,d,y),p(x,e,y),p(x,e,t),p(x,d,t),color,[.62,.68,1,.94])
  face(length,0,width,0,roof,0xc0bcb2)
  face(xEnd,0,width,2.53,2.84,bandRed)
  for(const d of [1.32,2.74,4.16,5.58])face(xEnd,d,d+.014,0,2.51,0x716c62)
  face(xEnd-.01,2.37,4.49,.95,2.13,ink)
  for(const d of [2.41,3.45])face(xEnd-.018,d,d+1.01,1,2.08,0x88878a)

  const span=length-apron,n=Math.round(span/14.5),run=span/n
  for(let i=0;i<n;i++){
    yield
    const a=apron+i*run,l=a+run,m=a+run*.5
    for(const [y,t,color] of [[0,.61,granite],[.61,2.23,0x434047],[2.84,roof,0x353030]])
      wall(a,l,width,y,t,color,[.67,.65,.89,.88])
    wall(a,l,width,2.23,2.535,bandWhite,even)
    wall(a,l,width,2.535,2.84,bandRed,even)
    for(const y of [.22,.42])wall(a,l,width-.009,y,y+.009,0x817870)
    for(const y of [.59,2.21,2.83])wall(a,l,width-.076,y,y+.035,steel)
    sign(p(m-k*4,width-.025,2.23),p(m+k*4,width-.025,2.23),.61,boards.ribbon(-k,m,0))
    for(let j=0;j<10;j++){
      yield
      const left=a+j*run/10,right=left+run/10,metal=(j+2*i)%10<2
      const surface=metal?screen:glass
      const g=width-.027
      surface.quad(p(left,g,.625),p(right,g,.625),p(right,g,2.21),p(left,g,2.21),
        metal?0xc2bdb8:0x35343a,[.55,.61,1.21,.84])
      wall(left,left+.061,width-.076,.62,2.216,0x514c44)
      wall(left+.004,left+.043,width-.081,.62,2.216,steel)
      wall(left+.005,left+.014,width-.087,.62,2.216,cream)
      wall(left,left+.026,width-.022,2.86,roof,0x96948f)
      wall(left,left+.011,width-.012,0,.59,0x8e8478)
    }
    const bx=m+2.8
    for(const j of [-1,0,1])block(bx+j,p(bx+j,width-.43,0)[2],.54)
    const tile=0x6a322c
    stone.quad(p(bx-1.81,width-1.5,.003),p(bx+1.79,width-1.5,.003),p(bx+1.79,width,.003),p(bx-1.81,width,.003),tile,[.9,.92,.3,.28])
    for(const y of [.015,.315])wall(bx-1.81,bx+1.79,width-.016,y,y+.286,tile,[.33,.33,.13,.14])
    for(const j of [-1,1])box(bx+j,.24,width-.43,.086,.14,.72,ink)
    box(bx,.34,width-.49,2.89,.063,.22,ink)
    const profile=[
      [.15,.89,.16,.943,1.08],[.16,.943,.19,.936,1.32],[.19,.936,.20,.82,.92],
      [.201,.811,.216,.675,.86],[.218,.664,.236,.561,1],[.236,.561,.259,.518,.97],
      [.259,.518,.301,.485,1.12],[.301,.485,.362,.476,1.1],
      [.374,.475,.536,.469,1.26],[.546,.469,.724,.477,1.16],
      [.724,.477,.757,.469,1.37],[.757,.469,.772,.451,.95],[.772,.451,.77,.424,.64],
    ]
    for(let j=-2;j<=2;j++){
      yield
      const x=bx+j*.59
      for(const [s,y,t,h,light] of profile){
        const face=(u:number,d:number,v:number)=>p(x+u,width-d,v)
        const l=face(-.282,s,y),r=face(.282,s,y),a=face(-.282,t,h),e=face(.282,t,h)
        const edge=(u:number,d:number,v:number)=>face(u,d-.035,v-.034)
        const wood=j%2?0xe8b776:0xe9bc7a
        b.quad(l,r,e,a,wood,[light,light,light*.87,light*.89])
        for(const u of [-.282,.282])
          b.quad(face(u,s,y),face(u,t,h),edge(u,t,h),edge(u,s,y),0xa87a45,[.72,.88,.67,.58])
        b.quad(a,e,edge(.282,t,h),edge(-.282,t,h),0x6b5133)
      }
    }
    for(const j of [-1,1]){
      yield
      const x=bx+j*1.03
      box(x,.31,width-.153,.083,.32,.11,ink)
      box(x,.393,width-.328,.084,.038,.346,ink)
      box(x,.54,width-.105,.064,.272,.058,ink)
    }
    const bin=bx-2.14
    for(let j=0;j<10;j++){
      yield
      const rim=(i:number,y:number)=>p(bin+.132*Math.cos(Math.PI*i/5),width-.23+.132*Math.sin(Math.PI*i/5),y)
      const l=.65+.43*Math.cos(j*2.15)
      b.quad(rim(j,.49),rim(j+1,.49),rim(j+1,.84),rim(j,.84),steel,[l*.7,l*.7,l,l])
      b.quad(rim(j,.84),rim(j+1,.84),rim(j+1,.878),rim(j,.878),0xeee7db)
    }
    if(i%2===0){
      const x=m-3.5
      box(x,.65,width-.12,1.57,1.25,.12,0x8b8b8b)
      box(x,.69,width-.196,.018,1.19,.027,ink)
      for(const j of [-1,1]){
        box(x+j*.33,1.1,width-.199,.257,.29,.03,red)
        box(x+j*.33,1.17,width-.221,.085,.161,.025,cream)
        const d=width-1.56,u=x+j*.055
        safetySigns.quad(p(u,d-.28*k*j,2.59),p(u,d+.28*k*j,2.59),p(u,d+.28*k*j,3.15),p(u,d-.28*k*j,3.15),cream,undefined,1,.66)
      }
      box(x,2.57,width-1.56,.092,.601,.602,ink)
      box(x,3.16,width-1.56,.036,.63,.036,steel)
    }
  }
  for(const x of [22.8,51.6,95.4,124.2]){
    yield
    const d=3.04
    box(x,3.04,d,.102,.38,.701,ink)
    box(x,3.42,d,.04,.37,.036,steel)
    for(const j of sides){
      yield
      const u=x+j*.056
      safetySigns.quad(p(u,d-.34*k*j,3.05),p(u,d+.34*k*j,3.05),p(u,d+.34*k*j,3.41),p(u,d-.34*k*j,3.41),cream,undefined,1,.325,.672)
    }
  }
}

function* crossing({frame:{length,half,local},solid:b,tiles,sign,boards,block}:PlatformInterior,{screen,grid,board,mirror,vitrine}:Finish){
  const radius=(x:number)=>half(x)-width,box=b.box.bind(b)
  const travel=Math.hypot(bank.landing[0]-bank.to[0],bank.landing[2]-bank.to[2])
  const mouth:Point=[bank.to[0]+(bank.landing[0]-bank.to[0])*bank.mouth/travel,bank.landing[1],
    bank.to[2]+(bank.landing[2]-bank.to[2])*bank.mouth/travel]
  const centre=local(mouth)[2]+bank.apronCentre
  const stop=radius(apron)
  for(const k of sides){
    yield
    const l=centre+k*(bank.apronHalf+bank.wing),r=k*radius(0),n=Math.ceil(Math.abs(l-r)/1.2)
    for(let i=0;i<n;i++){
      yield
      const u=l+(r-l)*i/n,v=l+(r-l)*(i+1)/n
      screen.quad([0,0,u],[0,0,v],[0,roof,v],[0,roof,u],granite,[.55,.59,.98,.89],1,3)
    }
    const p=(x:number,z:number,y:number):Point=>[x,y,k*z]
    const lo=radius(0)
    for(let i=0;i<12;i++)for(let j=0;j<14;j++){
      yield
      const at=(u:number,v:number)=>p(u*1.2,v*radius(u*1.2)/14,0)
      const glow=(u:number,v:number)=>{
        const shadow=Math.hypot(u*1.2-13.3,Math.abs(k*v*1.19-centre)-4.5)
        return .57+.38*Math.sin(u/12*Math.PI)+.12*Math.cos(u*2.9)*Math.cos(v*3)-.45*Math.exp(-shadow*shadow)
      }
      tiles.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),0xfff9eb,
        [glow(i,j),glow(i+1,j),glow(i+1,j+1),glow(i,j+1)],.5,.5)
    }
    mirror.quad(p(0,0,3.55),p(apron,0,3.55),p(apron,stop,3.55),p(0,lo,3.55),0xffffff)
    b.quad(p(0,lo,3.55),p(apron,stop,3.55),p(apron,stop,roof),p(0,lo,roof),0x564f49)
    const edge=(x:number)=>radius(x)
    for(let i=0;i<12;i++){
      yield
      const x=apron*i/12,l=apron*(i+1)/12
      grid.quad(p(x,0,roof+.06),p(l,0,roof+.06),p(l,edge(l),roof+.06),p(x,edge(x),roof+.06),granite,[1,.9,.72,.72],1,14)
    }
    b.quad(p(0,lo,roof),p(apron,stop,roof),p(apron,stop,roof+.07),p(0,lo,roof+.07),steel)
    const z=k*(lo+2.61),turn=k>0?boards.right:boards.left
    box(.11,2.52,z,.2,.624,4.62,ink)
    sign([.217,2.56,z+2.26],[.217,2.56,z-2.26],.55,turn)
    box(.11,3.14,z,.07,.63,.07,steel)
    for(const x of [3.8,11]){
      yield
      const z=centre+8.22*k
      box(x,2.62,z,3.47,.47,.132,ink)
      for(const d of sides)box(x+d*1.41,3.09,z,.043,.76,.048,steel)
      sign([x-1.68*k,2.65,z+.07*k],[x+1.68*k,2.65,z+.07*k],.406,k>0?boards.left:boards.right)
      sign([x+1.68*k,2.65,z-.07*k],[x-1.68*k,2.65,z-.07*k],.406,k>0?boards.eastbound:boards.westbound)
    }
  }
  for(const [x,span] of [[0,half(0)],[length,radius(length)]])for(const k of sides){
    yield
    const l=x===0?radius(0):0,r=span
    screen.quad([x,0,k*l],[x,0,k*r],[x,roof,k*r],[x,roof,k*l],granite,[.51,.59,.91,.98],(r-l)/1.22,3)
  }
  for(const [y,t,tone] of [[0,.17,ink],[.17,2.22,granite],[2.22,2.53,bandWhite],[2.53,2.84,bandRed],[2.84,roof+.07,0x646363]]){
    yield
    const panel=y===.17?tiles:b
    panel.quad([apron,y,-stop],[apron,y,stop],[apron,t,stop],[apron,t,-stop],tone,tone===bandWhite||tone===bandRed?even:[.71,.69,1.03,1.04],13,1)
  }
  for(const x of [3.6,12.4]){
    yield
    sign([apron-.018,2.53,x-4.45],[apron-.018,2.53,x+4.45],.31,0)
    if(x===3.6){
      box(apron-.09,.61,x,.171,1.39,5.67,ink)
      sign([apron-.18,.67,x-2.78],[apron-.18,.67,x+2.78],1.27,boards.diagram)
    }else{
      box(apron-.09,.86,x,.15,1.31,2.47,0x686b6b)
      box(apron-.17,1.01,x,.027,1.033,.026,ink)
      for(const k of sides){
        box(apron-.179,1.51,x+k*.62,.026,.29,.26,red)
        box(apron-.198,1.57,x+k*.62,.016,.16,.073,cream)
        box(apron-.2,1.46,x+k*.089,.042,.192,.032,steel)
      }
    }
  }
  const mirrorWall=(z:number,y:number):Point=>[apron-.25,y,centre+z]
  box(apron-.12,.04,centre,.23,3.54,10.5,0xcac1b2)
  for(const z of [-5.2,-4,-2.8,-1.6,-.4,.8,2,3.2,4.4])
    box(apron-.236,.04,centre+z,.006,3.46,.014,0x897c70)
  for(const y of [.01,1.12,2.24,3.36])
    box(apron-.236,y,centre,.008,.013,10.5,0x978a78)
  vitrine.quad(mirrorWall(-3.78,.05),mirrorWall(3.78,.05),mirrorWall(3.78,2.81),mirrorWall(-3.78,2.81),0xffffff)
  for(let i=0;i<9;i++){
    yield
    box(apron-.253,.046,centre-3.78+.945*i,.014,2.77,.013,0x99978f)
    box(apron-.261,.052,centre-3.776+.945*i,.008,2.74,.005,0xe2ddd5)
  }
  for(const t of [.86,2.81])box(apron-.262,t,centre,.03,.046,7.6,0x45413c)
  for(const side of sides){
    yield
    const x=apron-1.10,z=centre+side*4.29
    block(x,z,.53)
    for(let i=0;i<16;i++){
      yield
      const rim=(j:number,y:number,r:number):Point=>[x+r*Math.cos(j*Math.PI/8),y,z+r*Math.sin(j*Math.PI/8)]
      for(const [a,d,r,tone] of [[.025,.094,.452,ink],[.093,.98,.438,steel],[.98,2.12,.446,cream],[2.12,3.57,.428,steel]]){
        const l=(j:number)=>tone===cream?1.26:.19+1.12*Math.pow(Math.sin(j*.83),6)+.14*Math.sin(j*.27)
        b.quad(rim(i,a,r),rim(i+1,a,r),rim(i+1,d,r),rim(i,d,r),tone,[l(i),l(i+1),l(i+1)*1.13,l(i)*1.11])
      }
    }
    const trash=z+side*.69
    block(x,trash,.43)
    box(x,.046,trash,.58,1.02,.58,0xe8e6d9)
    box(x,.043,trash,.583,.08,.583,ink)
    box(x-.296,.83,trash,.019,.118,.398,ink)
    box(x-.301,.813,trash,.03,.019,.432,steel)
    for(let i=0;i<12;i++){
      yield
      const cap=(j:number,k:number):Point=>[x+.29*k,1.065+.278*Math.sin(j*Math.PI/12),trash+.289*Math.cos(j*Math.PI/12)]
      const glow=.19+1.32*Math.pow(Math.sin(i*.68),6)
      b.quad(cap(i,-1),cap(i,1),cap(i+1,1),cap(i+1,-1),steel,[glow,glow,.81,.94])
      for(const k of sides)b.quad(cap(i,k),cap(i+1,k),[x+.29*k,1.065,trash],[x+.29*k,1.065,trash],steel)
    }
    for(let i=0;i<3;i++){
      yield
      const icon=(a:number,r:number):Point=>[x-.31,.46+r*Math.sin(a),trash+r*Math.cos(a)]
      const a=i*Math.PI*2/3-.54
      b.quad(icon(a,.184),icon(a+.88,.176),icon(a+.88,.083),icon(a,.105),0x00875c)
      b.quad(icon(a+.78,.215),icon(a+1.45,.141),icon(a+.79,.052),icon(a+.79,.052),0x00875c)
    }
  }
  const lamp=(s:number,z:number,r:number)=>{
    const p=(i:number,d:number,y:number):Point=>[s+Math.cos(i)*d,y,z+Math.sin(i)*d]
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,v=(i+1)*Math.PI/5
      b.quad(p(a,r,3.421),p(v,r,3.421),p(v,r,3.58),p(a,r,3.58),ink)
      b.quad(p(a,0,3.421),p(v,0,3.421),p(v,r,3.421),p(a,r,3.421),ink)
      b.quad(p(a,0,3.417),p(v,0,3.417),p(v,r*.82,3.417),p(a,r*.82,3.417),cream,[1.78,1.78,1.3,1.3])
    }
  }
  for(const x of [1.22,3.77,6.32,8.87,11.42]){
    yield
    for(let i=-6;i<=6;i++){
      yield
      const z=i*2.35
      lamp(x,z,.15)
      box(x,3.56,z,.045,.29,.045,steel)
      if(x===1.22&&z>centre-4.2&&z<centre+4.2)continue
      for(const k of sides){
        const p=(u:number,d:number):Point=>[x+u,.003,z+d*k]
        b.quad(p(-.046,0),p(.046,0),p(.046,.047),p(-.046,.047),0x6a6a67)
        b.quad(p(-.021,0),p(.021,0),p(.021,.022),p(-.021,.022),cream)
      }
    }
  }
  for(const k of sides){
    yield
    const z=centre+k*2.35,span=platformBoard.width/2
    box(7.27,2.46,z,.18,.72,3.98,ink)
    for(const t of sides)box(7.27,3.18,z+t*1.53,.038,.67,.038,steel)
    board([7.17,2.50,z-span],[7.17,2.50,z+span],platformBoard.height,k>0?2:3)
    board([7.37,2.50,z+span],[7.37,2.50,z-span],platformBoard.height,4)
  }
  for(let x=apron+.5;x<length;x+=.95)for(const k of sides)block(x,k*(radius(x)-.54),.59)
  for(let x=apron+1.23;x<length;x+=2.21){
    yield
    const w=radius(x)-1.5,n=Math.ceil(2*w/2.1)
    for(let i=0;i<=n;i++)block(x,-w+2*w*i/n,1.53)
  }
  for(let z=-stop+.5;z<stop;z+=.91)block(apron+.21,z,.59)
  return centre
}

export function* interior(room:PlatformInterior){
  const surface=finishes(room)
  for(const k of sides)yield* track(room,surface,k)
  const centre=yield* crossing(room,surface)
  return yield* surface.finishing(centre)
}
