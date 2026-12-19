import type {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {Batch,type Point} from '../stations/frame.js'
import {destinationList,paint} from '../stations/finishes.js'
import type {plan} from './native-lobby.js'
import {clockDial} from '../displays/index.js'
import {transom} from './native-underpass.js'
import {hallDetails,paving} from './panels.js'

const steel=0x9ca5a7,trim=0xc3c6c1,ink=0x252b30,light=0xfffaeb,white=0xe6e5df
export function dressHall(root:Group,solid:Batch,glass:Batch,p:typeof plan,world:(at:Point)=>Point,island:number){
  const {toe,head,axis,lightwell,lower:lo,upper:hi,upperDoor:door,liftD,liftFront:front,liftBack:back}=p
  const box=solid.box.bind(solid)
  const signs=concourseSigns(solid,'Kulosaari','Brändö')
  function plate(s:number,y:number,d:number,ds:number,dd:number,w:number,h:number,text:Parameters<typeof signs.face>[5]){
    const [x,,z]=world([s,y,d]),[u,,v]=world([s+ds,y,d+dd])
    signs.face([x,z],[u-x,v-z],y,w,h,text)
  }
  const artwork=typeof document==='undefined'?undefined:paint(1024,2176,hallDetails)
  const panels=new Batch(world,artwork)
  function detail(s:number,y:number,d:number,ds:number,dd:number,w:number,h:number,row:number){
    const p=(u:number,v:number):Point=>[s+ds*w*u,y+v*h,d+dd*w*u]
    const end=row===8?2176:(row+1)*256
    panels.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,undefined,1,(end-row*256-4)/2176,1-(end-2)/2176)
  }
  const tile=paving()
  const stone=new Batch(world,tile,undefined,([s,,d])=>[s/2.4,d/2.4])
  function floor(a:number,b:number,l:number,r:number,y:number,c:number){
    const n=Math.ceil((b-a)/.68),m=Math.ceil((r-l)/.66)
    const shade=(s:number,d:number)=>{
      const sun=y===hi?.78*Math.max(0,1-Math.abs(s-22+d*.57)/2.1):.56*Math.max(0,1-Math.abs(s-13.2+d*.33)/1.94)
      const lamps=.066*Math.cos((s-.5)*Math.PI/1.24)
      const ambient=y===hi?.78:s<lightwell?.58+.3*Math.cos(.38*s):.61
      return (ambient+lamps+sun)*(s>=door?1-.19*Math.cos(d):1-.48*Math.max(0,Math.abs(d)-1.91))
    }
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const s=a+(b-a)*i/n,t=a+(b-a)*(i+1)/n,u=l+(r-l)*j/m,v=l+(r-l)*(j+1)/m
      stone.quad([s,y,u],[t,y,u],[t,y,v],[s,y,v],c,[shade(s,u),shade(t,u),shade(t,v),shade(s,v)])
    }
  }
  floor(0,toe,-3,3,lo,0x8c7665)
  floor(toe,front,1.1,3,lo,0x8c7665)
  floor(back,head,1.1,2.84,hi,0xaaa79c)
  floor(head,door,-2.27,2.84,hi,0xb7b5a9)
  floor(door,island-.05,-3.04,3.55,hi,0xb7b5a9)
  box(island,hi-.028,.255,.124,.036,6.59,steel)
  box((door+island)/2,hi-1.3,.255,island-door,1.296,6.59,0x646869)
  box(-.41,lo-.055,0,.82,.055,2.07,0x635e58)
  for(let i=0;i<26;i++)box(-.41,lo+.001,i*.078-.97,.814,.004,.013,steel)
  for(const d of [axis-.8,axis+.8])for(let s=.38;s<toe;s+=.57)
    box(s,lo+.001,d,.265,.003,.042,0xe5cc8a)
  box(11.31,lo+.002,0,.095,.005,5.97,0xd9752c)
  for(const d of [-1.76,.94]){
    const decal=(a:number,b:number):Point=>[10.81+b,lo+.008,d+a]
    panels.quad(decal(-.37,-.181),decal(.37,-.181),decal(.37,.181),decal(-.37,.181),
      0xabafad,undefined,1,251/2176,1-509/2176)
  }
  for(const d of [axis-.8,axis+.8])for(const base of [toe-1.03,head]){
    const y=base===head?hi:lo
    box(base+.513,y+.001,d,1.025,.004,1.49,0x878482)
    for(let i=0;i<38;i++)box(base+.515,y+.006,d-.713+i*.038,1.012,.003,.012,0x4d4c50)
    for(const s of [.044,.974])box(base+s,y+.009,d,.027,.005,1.48,steel)
  }
  for(const d of [-3,3]){
    box(toe/2,lo,d,toe,.14,.12,ink)
    box(toe/2,lo+.14,d,toe,3.8,.09,white)
    if(d>0){
      for(let j=0;j<20;j++){
        const a=toe*j/20,b=toe*(j+1)/20
        const flare=(s:number)=>.92+.19*Math.cos(s*2.85)+.68*Math.max(0,1-Math.abs(s-12)/2)
        solid.quad([a,lo+.14,2.944],[b,lo+.14,2.944],[b,lo+2.6,2.944],[a,lo+2.6,2.944],
          0xe7b56e,[.36,.42,flare(b),flare(a)])
      }
      glass.quad([9.1,lo+2.56,2.936],[10.23,lo+2.56,2.936],[12.69,lo+1.6,2.936],[11.52,lo+1.6,2.936],0xfff6d5)
      for(const s of [4.23,9.1]){
        box(s,lo+.046,2.879,.075,3.64,.075,steel)
        for(const y of [.29,1.88,3.14])box(s,lo+y,2.879,.102,.039,.127,ink)
        box(s,lo+3.65,2.56,.075,.075,.71,steel)
      }
    }
    box(toe/2,lo+2.6,d*.993,toe,1.32,.081,white)
    for(let s=.14;s<toe;s+=2.18)box(s,lo+.14,d*.98,.025,2.46,.026,steel)
  }
  const ceiling=transom.soffit
  box(lightwell/2,ceiling,0,lightwell,.075,6,0x353639)
  for(let d=-2.9;d<3;d+=.105)box(lightwell/2,ceiling-.032,d,lightwell,.031,.023,0x67696b)
  for(let s=.5;s<lightwell;s+=.62){
    box(s,ceiling-.037,0,.022,.035,6,steel)
    for(const d of [-1.6,1.6])if(s%1.24<.62){
      box(s,ceiling-.061,d,.26,.061,.2,ink)
      solid.quad([s-.09,ceiling-.064,d-.073],[s+.09,ceiling-.064,d-.073],
        [s+.09,ceiling-.064,d+.073],[s-.09,ceiling-.064,d+.073],light,[2,2,2,2])
    }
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
  for(let d=-2.15;d<2.8;d+=.12)box(throat,hi+2.841,d,toe-lightwell,.039,.02,steel)
  for(let s=lightwell+.32;s<toe;s+=1.24)for(const d of [-1.4,.15,1.73])
    box(s,hi+2.792,d,.17,.064,.17,light)
  box(0,lo+2.17,0,.17,.17,6.12,steel)
  for(const d of [-3,-2.27,-1.62,-.89,.89,1.62,2.27,3])box(0,lo,d,.12,2.35,.074,ink)
  for(const d of [-2.68,-.89,.89,2.68])box(0,lo+2.34,d,.09,1.48,.049,ink)
  for(const d of [-2.84,2.84])box(0,lo+2.34,d,.34,1.48,.32,white)
  for(const [a,b] of [[-3,-.89],[.89,3]]){
    glass.quad([0,lo,a],[0,lo,b],[0,lo+2.18,b],[0,lo+2.18,a],0x78a098,[.32,.56,1.33,.86])
    box(0,lo+.045,(a+b)/2,.115,.08,b-a,steel)
    for(let d=a+.045;d<b;d+=.089)box(-.015,lo+.94,d,.025,.048,.045,0xe5e2d7)
  }
  for(const sign of [-1,1]){
    const d=sign*2.445
    box(-.089,lo+.91,d,.049,.46,.039,steel)
    for(const h of [.91,1.34])box(-.064,lo+h,d,.099,.037,.039,trim)
    box(-.063,lo+.05,1.58*sign,.122,2.11,.039,steel)
    box(-.023,lo+.069,1.245*sign,.084,.061,.67,trim)
    box(-.06,lo+2.185,1.459*sign,.078,.073,2.94,trim)
  }
  glass.quad([0,lo+2.34,-2.97],[0,lo+2.34,2.97],[0,ceiling,2.97],[0,ceiling,-2.97],0x819f9c)
  box(-.113,lo+2.21,0,.066,.132,.376,ink)
  box(-.145,lo+2.25,0,.026,.043,.075,0xb92127)
  box(-.31,lo+3.006,0,.142,.578,4.14,ink)
  detail(-.385,lo+3.023,0,0,1,4.096,.54,0)
  for(const d of [-1.7,-.58,.58,1.7])box(-.31,lo+3.584,d,.022,.236,.022,steel)
  for(const d of [-2.29,2.29])box(3.83,lo+2.98,d,.109,.59,.03,ink)
  for(const h of [2.98,3.55])box(3.83,lo+h,0,.109,.024,4.61,ink)
  detail(3.83,lo+3,0,0,-1,4.56,.55,4)
  glass.quad([3.81,lo+3,-2.28],[3.81,lo+3,2.28],[3.81,lo+3.55,2.28],[3.81,lo+3.55,-2.28],0x384553)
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
  }
  plate(2.87,lo+1.832,2.29,0,1,1.82,.32,'tickets')
  box(2.87,lo+1.82,2.39,1.88,.351,.16,ink)
  for(const s of [6.82,8.15,9.48,10.81,12.14]){
    box(s,lo,-2.864,1.32,2.67,.185,0x1c1c20)
    box(s,lo+.045,-2.748,1.226,2.11,.061,0x303030)
    box(s-.45,lo+.89,-2.677,.036,.43,.089,trim)
    for(let j=0;j<10;j++)box(s,lo+2.174+j*.047,-2.745,1.29,.014,.087,steel)
    box(s+.44,lo+1.94,-2.69,.048,.095,.058,0x72ff93)
  }
  for(const s of [6,10.07,13.13])box(s,lo,-2.56,.36,3.8,.8,white)
  box(10.153,lo+2.31,-2.12,.072,.052,.48,steel)
  box(10.37,lo+.88,-2.096,1.93,.038,.045,steel)
  box(11.32,lo,-2.096,.041,.88,.045,steel)
  box(9.42,lo,-2.096,.041,.88,.045,steel)
  box(9.27,lo+.9,-2.611,.38,.45,.181,0x9b2622)
  box(9.27,lo+1.425,-2.695,.29,.145,.041,0xc52c24)
  box(9.27,lo+1.453,-2.663,.164,.093,.025,light)
  for(const d of [-1.98,1.49]){
    box(11.32,lo,d,.163,.028,.162,steel)
    box(11.32,lo,d,.056,1.08,.056,steel)
    box(11.32,lo+1.04,d,.17,.32,.187,0x037db6)
    box(11.219,lo+1.115,d,.046,.199,.161,ink)
    for(let j=0;j<3;j++)box(11.193,lo+1.172+j*.026,d,.009,.012,.102-j*.021,0x8fcff9)
    box(11.19,lo+1.11,d,.014,.039,.103,0x245e88)
    box(11.21,lo+1.039,d,.093,.061,.17,0x0071ad)
    box(11.18,lo+1.282,d,.016,.009,.099,0xa9f4dc)
  }
  for(const [d,c] of [[axis,0xff361b],[axis+1.54,0x47ee85]]){
    box(toe-.25,lo,d,.101,1.15,.095,steel)
    box(toe-.25,lo+1.12,d,.136,.27,.15,ink)
    box(toe-.324,lo+1.21,d,.021,.098,.096,c)
  }
  box(12.37,lo+.94,axis,1.9,.054,.047,steel)
  box(11.46,lo,axis,.055,.95,.055,steel)
  box(12.37,lo+.57,axis,1.79,.36,.038,0x146086)
  for(const k of [-1,1])detail(12.37,lo+.58,axis+.024*k,k,0,1.74,.34,1)
  for(const k of [-1,1]){
    const s=k>0?back:front,y=k>0?hi:lo
    box(s+k*.125,y+.003,liftD,.182,.009,1.117,trim)
    for(const a of [.06,.12,.18])box(s+k*a,y+.012,liftD,.012,.003,1.111,ink)
    for(const j of [-1,1]){
      const d=liftD+.68*j
      box(s+k*.058,y+.03,d,.035,.15,.198,0x464d51)
      for(let i=0;i<5;i++)box(s+k*.085,y+.055+i*.024,d,.021,.009,.193,trim)
      box(s+k*.065,y+2.05,d,.043,.079,.153,ink)
      box(s+k*.093,y+2.078,d,.01,.024,.075,0x94cdda)
    }
  }
  box(11.53,lo+2.354,2.085,.129,.73,1.59,ink)
  box(11.536,lo+2.62,2.91,.083,.148,.18,steel)
  box(11.53,lo+3.084,2.65,.054,.696,.054,steel)
  box(front-.12,lo+2.24,liftD,.067,.39,1.025,ink)
  detail(front-.16,lo+2.253,liftD,0,1,.998,.357,5)
  box(back+.127,hi+2.26,liftD,.065,.454,1.52,ink)
  detail(back+.163,hi+2.274,liftD,0,-1,1.5,.426,6)
  for(const d of [1.18,2.82])box(front,lo+2.48,d,.095,hi-lo+.05,.073,ink)
  for(let h=lo+2.91;h<hi+2.52;h+=1.17)box(front, h,liftD,.09,.047,1.65,steel)
  glass.quad([front-.07,lo+2.74,1.2],[front-.07,lo+2.74,2.8],
    [front-.07,hi+2.56,2.8],[front-.07,hi+2.56,1.2],0x679caa)
  for(const [d,h] of [[-2.24,lo],[2.84,hi]]){
    const a=d<0?toe:back
    box((door+a)/2,h,d,door-a,hi+2.91-h,.083,white)
    const n=Math.round((door-a)/1.49),pitch=(door-a)/n,k=Math.sign(d),z=d-.063*k
    for(let i=0;i<n;i++){
      const s=a+i*pitch,t=s+pitch
      box(s,hi,d-.05*k,.051,2.85,.086,ink)
      const shade=.8+.24*Math.cos(i*2.7)
      for(const [b,h,c,l,r] of [[.055,.95,0x679090,.24,.53],[.95,1.42,0x69948f,.65,.53],
        [1.42,2.47,0x9abdc5,.74,1.3],[2.47,2.846,0x99a9b5,.63,.36]]){
        solid.quad([s+.016,hi+b,z],[t-.016,hi+b,z],[t-.016,hi+h,z],[s+.016,hi+h,z],
          c,[l*shade,l,r,r*shade])
      }
      glass.quad([s+.2,hi+.08,z-.003*k],[s+.38,hi+.08,z-.003*k],
        [t-.12,hi+2.8,z-.003*k],[t-.32,hi+2.8,z-.003*k],0xdfe7e5,[.46,.44,.83,.94])
      for(const y of [.04,.94,2.45])box((s+t)/2,hi+y,z-.01*k,pitch,.034,.042,ink)
      box((s+t)/2,hi+.88,z-.064*k,pitch,.039,.042,steel)
      box(s,hi+.86,z-.038*k,.044,.035,.086,steel)
    }
  }
  solid.quad([toe,ceiling,-2.18],[toe,ceiling,1.17],[toe,hi,1.17],[toe,hi,-2.18],
    white,[.89,1.33,1.47,1.01])
  box(toe,ceiling-.036,axis,.25,.075,3.36,trim)
  box(toe,hi-.11,axis,.25,.14,3.36,steel)
  for(const d of [axis-1.57,axis,axis+1.57])box(toe,hi,d,.12,1.11,.065,steel)
  glass.quad([toe,hi,axis-1.56],[toe,hi,axis+1.56],[toe,hi+1.09,axis+1.56],[toe,hi+1.09,axis-1.56],
    0xb2dfe5,[.74,.81,1.84,1.52])
  for(let d=-2;d<1;d+=.052)box(toe+.022,hi+.09,d,.015,.96,.018,steel)
  box(toe+.035,hi+1.05,axis,.056,.055,3.1,steel)
  box((toe+door)/2,hi+2.88,.31,door-toe,.15,5.12,0x41484a)
  for(let d=-2.16;d<2.8;d+=.116)box((toe+door)/2,hi+2.853,d,door-toe,.021,.026,steel)
  for(let s=toe+.31;s<door;s+=1.35){
    box(s,hi+2.84,.31,.05,.024,5.02,steel)
    for(const d of [-1.54,.55,2.17])box(s,hi+2.792,d,.17,.064,.17,light)
  }
  box((head+back)/2,hi-.19,1.98,head-back,.187,1.76,white)
  solid.quad([back,lo,1.116],[head,lo,1.116],[head,hi-.19,1.116],[back,hi-.19,1.116],
    0xd7d8d1,[.39,.46,.91,.72])
  box(front,lo+2.69,2.897,.38,hi-lo+.08,.096,white)
  box((toe+front)/2,lo,2.93,front-toe,3.8,.14,white)
  box(toe,lo,-2.57,.14,3.82,.886,white)
  box(door,hi,2.757,.112,2.89,.207,ink)
  glass.quad([back,hi,1.127],[head,hi,1.127],[head,hi+1.04,1.127],[back,hi+1.04,1.127],0x84b9bf)
  box((head+back)/2,hi+1.023,1.13,head-back,.063,.065,steel)
  for(let s=back+.1;s<head;s+=1.4)box(s,hi,1.131,.046,1.06,.062,steel)
  const centre=.255,post=door+1.52
  box(post,hi,centre,.312,3.54,.324,0x727575)
  box(post,hi+.013,centre,.342,.092,.35,ink)
  solid.quad([post+.158,hi+.106,centre-.16],[post+.158,hi+.106,centre+.16],
    [post+.158,hi+3.5,centre+.16],[post+.158,hi+3.5,centre-.16],0x8a8882,[.23,.38,1.08,.43])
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
    box((island+door)/2,hi+.001,centre+d*2.56,island-door,.004,.105,0xe5ac4e)
  }
  box(island-.19,hi+2.493,centre,.144,.813,4.242,ink)
  for(const d of [-1.52,1.9])box(island-.19,hi+3.306,d,.052,.213,.053,steel)
  detail(island-.115,hi+2.533,centre,0,-1,4.159,.731,7)
  plate(island-.266,hi+2.533,centre,1,0,4.159,.731,'platform')
  let face:CanvasRenderingContext2D|undefined,minute=-1
  const board=typeof document==='undefined'?undefined:paint(768,672,c=>{
    destinationList(c,0,768,327,['M2   Tapiola / Hagalund','M1   Vuosaari / Nordsjö','M1   Kivenlahti / Stensvik','M2   Mellunmäki / Mellungsbacka'])
    c.fillStyle='#24272a';c.fillRect(0,327,768,345)
    face=c
    clockDial(c,175,500,165,0)
    c.fillStyle='#fff';c.font='bold 76px Arial';c.fillText('WC',410,460)
    c.font='47px Arial';c.fillText('Esteetön',410,529);c.fillText('Tillgänglig',410,586)
  })
  const screens=new Batch(world,board,undefined,([s,y,d])=>{
    if(s>11)return [(d-1.32)/1.53,(345+(y-lo-2.374)*327/.68)/672]
    if(s>9)return [(175+(d+1.92)*688)/768,(172+(y-lo-2.33)*688)/672]
    return [(550+(s-8.15)*800)/768,(165+(y-lo-1.795)*800)/672]
  })
  screens.quad([11.46,lo+2.374,1.32],[11.46,lo+2.374,2.85],[11.46,lo+3.054,2.85],[11.46,lo+3.054,1.32],0xffffff)
  const dial=(j:number,s:number,r=.247):Point=>[s,lo+2.33+r*Math.cos(j*Math.PI/16),-1.92+r*Math.sin(j*Math.PI/16)]
  for(let j=0;j<32;j++){
    solid.quad(dial(j,10.02),dial(j+1,10.02),dial(j+1,10.141),dial(j,10.141),steel)
    screens.quad(dial(j,10),dial(j+1,10),dial(j,10,0),dial(j,10,0),0xffffff)
  }
  screens.quad([7.91,lo+1.59,-2.704],[8.39,lo+1.59,-2.704],[8.39,lo+2,-2.704],[7.91,lo+2,-2.704],0xffffff)
  const dispose=[stone.finish(root),signs.finish(root),screens.finish(root),panels.finish(root)]
  return {
    update(clock:number){
      const now=Math.floor(clock/60)
      if(!face||!board||minute===now)return
      minute=now
      clockDial(face,175,500,165,minute)
      board.needsUpdate=true
    },
    dispose(){dispose.forEach(f=>f());tile?.dispose();board?.dispose();artwork?.dispose()}
  }
}
