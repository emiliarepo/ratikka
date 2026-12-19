import type {Group} from 'three'
import {concourseSigns} from '../access/concourse-signs.js'
import {Batch,type Point} from '../stations/frame.js'
import {destinationList,paint} from '../stations/finishes.js'
import type {plan} from './native-lobby.js'
import {clockDial} from '../displays/index.js'
import {hallDetails,paving} from './panels.js'

const steel=0x9ca5a7,trim=0xc3c6c1,ink=0x252b30,light=0xfffaeb,white=0xe6e5df
export function dressHall(root:Group,solid:Batch,glass:Batch,p:typeof plan,world:(at:Point)=>Point,island:number){
  const {toe,head,axis,lower:lo,upper:hi,upperDoor:door,liftD,liftFront:front,liftBack:back}=p
  const box=solid.box.bind(solid)
  const signs=concourseSigns(solid,'Kulosaari','Brändö')
  function plate(s:number,y:number,d:number,ds:number,dd:number,w:number,h:number,text:Parameters<typeof signs.face>[5]){
    const [x,,z]=world([s,y,d]),[u,,v]=world([s+ds,y,d+dd])
    signs.face([x,z],[u-x,v-z],y,w,h,text)
  }
  const artwork=typeof document==='undefined'?undefined:paint(1024,1024,hallDetails)
  const panels=new Batch(world,artwork)
  function detail(s:number,y:number,d:number,ds:number,dd:number,w:number,h:number,row:number){
    const p=(u:number,v:number):Point=>[s+ds*w*u,y+v*h,d+dd*w*u]
    panels.quad(p(-.5,0),p(.5,0),p(.5,1),p(-.5,1),0xffffff,undefined,1,.246,.752-row*.25)
  }
  const tile=paving()
  const stone=new Batch(world,tile,undefined,([s,,d])=>[s/2.4,d/2.4])
  function floor(a:number,b:number,l:number,r:number,y:number,c:number){
    const n=Math.ceil((b-a)/.68),m=Math.ceil((r-l)/.66)
    const shade=(s:number,d:number)=>{
      const sun=y===hi?.78*Math.max(0,1-Math.abs(s-22+d*.57)/2.1):.56*Math.max(0,1-Math.abs(s-13.2+d*.33)/1.94)
      const lamps=.12*Math.cos((s-.5)*Math.PI/1.24)
      return (.86+lamps+sun)*(1-.51*Math.max(0,Math.abs(d)-1.91))
    }
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const s=a+(b-a)*i/n,t=a+(b-a)*(i+1)/n,u=l+(r-l)*j/m,v=l+(r-l)*(j+1)/m
      stone.quad([s,y,u],[t,y,u],[t,y,v],[s,y,v],c,[shade(s,u),shade(t,u),shade(t,v),shade(s,v)])
    }
  }
  floor(0,toe,-3,3,lo,0x8f7565)
  floor(toe,front,1.1,3,lo,0x8f7565)
  floor(back,head,1.1,2.84,hi,0xaaa79c)
  floor(head,door,-2.27,2.84,hi,0xb7b5a9)
  floor(door,island-.05,-1.62,2,hi,0xb7b5a9)
  box(island,hi-.028,.19,.124,.036,3.62,steel)
  box((door+island)/2,hi-1.3,.19,island-door,1.296,3.72,0x646869)
  box(-.41,lo-.055,0,.82,.055,2.07,0x635e58)
  for(let i=0;i<26;i++)box(-.41,lo+.001,i*.078-.97,.814,.004,.013,steel)
  for(const d of [axis-.8,axis+.8])for(let s=.38;s<toe;s+=.57)
    box(s,lo+.001,d,.265,.003,.042,0xe5cc8a)
  box(11.31,lo+.002,0,.095,.005,5.97,0xd9752c)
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
  const ceiling=lo+2.81
  box(4.3,ceiling,0,8.6,.15,6,0x484c4e)
  for(let d=-2.9;d<3;d+=.105)box(4.3,ceiling-.032,d,8.6,.031,.023,0x82827e)
  for(let s=.5;s<8.6;s+=.62){
    box(s,ceiling-.037,0,.022,.035,6,steel)
    for(const d of [-1.6,1.6])if(s%1.24<.62){
      box(s,ceiling-.061,d,.26,.061,.2,ink)
      solid.quad([s-.09,ceiling-.064,d-.073],[s+.09,ceiling-.064,d-.073],
        [s+.09,ceiling-.064,d+.073],[s-.09,ceiling-.064,d+.073],light,[2,2,2,2])
    }
  }
  box(11.05,lo+3.78,0,4.9,.12,6,0x69757a)
  for(let d=-2.87;d<2.88;d+=.081)box(11.05,lo+3.746,d,4.9,.031,.023,trim)
  for(let s=8.82;s<toe;s+=.71){
    box(s,lo+3.743,0,.03,.046,5.94,trim)
    for(const d of [-1.9,1.9])box(s,lo+3.695,d,.246,.089,.18,white)
  }
  for(const d of [-2.27,2.84]){
    box(11.05,lo+3.63,d,4.93,.11,.217,steel)
    solid.quad([8.63,lo+3.617,d-.084],[13.46,lo+3.617,d-.084],
      [13.46,lo+3.617,d+.084],[8.63,lo+3.617,d+.084],light,[1.78,1.78,1.78,1.78])
  }
  box(8.61,ceiling,0,.13,.98,6,white)
  box(11.05,ceiling,-2.32,4.9,.98,.15,white)
  box(0,lo+2.17,0,.17,.17,6.12,steel)
  for(const d of [-3,-2.27,-1.62,-.89,.89,1.62,2.27,3])box(0,lo,d,.12,2.8,.074,ink)
  for(const [a,b] of [[-3,-.89],[.89,3]]){
    glass.quad([0,lo,a],[0,lo,b],[0,lo+2.18,b],[0,lo+2.18,a],0x819f9c)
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
  box(-.22,lo+2.19,0,.14,.52,3.94,ink)
  detail(-.298,lo+2.211,0,0,1,3.89,.475,0)
  for(const d of [-1.7,-.58,.58,1.7])box(-.22,lo+2.71,d,.026,.067,.026,steel)
  box(2.4,lo+2.21,0,.115,.47,4.63,ink)
  plate(2.465,lo+2.237,1.14,-1,0,2.26,.416,['A','Svinhufvudintie','Svinhufvudsvägen','←'])
  plate(2.465,lo+2.237,-1.14,-1,0,2.26,.416,['A','Kulosaaren puistotie','Brändö parkväg','→'])
  plate(2.334,lo+2.237,0,1,0,4.55,.416,'platform')
  for(const d of [-1.87,1.87])box(2.4,lo+2.68,d,.025,.13,.025,steel)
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
    box(s,lo,-2.864,1.32,2.67,.185,ink)
    box(s,lo+.045,-2.748,1.226,2.11,.061,0x46484a)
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
  for(const d of [-2.036,2.69]){
    box(11.32,lo,d,.163,.028,.162,steel)
    box(11.32,lo,d,.075,1.08,.075,steel)
    box(11.32,lo+1.04,d,.17,.32,.187,0x037db6)
    box(11.219,lo+1.115,d,.046,.199,.161,ink)
    box(11.19,lo+1.182,d,.014,.058,.103,0x6fd7ff)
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
  plate(front-.14,lo+2.15,liftD,1,0,1.36,.293,'lift')
  plate(back+.14,hi+2.15,liftD,-1,0,1.36,.293,'lift')
  box(13.655,lo+2.51,liftD,.035,.22,1.17,0xd91f20)
  plate(13.625,lo+2.51,liftD,1,0,1.14,.212,'name')
  plate(back+.141,hi+2.51,liftD,-1,0,1.14,.212,'name')
  for(const d of [1.18,2.82])box(front,lo+2.48,d,.095,hi-lo+.05,.073,ink)
  for(let h=lo+2.91;h<hi+2.52;h+=1.17)box(front, h,liftD,.09,.047,1.65,steel)
  glass.quad([front-.07,lo+2.74,1.2],[front-.07,lo+2.74,2.8],
    [front-.07,hi+2.56,2.8],[front-.07,hi+2.56,1.2],0x679caa)
  for(const [d,h] of [[-2.24,lo],[2.84,hi]]){
    const a=d<0?toe:back
    box((door+a)/2,h,d,door-a,hi+2.91-h,.083,white)
    for(let s=a+.16;s<door;s+=1.49){
      box(s,hi+.09,d-.05*Math.sign(d),.048,2.74,.073,steel)
      const z=d-.065*Math.sign(d)
      solid.quad([s+.04,hi+.13,z],[s+1.41,hi+.13,z],[s+1.41,hi+2.64,z],[s+.04,hi+2.64,z],
        0xb9d7dc,[.43,.57,1.37,1.06])
      box(s+.73,hi+.87,z-.007*Math.sign(d),1.41,.039,.025,steel)
    }
  }
  solid.quad([toe,lo+3.79,-2.17],[toe,lo+3.79,1.17],[toe,hi,1.17],[toe,hi,-2.17],white,[.52,.68,1.25,1.37])
  box(toe,lo+3.78,axis,.25,.14,3.36,steel)
  box(toe,hi-.11,axis,.25,.14,3.36,steel)
  for(const d of [axis-1.57,axis,axis+1.57])box(toe,hi,d,.12,2.88,.065,steel)
  solid.quad([toe,hi,axis-1.56],[toe,hi,axis+1.56],[toe,hi+2.88,axis+1.56],[toe,hi+2.88,axis-1.56],
    0xd1e4e6,[.74,.81,1.84,1.52])
  for(let d=-2;d<1;d+=.052)box(toe+.022,hi+.09,d,.015,.68,.018,steel)
  box(toe+.035,hi+.77,axis,.056,.055,3.1,steel)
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
  box(door,hi,2.68,.112,2.89,.37,ink)
  glass.quad([back,hi,1.127],[head,hi,1.127],[head,hi+1.04,1.127],[back,hi+1.04,1.127],0x84b9bf)
  box((head+back)/2,hi+1.023,1.13,head-back,.063,.065,steel)
  for(let s=back+.1;s<head;s+=1.4)box(s,hi,1.131,.046,1.06,.062,steel)
  box(door,hi+2.17,.16,.135,.72,1.97,ink)
  box(door,hi+2.18,.16,.197,.095,1.95,trim)
  box(door+.27,hi+2.27,.15,.082,.513,4.03,ink)
  for(const d of [-1,1]){
    const z=.16+d*1.67
    box(door,hi,z,.14,2.89,1.48,ink)
    box(door,hi,.16+d*.954,.197,2.2,.073,steel)
    for(const k of [-1,1]){
      const u=door+k*.077
      solid.quad([u,hi+.09,z-.678],[u,hi+.09,z+.678],[u,hi+2.139,z+.678],[u,hi+2.139,z-.678],
        0x7db0bb,[.24,.39,.86,.54])
      box(u,hi+.074,z,.028,.059,1.37,trim)
      box(u,hi+.092,z,.034,2.05,.045,steel)
      box(u,hi+2.173,z,.067,.102,1.47,steel)
      for(let i=-6;i<=6;i++)box(u+k*.019,hi+.96,z+i*.1,.01,.054,.054,0xd0d5ce)
    }
    const mid=(island+door)/2,end=.19+d*1.81
    box(mid,hi,end,island-door,.29,.099,0x5d6161)
    box(mid,hi+1.03,end,island-door,.078,.099,steel)
    glass.quad([door,hi+.29,end],[island,hi+.29,end],[island,hi+1.03,end],[door,hi+1.03,end],0x55919b)
    for(let j=0;j<=4;j++)box(door+(island-door)*j/4,hi+.28,end,.054,.75,.062,steel)
  }
  plate(door+.32,hi+2.312,.15,-1,0,3.91,.427,['A','Ukko-Pekan porras','Ukko-Pekkas trappstig','↓'])
  plate(door-.118,hi+2.312,.15,1,0,3.91,.427,'platform')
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
