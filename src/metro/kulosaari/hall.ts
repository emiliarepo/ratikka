import type {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {Batch,type Point} from '../stations/frame.js'
import {paint} from '../stations/finishes.js'
import type {plan} from './native-lobby.js'
import {clockDial} from '../displays/index.js'
import {transom} from './native-underpass.js'
import {hallDetails,paving} from './panels.js'

const steel=0x9ca5a7,trim=0xc3c6c1,ink=0x252b30,light=0xfffaeb,white=0xe6e5df
export function dressHall(root:Group,solid:Batch,glass:Batch,p:typeof plan,world:(at:Point)=>Point,island:number){
  const {toe,head,axis,apron,lightwell,lower:lo,upper:hi,upperDoor:door,liftD,liftFront:front,liftBack:back}=p
  const gate=toe-apron-.96
  const box=solid.box.bind(solid)
  const signs=concourseSigns(solid,'Kulosaari','Brändö')
  function plate(s:number,y:number,d:number,ds:number,dd:number,w:number,h:number,text:Parameters<typeof signs.face>[5]){
    const [x,,z]=world([s,y,d]),[u,,v]=world([s+ds,y,d+dd])
    signs.face([x,z],[u-x,v-z],y,w,h,text)
  }
  const atlasHeight=3328
  const artwork=typeof document==='undefined'?undefined:paint(1024,atlasHeight,hallDetails)
  const panels=new Batch(world,artwork)
  function detail(s:number,y:number,d:number,ds:number,dd:number,w:number,h:number,row:number){
    const p=(u:number,v:number):Point=>[s+ds*w*u,y+v*h,d+dd*w*u]
    const end=row===8?2176:(row+1)*256
    panels.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,undefined,1,(end-row*256-4)/atlasHeight,1-(end-2)/atlasHeight)
  }
  function grille(a:number,b:number,l:number,r:number,h:number){
    const n=Math.ceil((r-l)/1.82)
    for(let i=0;i<n;i++){
      const u=l+(r-l)*i/n,v=l+(r-l)*(i+1)/n
      panels.quad([a,h,u],[b,h,u],[b,h,v],[a,h,v],0xe8e8ed,[.55,.76,1,.84],(b-a)/4.91,380/atlasHeight,258/atlasHeight)
    }
  }
  function lamp(s:number,h:number,d:number,r:number){
    const rim=(i:number,y:number,radius:number):Point=>[s+radius*Math.cos(i*Math.PI/6),y,d+radius*Math.sin(i*Math.PI/6)]
    for(let i=0;i<12;i++){
      solid.quad(rim(i,h,r),rim(i+1,h,r),rim(i+1,h-.046,r),rim(i,h-.046,r),ink)
      solid.quad(rim(i,h-.046,r),rim(i+1,h-.046,r),rim(i+1,h-.046,r*.76),rim(i,h-.046,r*.76),steel)
      solid.quad(rim(i,h-.046,r*.76),rim(i+1,h-.046,r*.76),[s,h-.048,d],[s,h-.048,d],0xffe6c1,[1,1,1.7,1.7])
    }
  }
  function post(s:number,h:number,d:number,r:number,height:number){
    const rim=(i:number,y:number):Point=>[s+r*Math.cos(i*Math.PI/6),y,d+r*Math.sin(i*Math.PI/6)]
    const shade=[.37,.91,1.4,.51,.28,1.39,.51,.31,1.6,.47,.68,1.28,.37]
    for(let i=0;i<12;i++){
      const a=shade[i],b=shade[i+1]
      solid.quad(rim(i,h),rim(i+1,h),rim(i+1,h+height),rim(i,h+height),0xbab5af,[a*.46,b*.46,b,a])
      solid.quad(rim(i,h+height),rim(i+1,h+height),[s,h+height,d],[s,h+height,d],trim)
    }
  }
  const tile=paving()
  const stone=new Batch(world,tile,undefined,([s,,d])=>[s/2.4,d/2.4])
  function floor(a:number,b:number,l:number,r:number,y:number,c:number){
    const n=Math.ceil((b-a)/.41),m=Math.ceil((r-l)/.36)
    const shade=(s:number,d:number)=>{
      const sun=y===hi?.69*Math.max(0,1-Math.abs(s-22+d*.57)/2.1):.47*Math.max(0,1-Math.abs(s-10.7+d*.38)/1.94)
      const lamps=.084*Math.cos((s-.5)*Math.PI/1.24)
      const ambient=y===hi?.64:s<lightwell?.58+.16*Math.cos(.38*s):.5
      const edge=s>=door?1-.19*Math.cos(d):1-.63*Math.max(0,Math.abs(d)-1.91)
      const shade=y===hi?Math.max(0,1-Math.abs(s-back)/1.34):
        Math.max(0,1-Math.abs(s-gate)/1.48)*Math.max(0,1-Math.abs(d-axis)/.41,1-Math.abs(d-1.33)/.39)
      const recess=y===lo&&s>5.6?Math.min(1,Math.max(0,-d-1.31)):0
      const wash=s>door?Math.max(0,1-Math.hypot(s-door-1.42,Math.abs(d-.255)-2.51)/.83):0
      const vestibule=y===lo?.54*Math.max(0,1-s/3.2)*Math.max(0,1-Math.abs(d)*.46):0
      const lift=y===lo?Math.max(0,1-Math.abs(d-liftD))*Math.max(0,s-front+1.02):0
      return (ambient+lamps+sun+vestibule+.39*lift+1.4*wash*wash)*edge*(1-.64*shade)*(1-.69*recess)
    }
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const s=a+(b-a)*i/n,t=a+(b-a)*(i+1)/n,u=l+(r-l)*j/m,v=l+(r-l)*(j+1)/m
      stone.quad([s,y,u],[t,y,u],[t,y,v],[s,y,v],c,[shade(s,u),shade(t,u),shade(t,v),shade(s,v)])
    }
  }
  // Both sides of a floor seam need identical vertices. T-junctions leave gaps after float32 projection.
  floor(0,toe,-3,1.1,lo,0x7d695b)
  floor(0,toe,1.1,3,lo,0x7d695b)
  floor(toe,front,1.1,3,lo,0x7d695b)
  floor(back,head,1.1,2.84,hi,0xaaa79c)
  for(const [a,b] of [[head,door],[door,island-.05]]){
    floor(a,b,-2.27,1.1,hi,0xb7b5a9)
    floor(a,b,1.1,2.84,hi,0xb7b5a9)
  }
  floor(door,island-.05,-3.04,-2.27,hi,0xb7b5a9)
  floor(door,island-.05,2.84,3.55,hi,0xb7b5a9)
  box(island,hi-.028,.255,.124,.036,6.59,steel)
  box((door+island)/2,hi-1.3,.255,island-door,1.296,6.59,0x646869)
  box(-.41,lo-.055,0,.82,.055,5.84,0x625e5e)
  for(let i=0;i<86;i++)box(-.41,lo+.001,i*.068-2.89,.814,.004,.007,0xb7b5b3)
  for(const d of [axis-.8,axis+.8])for(let s=.38;s<toe-apron;s+=.57)
    box(s,lo+.001,d,.251,.003,.042,0xcfb277)
  box(gate,lo+.002,0,.085,.005,5.97,0xc96b2c)
  for(const d of [-1.76,1.52]){
    const decal=(a:number,b:number):Point=>[gate-.36+b,lo+.008,d+a]
    panels.quad(decal(-.37,-.181),decal(.37,-.181),decal(.37,.181),decal(-.37,.181),
      0x868581,undefined,1,251/atlasHeight,1-509/atlasHeight)
  }
  for(const d of [axis-.8,axis+.8])for(const base of [toe-apron,head]){
    const y=base===head?hi:lo
    box(base+apron/2,y+.001,d,apron,.004,1.49,0x878482)
    for(let i=0;i<38;i++)box(base+apron/2,y+.006,d-.713+i*.038,apron-.02,.003,.012,0x4d4c50)
    for(const s of [.044,apron-.044])box(base+s,y+.009,d,.027,.005,1.48,steel)
  }
  const ceiling=transom.soffit
  for(const d of [-3,3]){
    const end=d>0?front:toe
    box(end/2,lo,d,end,.14,.12,ink)
    box(end/2,lo+.14,d,end,3.8,.09,white)
    if(d>0){
      const flare=(s:number)=>.63+.14*Math.cos(s*2.85)+1.08*Math.max(0,1-Math.abs(s-11)/2)
      const shadow=(s:number)=>.23-.13*Math.max(0,1-Math.abs(s-2.85)/1.61)
      for(let j=0;j<40;j++){
        const a=front*j/40,b=front*(j+1)/40
        solid.quad([a,lo+.14,2.944],[b,lo+.14,2.944],[b,lo+2.6,2.944],[a,lo+2.6,2.944],
          0xd0964b,[shadow(a),shadow(b),flare(b),flare(a)])
        solid.quad([a,lo+2.6,2.93],[b,lo+2.6,2.93],[b,ceiling,2.93],[a,ceiling,2.93],
          white,[flare(a),flare(b),.39,.42])
      }
      for(const [s,w,h] of [[9.08,.64,1.89],[9.85,1.29,1.84],[11.52,.38,2.14]])
        glass.quad([s,lo+3.46,2.919],[s+w,lo+3.46,2.919],[s+w+1.45,lo+h,2.919],[s+1.45,lo+h,2.919],0xfff6d5,[2,1.65,.61,.77])
      for(const s of [4.23,9.1]){
        post(s,lo,2.879,.039,3.69)
        for(const y of [.29,1.88,3.14])box(s,lo+y,2.879,.102,.039,.127,ink)
        box(s,lo+3.65,2.56,.075,.075,.71,steel)
      }
    }
    box(end/2,lo+2.6,d*.993,end,1.32,.081,white)
    for(let s=.14;s<end;s+=2.18)box(s,lo+.14,d*.98,.011,2.46,.012,0xb4a18e)
  }
  box(lightwell/2,ceiling,0,lightwell,.075,6,0x353639)
  grille(0,lightwell,-3,3,ceiling-.012)
  for(let s=.5;s<lightwell;s+=.62){
    box(s,ceiling-.037,0,.022,.035,6,steel)
    for(const d of [-1.6,1.6])if(s%1.24<.62)lamp(s,ceiling-.022,d,.109)
  }
  const throat=(lightwell+toe)/2
  for(const [d,z] of [[-2.21,-3],[2.77,3]]){
    box(throat,ceiling-.17,(z+d)/2,toe-lightwell,.2,Math.abs(z-d),white)
    box(throat,ceiling-.25,d,toe-lightwell,.13,.115,trim)
    for(let s=lightwell+.3;s<toe;s+=.91)
      box(s,ceiling-.25,(z+d)/2,.049,.081,Math.abs(z-d),white)
    solid.quad([lightwell,ceiling-.12,d],[toe,ceiling-.12,d],[toe,hi,d],[lightwell,hi,d],
      0xe7edf1,[.65,.79,1.42,.96])
    solid.quad([lightwell,hi,d],[toe,hi,d],[toe,hi+2.9,d],[lightwell,hi+2.9,d],
      0xc3e8ec,[1.14,1.22,1.83,.87])
    for(let i=0;i<4;i++)box(lightwell+(toe-lightwell)*i/3,hi,d,.07,2.88,.085,trim)
  }
  box(lightwell,ceiling-.13,.27,.11,hi-ceiling+.13,5.08,white)
  solid.quad([lightwell,hi,-2.21],[lightwell,hi,2.77],[lightwell,hi+2.9,2.77],[lightwell,hi+2.9,-2.21],
    0xb6d5e0,[1.03,1.31,1.44,.89])
  for(const d of [-2.21,-.55,1.11,2.77])box(lightwell,hi,d,.08,2.88,.067,trim)
  box(throat,hi+2.88,.28,toe-lightwell,.12,5.1,0x4e5658)
  grille(lightwell,toe,-2.16,2.8,hi+2.875)
  for(let s=lightwell+.32;s<toe;s+=1.24)for(const d of [-1.4,.15,1.73])
    lamp(s,hi+2.871,d,.093)
  box(0,lo+2.14,0,.17,.23,6.12,ink)
  for(const k of [-1,1]){
    const s=k*.091
    solid.quad([s,lo+2.174,-2.97],[s,lo+2.174,2.97],[s,lo+2.335,2.97],[s,lo+2.335,-2.97],
      0xb9b8b2,[.57,.82,1.3,1.15])
    box(s,lo+2.174,0,.021,.017,5.96,steel)
    box(s,lo+2.328,0,.023,.013,5.96,trim)
  }
  for(const d of [-3,-2.18,-1.62,-.89,.89,1.62,2.18,3])box(0,lo,d,.12,2.35,.074,ink)
  for(const d of [-2.68,-.89,.89,2.68])box(0,lo+2.34,d,.09,1.48,.049,ink)
  for(const d of [-2.84,2.84])box(0,lo+2.34,d,.34,1.48,.32,white)
  for(const [a,b] of [[-3,-.89],[.89,3]]){
    glass.quad([0,lo,a],[0,lo,b],[0,lo+2.18,b],[0,lo+2.18,a],0x659890,[.28,.39,1.53,.81])
    glass.quad([-.025,lo+.08,a+.02],[-.025,lo+.08,b-.02],[-.025,lo+2.17,b-.02],[-.025,lo+2.17,a+.02],0x62918a,[.3,.24,.92,.79])
    box(0,lo+.045,(a+b)/2,.115,.08,b-a,steel)
    for(let d=a+.045;d<b;d+=.089)box(-.036,lo+.94,d,.017,.041,.045,0xddddcd)
  }
  for(const sign of [-1,1]){
    const d=sign*2.324
    for(const z of [.94,1.69,2.23,2.62]){
      const a=sign*z,b=sign*Math.min(2.94,z+.31)
      glass.quad([-.066,lo+.11,a],[-.066,lo+.11,b],[-.066,lo+2.11,b],[-.066,lo+2.11,a],
        0xb2d0cb,[.16,.19,1.21,.87])
    }
    box(-.061,lo+.04,sign*2.52,.087,.067,.526,trim)
    box(-.061,lo+2.04,sign*1.04,.02,.116,.088,0x11608a)
    box(-.078,lo+2.071,sign*1.04,.008,.059,.042,light)
    post(-.119,lo+.89,d,.019,.443)
    for(const h of [.91,1.30])box(-.073,lo+h,d,.111,.032,.039,trim)
    box(-.063,lo+.05,1.58*sign,.122,2.11,.039,0x293939)
    box(-.079,lo+.021,.883*sign,.054,2.11,.049,steel)
    box(-.064,lo+.114,2.18*sign,.099,2.061,.035,0x1e2221)
    box(-.023,lo+.069,1.245*sign,.084,.061,.67,trim)
  }
  glass.quad([0,lo+2.34,-2.97],[0,lo+2.34,2.97],[0,ceiling,2.97],[0,ceiling,-2.97],0x819f9c)
  box(-.113,lo+2.204,0,.066,.105,.114,ink)
  box(-.149,lo+2.21,0,.026,.096,.096,0xb92127)
  box(-.086,lo+2.362,0,.119,.037,.128,ink)
  box(-.31,lo+2.971,0,.142,.578,4.14,ink)
  detail(-.385,lo+2.989,0,0,1,4.096,.54,0)
  for(const d of [-1.75,-.29,.29,1.75])post(-.31,lo+3.549,d,.014,.27)
  for(const k of [-1,1]){
    box(-.226,lo+2.995,k*1.025,.027,.529,2.038,0x667074)
    for(const h of [3.02,3.47])box(-.209,lo+h,k*1.025,.015,.013,1.99,steel)
  }
  for(const d of [-1.48,-.77,0,.77,1.48])lamp(-.31,lo+2.97,d,.052)
  for(const d of [-2.29,2.29])box(3.83,lo+2.98,d,.109,.59,.03,ink)
  for(const h of [2.98,3.55])box(3.83,lo+h,0,.109,.024,4.61,ink)
  detail(3.83,lo+3,0,0,-1,4.56,.55,4)
  for(const s of [3.804,3.816])
    glass.quad([s,lo+3,-2.28],[s,lo+3,2.28],[s,lo+3.55,2.28],[s,lo+3.55,-2.28],0x26373e,[.54,.72,.44,.28])
  for(const d of [-1.87,1.87])box(3.83,lo+3.57,d,.025,.25,.025,steel)
  box(2.83,lo,-2.906,5.47,2.42,.09,ink)
  glass.quad([.135,lo+.55,-2.713],[5.53,lo+.55,-2.713],[5.53,lo+2.33,-2.713],[.135,lo+2.33,-2.713],0xb8ced0)
  for(let j=0;j<4;j++){
    const s=.89+1.24*j
    box(s,lo+.04,-2.842,1.18,.54,.057,0xf5c15b)
    detail(s,lo+.075,-2.806,1,0,1.153,.468,2)
    box(s,lo+.59,-2.842,1.18,1.76,.054,0x395154)
    box(s-.62,lo,-2.72,.05,2.37,.102,steel)
    box(s,lo+2.29,-2.79,1.09,.043,.076,light)
    for(const h of [.88,1.31,1.74]){
      box(s,lo+h,-2.79,1.18,.035,.075,trim)
      for(let k=0;k<5;k++)box(s-.44+k*.21,lo+h+.036,-2.795,.155,.091,.054,k%2?0xce9359:0xe9bb76)
    }
  }
  for(const s of [2.4,3.34]){
    box(s,lo,2.61,.85,1.82,.57,steel)
    box(s,lo+.11,2.31,.66,1.56,.075,0x146086)
    box(s,lo+1.01,2.26,.51,.464,.03,ink)
    box(s,lo+1.06,2.238,.44,.365,.027,0x7bc2d2)
    detail(s,lo+1.072,2.218,-1,0,.428,.344,3)
    box(s+.243,lo+.797,2.226,.074,.222,.069,ink)
    box(s+.243,lo+.952,2.187,.042,.024,.021,0x87f6db)
    box(s,lo+.54,2.199,.46,.028,.141,steel)
    box(s,lo+.019,2.61,.91,.095,.622,ink)
    box(s,lo+.81,2.24,.39,.066,.059,trim)
    box(s,lo+.54,2.24,.44,.088,.07,ink)
    for(const sign of [-1,1]){
      const x=s+sign*.43,a=2.61+sign*.26,b=2.61-sign*.26
      panels.quad([x,lo+1.79,a],[x,lo+.16,a],[x,lo+.16,b],[x,lo+1.79,b],
        0xffffff,undefined,.998,252/atlasHeight,2/atlasHeight)
    }
  }
  plate(2.87,lo+1.832,2.29,0,1,1.82,.32,'tickets')
  box(2.87,lo+1.82,2.39,1.88,.351,.16,ink)
  for(const s of [6.82,8.15,9.48,10.81]){
    box(s,lo,-2.864,1.32,2.67,.185,0x1c1c20)
    box(s,lo+.045,-2.748,1.226,2.11,.061,0x303030)
    post(s-.385,lo+.89,-2.636,.017,.43)
    for(const h of [.902,1.29])box(s-.385,lo+h,-2.677,.034,.029,.099,steel)
    box(s,lo+.045,-2.714,1.226,.074,.011,ink)
    for(let j=0;j<10;j++)box(s,lo+2.174+j*.047,-2.745,1.29,.014,.087,steel)
    box(s+.44,lo+1.94,-2.69,.048,.095,.058,0x72ff93)
  }
  for(const s of [6,10.07]){
    box(s,lo,-2.56,.36,3.8,.8,white)
    box(s,lo,-2.56,.373,.093,.82,ink)
  }
  box(9.1,lo+2.67,-2.55,6.05,1.08,.72,0xcacbc6)
  box(9.1,lo+2.63,-2.45,6.05,.05,.57,ink)
  for(const s of [6.74,8.74,10.79])lamp(s,lo+2.63,-2.46,.088)
  box(11.86,lo,-2.59,.78,2.67,.59,0x252326)
  box(10.153,lo+2.31,-2.12,.072,.052,.48,steel)
  box((gate+9.42)/2,lo+.88,-2.096,gate-9.42,.038,.045,steel)
  post(9.42,lo,-2.096,.02,.92)
  box(9.27,lo+.9,-2.611,.38,.45,.181,0x9b2622)
  box(9.27,lo+.965,-2.512,.243,.337,.026,0x371c1b)
  box(9.24,lo+.98,-2.468,.054,.31,.069,0xcb251b)
  for(const y of [.975,1.21])box(9.24,lo+y,-2.432,.089,.072,.054,0xd62b22)
  box(9.27,lo+1.425,-2.695,.29,.145,.041,0xc52c24)
  box(9.27,lo+1.453,-2.663,.164,.093,.025,light)
  for(const d of [-2.096,1.33]){
    post(gate,lo,d,.081,.024)
    post(gate,lo+.025,d,.04,1.064)
    box(gate,lo+1.04,d,.17,.32,.187,0x035384)
    box(gate-.101,lo+1.115,d,.046,.199,.161,ink)
    for(let j=0;j<3;j++)box(gate-.127,lo+1.172+j*.026,d,.009,.012,.102-j*.021,0x8fcff9)
    box(gate-.13,lo+1.11,d,.014,.039,.103,0x245e88)
    box(gate-.11,lo+1.039,d,.093,.061,.17,0x0071ad)
    box(gate-.14,lo+1.282,d,.016,.009,.099,0xa9f4dc)
  }
  for(const [d,c] of [[axis,0xff361b],[axis+1.54,0x47ee85]]){
    const x=toe-.49
    post(x,lo,d,.106,.024)
    post(x,lo+.021,d,.077,1.419)
    box(x-.071,lo+1.13,d,.041,.183,.107,ink)
    box(x-.074,lo+1.316,d,.036,.088,.083,0x972d24)
    for(let i=0;i<4;i++)box(x-.078,lo+.81+.08*i,d,.014,.069,.083,i%2?0xa7b0b4:0x426383)
    const disc=(j:number):Point=>[x-.098,lo+1.217+.044*Math.cos(j*Math.PI/6),d+.044*Math.sin(j*Math.PI/6)]
    for(let j=0;j<12;j++)solid.quad(disc(j),disc(j+1),[x-.098,lo+1.217,d],[x-.098,lo+1.217,d],c,[.78,.78,1.84,1.84])
  }
  const divider=toe-1.83
  box(divider,lo+.94,axis,2.72,.054,.047,steel)
  post(divider-1.34,lo,axis,.083,.024)
  post(divider-1.34,lo+.024,axis,.032,.943)
  box(divider,lo+.57,axis,2.67,.36,.038,0x146086)
  for(const k of [-1,1])detail(divider,lo+.58,axis+.024*k,k,0,2.64,.34,1)
  for(const k of [-1,1]){
    const s=k>0?back:front,y=k>0?hi:lo
    box(s+k*.125,y+.003,liftD,.182,.009,1.117,trim)
    for(const a of [.06,.12,.18])box(s+k*a,y+.012,liftD,.012,.003,1.111,ink)
    for(const j of [-1,1]){
      const d=liftD+.68*j
      const rim=s+k*.084
      solid.quad([rim,y+.18,d-.083],[rim,y+.18,d+.083],[rim,y+2.05,d+.083],[rim,y+2.05,d-.083],
        0xb2aea4,[.14,.47,1.16,.49])
      box(s+k*.058,y+.03,d,.035,.15,.198,0x464d51)
      if(j===k){
        const panel=liftD+.76*k
        box(s+k*.108,y+.88,panel,.025,.413,.151,0x393e40)
        box(s+k*.123,y+.9,panel,.009,.365,.13,steel)
        box(s+k*.132,y+.99,panel,.016,.072,.081,ink)
        box(s+k*.144,y+1.001,panel,.011,.051,.056,0x67bbcf)
        for(let i=0;i<5;i++)box(s+k*.132,y+1.157+i*.012,panel,.01,.004,.083,ink)
      }
      for(let i=0;i<5;i++)box(s+k*.085,y+.055+i*.024,d,.021,.009,.193,trim)
      box(s+k*.065,y+2.05,d,.043,.079,.153,ink)
      box(s+k*.093,y+2.078,d,.01,.024,.075,0x94cdda)
    }
  }
  const screen=world([gate+.45,lo+2.38,2.12])
  box(gate+.47,lo+2.68,2.51,.074,.108,.82,ink)
  box(gate+.47,lo+2.5,2.92,.17,.49,.038,steel)
  box(front-.127,lo+2.245,liftD,.071,.48,1.248,ink)
  detail(front-.166,lo+2.26,liftD,0,1,1.222,.45,5)
  box(back+.127,hi+2.26,liftD,.065,.454,1.52,ink)
  detail(back+.163,hi+2.274,liftD,0,-1,1.5,.426,6)
  for(const d of [1.16,2.84]){
    box(front-.073,lo+2.14,d,.095,hi-lo+.72,.073,ink)
    box(front-.107,lo+2.14,d,.05,hi-lo+.72,.014,steel)
  }
  for(let h=lo+2.91;h<hi+2.52;h+=1.17){
    box(front-.093,h,liftD,.09,.047,1.68,ink)
    for(const d of [1.31,2.69])box(front-.101,h+.032,d,.074,.116,.104,0x414345)
  }
  for(const d of [1.34,1.76,2.67]){
    box(front-.072,lo+2.71,d,.044,hi-lo+.12,.037,ink)
    box(front-.098,lo+2.71,d-.009,.014,hi-lo+.12,.009,steel)
  }
  for(const y of [lo+3.1,hi+.09])glass.quad([front-.091,y,1.72],[front-.091,y+.36,1.72],
    [front-.091,y+1.54,2.75],[front-.091,y+1.18,2.75],0x111f2a)
  panels.quad([front-.034,lo+2.69,1.16],[front-.034,lo+2.69,2.84],
    [front-.034,hi+2.86,2.84],[front-.034,hi+2.86,1.16],0xe9ffff,[.62,.92,1.29,1.68],.48,508/atlasHeight,642/atlasHeight)
  glass.quad([front-.074,lo+2.74,1.2],[front-.074,lo+2.74,2.8],
    [front-.074,hi+2.56,2.8],[front-.074,hi+2.56,1.2],0x85e6ed)
  const alcove=(toe+front)/2
  for(const d of [1.14,2.77]){
    box(alcove,ceiling,d,front-toe,hi-ceiling,.07,white)
    solid.quad([toe,hi,d],[front,hi,d],[front,hi+2.9,d],[toe,hi+2.9,d],
      0xc3e8ec,[1.22,1.31,1.83,1.14])
  }
  box(alcove,hi+2.87,liftD,front-toe,.12,1.88,ink)
  grille(toe,front,1.14,2.77,hi+2.86)
  box(alcove,ceiling-.17,2.88,front-toe,.22,.25,white)
  box(front-.027,lo,2.91,.068,3.8,.162,steel)
  glass.quad([toe,lo,1.111],[front,lo,1.111],[front,ceiling,1.111],[toe,ceiling,1.111],0xa4cad1)
  box((back+front)/2,lo,1.111,back-front,hi-lo,.042,0x666869)
  box((back+front)/2,hi,1.107,back-front,2.86,.047,0x3e555a)
  for(const [d,h] of [[-2.24,lo],[2.84,hi]]){
    const a=d<0?toe:back
    box((door+a)/2,h,d,door-a,hi+2.91-h,.083,white)
    const n=Math.round((door-a)/1.49),pitch=(door-a)/n,k=Math.sign(d),z=d-.063*k
    for(let i=0;i<n;i++){
      const s=a+i*pitch,t=s+pitch
      box(s,hi,d-.05*k,.051,2.85,.086,ink)
      const shade=.77+.24*Math.cos(i*2.7),offset=(i%3)/3
      panels.quad([s,hi+.032,z],[t,hi+.032,z],[t,hi+2.846,z],[s,hi+2.846,z],
        0xe7f7ff,[shade*.52,.55,1.13,.97*shade],offset+1/3,508/atlasHeight,642/atlasHeight,offset)
      glass.quad([s+.2,hi+.08,z-.003*k],[s+.38,hi+.08,z-.003*k],
        [t-.12,hi+2.8,z-.003*k],[t-.32,hi+2.8,z-.003*k],0xdfe7e5,[.46,.44,.83,.94])
      for(const y of [.04,.94,2.45])box((s+t)/2,hi+y,z-.01*k,pitch,.034,.042,ink)
      box((s+t)/2,hi+.88,z-.064*k,pitch,.039,.042,steel)
      box(s,hi+.86,z-.038*k,.044,.035,.086,steel)
    }
  }
  const glow=(d:number)=>1.31+.52*d-2.46*Math.max(0,d-.78)
  for(const [a,b] of [[-2.21,-.51],[-.51,.91],[.91,1.17]]){
    solid.quad([toe,ceiling,a],[toe,ceiling,b],[toe,hi,b],[toe,hi,a],
      white,[glow(a)*.67,glow(b)*.67,glow(b),glow(a)])
  }
  for(const d of [-1.47,-1.27,.1,.3]){
    glass.quad([toe-.008,ceiling,d],[toe-.008,ceiling,d+.12],
      [toe-.008,hi,d+.59],[toe-.008,hi,d+.47],0xe8f5ff,[.81,.9,2,1.9])
  }
  box(toe,ceiling-.036,axis,.25,.075,3.36,trim)
  box(toe,hi-.11,axis,.25,.14,3.36,steel)
  for(const d of [axis-1.57,axis,axis+1.57])box(toe,hi,d,.12,1.11,.065,steel)
  glass.quad([toe,hi,axis-1.56],[toe,hi,axis+1.56],[toe,hi+1.09,axis+1.56],[toe,hi+1.09,axis-1.56],
    0xb2dfe5,[.74,.81,1.84,1.52])
  for(let d=-2;d<1;d+=.052)box(toe+.022,hi+.09,d,.015,.96,.012,trim)
  for(let h=.095;h<1.035;h+=.052)box(toe+.023,hi+h,axis,.015,.008,3.05,steel)
  box(toe+.035,hi+1.05,axis,.056,.055,3.1,steel)
  box((toe+door)/2,hi+2.88,.31,door-toe,.15,5.12,0x41484a)
  grille(toe,door,-2.16,2.8,hi+2.875)
  for(let s=toe+.31;s<door;s+=1.35){
    box(s,hi+2.84,.31,.05,.024,5.02,steel)
    for(const d of [-1.54,.55,2.17])lamp(s,hi+2.861,d,.09)
  }
  box((head+back)/2,hi-.19,1.98,head-back,.187,1.76,white)
  const slope=(hi-lo)/(head-toe),sun=(s:number)=>.76+.33*Math.cos((s-toe)*.52)
  for(const [d,start,cap] of [[-2.192,toe,hi],[1.116,back,hi-.19]]){
    const sill=(s:number)=>Math.min(cap,lo+(s-toe)*slope)
    for(let i=0;i<9;i++){
      const a=start+(head-start)*i/9,b=start+(head-start)*(i+1)/9
      if(d>0)solid.quad([a,lo,d],[b,lo,d],[b,sill(b),d],[a,sill(a),d],0x747476)
      solid.quad([a,sill(a),d],[b,sill(b),d],[b,cap,d],[a,cap,d],
        0xd7d8d1,[.28,.34,sun(b),sun(a)])
    }
  }
  box(toe,lo,-2.57,.14,3.82,.886,white)
  box(door,hi,2.757,.112,2.89,.207,ink)
  glass.quad([back,hi,1.127],[head,hi,1.127],[head,hi+1.04,1.127],[back,hi+1.04,1.127],0x84b9bf)
  box((head+back)/2,hi+1.023,1.13,head-back,.063,.065,steel)
  for(let s=back+.1;s<head;s+=1.4)box(s,hi,1.131,.046,1.06,.062,steel)
  const centre=.255,column=door+1.52
  box(column,hi,centre,.312,3.54,.324,0x727575)
  box(column,hi+.013,centre,.342,.092,.35,ink)
  solid.quad([column+.158,hi+.106,centre-.16],[column+.158,hi+.106,centre+.16],
    [column+.158,hi+3.5,centre+.16],[column+.158,hi+3.5,centre-.16],0x8a8882,[.23,.38,1.08,.43])
  box(door,hi,centre,.135,2.18,.21,ink)
  box(door,hi+2.18,centre,.174,.26,4.91,ink)
  box(door,hi+2.83,centre,.151,.117,4.96,ink)
  glass.quad([door,hi+2.44,-2.21],[door,hi+2.44,2.69],[door,hi+2.83,2.69],[door,hi+2.83,-2.21],0x526862)
  box(door+.124,hi+2.925,centre,.185,.58,5.53,0x222b2e)
  for(let i=0;i<5;i++)box(door+.218,hi+3.01+i*.104,centre,.033,.021,5.49,0x505c5b)
  for(const d of [-1,1]){
    const z=centre+d*1.976
    box(door+.136,hi,centre+d*2.573,.178,2.93,.336,ink)
    box(door+.23,hi+.035,centre+d*2.573,.022,2.86,.16,0x666762)
    box(door,hi,z+d*.431,.12,2.85,.083,ink)
    box(door,hi,z-d*.431,.147,2.18,.071,ink)
    box(door,hi,z,.133,.085,.86,steel)
    for(const k of [-1,1]){
      const u=door+k*.071
      glass.quad([u,hi+.085,z-.407],[u,hi+.085,z+.407],[u,hi+2.179,z+.407],[u,hi+2.179,z-.407],
        0x629888,[.24,.39,.86,.54])
      box(u,hi+.074,z,.028,.059,.84,trim)
      box(u,hi+.092,z,.034,2.05,.045,ink)
      for(let i=-4;i<=4;i++)box(u+k*.019,hi+.96,z+i*.09,.01,.054,.054,0xd0d5ce)
    }
    const lane=centre+d*.85
    box(door+.13,hi+.879,z-d*.34,.021,.391,.027,steel)
    for(const h of [.88,1.238])box(door+.103,hi+h,z-d*.34,.067,.027,.027,steel)
    box(door,hi+.001,lane,.198,.011,1.363,steel)
    for(const a of [-.049,.049])box(door+a,hi+.012,lane,.01,.003,1.358,ink)
    box(door+.157,hi+2.191,lane,.12,.257,.47,ink)
    detail(door+.22,hi+2.208,lane,0,-1,.445,.22,8)
    box(door,hi,centre+d*2.83,.148,1.07,.862,ink)
    for(const h of [.07,.62,1.01])box(door+.08,hi+h,centre+d*2.83,.055,.047,.861,steel)
    box(door+.056,hi+.11,centre+d*2.56,.127,2.39,.073,trim)
    box((island+door)/2,hi+.001,centre+d*2.56,island-door,.004,.105,0xe5ac4e)
  }
  box(island-.19,hi+2.493,centre,.144,.813,4.242,ink)
  for(const d of [-1.52,1.9])box(island-.19,hi+3.306,d,.052,.213,.053,steel)
  detail(island-.115,hi+2.533,centre,0,-1,4.159,.731,7)
  plate(island-.266,hi+2.533,centre,1,0,4.159,.731,'platform')
  let face:CanvasRenderingContext2D|undefined,minute=-1
  const board=typeof document==='undefined'?undefined:paint(768,345,c=>{
    c.fillStyle='#24272a';c.fillRect(0,0,768,345)
    face=c
    clockDial(c,175,173,165,0)
    c.fillStyle='#fff';c.font='bold 76px Arial';c.fillText('WC',410,133)
    c.font='47px Arial';c.fillText('Esteetön',410,202);c.fillText('Tillgänglig',410,259)
  })
  const screens=new Batch(world,board,undefined,([s,y,d])=>{
    if(s>9)return [(175+(d+1.92)*688)/768,(172+(y-lo-2.33)*688)/345]
    return [(550+(s-8.15)*800)/768,(165+(y-lo-1.795)*800)/345]
  })
  const dial=(j:number,s:number,r=.247):Point=>[s,lo+2.33+r*Math.cos(j*Math.PI/16),-1.92+r*Math.sin(j*Math.PI/16)]
  for(let j=0;j<32;j++){
    solid.quad(dial(j,10.02),dial(j+1,10.02),dial(j+1,10.141),dial(j,10.141),steel)
    screens.quad(dial(j,10),dial(j+1,10),dial(j,10,0),dial(j,10,0),0xd6d1ca)
  }
  screens.quad([7.91,lo+1.59,-2.704],[8.39,lo+1.59,-2.704],[8.39,lo+2,-2.704],[7.91,lo+2,-2.704],0xffffff)
  const dispose=[stone.finish(root),signs.finish(root),screens.finish(root),panels.finish(root)]
  return {screen,
    update(clock:number){
      const now=Math.floor(clock/60)
      if(!face||!board||minute===now)return
      minute=now
      clockDial(face,175,173,165,minute)
      board.needsUpdate=true
    },
    dispose(){dispose.forEach(f=>f());tile?.dispose();board?.dispose();artwork?.dispose()}
  }
}
