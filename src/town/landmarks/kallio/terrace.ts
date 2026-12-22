import {eastStair,northStair,tread} from './ground.js'
import {ash,pi,sides,trim,type Face,type Stonework} from './masonry.js'

function flight(f:Face,a:typeof eastStair,landing:number){
  const w=a.half*2
  for(let i=0;i<a.n;i++){
    const y=tread(a,i),d=a.start-(i+.5)*a.run
    f.box(0,y-.44,d,w,.88,a.run,i%2?0xa9a197:0x9e978d)
    f.box(0,y-.025,d+a.run/2-.022,w,.05,.077,trim)
    if(a===eastStair)for(const s of sides)
      f.box(s*(a.half+.21),y-.74,d,.42,2.38,a.run,ash)
  }
  f.box(0,tread(a,a.n-1)-.5,a.start-a.n*a.run-landing/2,w,1,landing,0xb6aca0)
  if(a===eastStair)for(const s of sides){
    const x=s*(a.half+.21)
    f.kit.stone.beam(f.point(x,a.base+.61,a.start),f.point(x,tread(a,a.n-1)+.61,a.start-a.n*a.run),.48,.15,trim)
    for(const i of [0,a.n-1]){
      const z=a.start-(i+.5)*a.run
      f.box(x,tread(a,i)-.12,z,.54,1.67,.51,0xa69b90)
      f.box(x,tread(a,i)+.73,z,.61,.12,.58,trim)
    }
  }
}

function retaining(f:Face,w:number){
  f.box(0,27.75,-.29,w,4.76,.56,0x806f67)
  f.wall(0,25.64,30.21,w,0,true)
  f.box(0,30.37,-.16,w,.38,.53,0x98887b)
  f.box(0,30.63,-.17,w+.04,.17,.67,trim)
  const n=Math.ceil(w/.46)
  for(let i=0;i<n;i++)f.panel((i+.5-n/2)*w/n,30.37,.13,w/n-.037,.32,0xad9d8e)
}

export function terrace(m:Stonework){
  const f=m.face(),a=eastStair
  f.box(1.6,29.3,-7,53.01,1.64,17.29,0xb2a69a)
  f.box(23.24,29.32,-17.24,10.22,1.6,3.54,0xad9e8d)
  for(let i=-8;i<=8;i++){
    const arc=f.offset(0,0,i*pi/17)
    const w=2*10.08*Math.sin(pi/34),d=10.08*Math.cos(pi/34)
    retaining(arc.offset(0,d),w)
    m.stone.quad(arc.point(-w/2,30.12,d),arc.point(w/2,30.12,d),
      arc.point(w*.05,30.107,d*.1),arc.point(-w*.05,30.107,d*.1),0xb2a69a)
  }
  retaining(m.face(-17.5,1.77),15.39)
  retaining(m.face(19.12,1.77),18.86)
  retaining(m.face(28.55,-8.69,pi/2),20.91)
  retaining(m.face(24.46,-19.14,pi),8.51)
  for(const [lo,hi] of [[-49.27,a.centre-a.half],[a.centre+a.half,-18.96]]){
    const mid=(lo+hi)/2
    retaining(m.face(20.64,mid,pi/2),hi-lo)
    f.box(17.23,29.39,mid,6.42,1.52,hi-lo,0xb4a79a)
  }
  retaining(m.face(22.78,-48.98),4.97)
  // The municipal wall continues north. Model only the return by the churchyard.
  retaining(m.face(25.26,-53.55,pi/2),9.48)
  f.box(22.55,29.3,-53.58,4.95,1.27,9.43,0x959e72)
  // Low stone kerb and dark accents at the plinth.
  for(const z of [-8,-14])for(const x of [25.1,-25.1])
    f.box(x,30.18,z,.14,.12,3.83,0x82776b)
  for(const z of [-26,-24,-22,-41,-43,-45]){
    f.box(20.76,28.27,z,.27,3.89,.23,0x554841)
    f.box(20.76,30.16,z,.38,.31,.32,0x756359)
  }
  const east=m.face(0,a.centre,pi/2)
  flight(east,a,4.57)
  for(let i=-2;i<=2;i++)
    east.box(i*.716,25.79,25.595,.711,.44,.73,i%2?0xa9a197:0x9e978d)
  flight(m.face(0,0,pi),northStair,1.04)
}
