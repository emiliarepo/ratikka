import type {BufferAttribute} from 'three'
import {Site,Wall,sign,shops,kamppiDLeaf,blue,ink,pearl,roof,smoke,steel,stone,trim} from './facade.js'

function directory(w:Wall,x:number,y:number,n:number){
  w.lip(x-1.42,x+1.42,y,y+n*1.1,steel,.23)
  for(let i=0;i<n;i++){
    const span=[1.11,.8,1,.65][i%4],h=y+.28+1.1*i
    w.panel(x-span,x+span,h,h+.33,[0xd2c6bb,0xb4523e,0x8eaa78,0xe5ddb6][i%4],.26,w.site.lights)
    w.panel(x-1.33,x+1.33,h+.67,h+.74,trim,.27)
  }
}

function curtain(w:Wall,a:number,b:number,n:number){
  const pitch=(b-a)/n
  for(let i=0;i<n;i++){
    const l=a+i*pitch,r=l+pitch
    w.pane(l,r,17.8,34.34,i%3===0?0x799eaf:blue)
    w.lip(l+.024,l+.244,17.8,34.34,ink,.19)
    for(let j=1;j<5;j++){
      const s=l+pitch*j/5
      w.panel(s-.046,s+.046,17.8,34.34,steel,.071)
    }
    if(i%2===0)w.panel(l+.54,l+.72,18.05,31.7,0xa66052,.095)
  }
  for(const y of [20.14,24.84,29.52,34.06])w.panel(a,b,y,y+.23,ink,.106)
}

function square(b:Site,metroD:boolean){
  const w=b.wall(0,79.48,0,-1)
  // The neighbouring low terminal pavilion meets the last 13 m of this
  // elevation. Keep the end return just inside its separately drawn wall.
  shops(w,0,34,6,9.97,17.8)
  if(metroD){
    const {centre,half,bottom,top}=kamppiDLeaf,mid=79.48-centre,a=mid-half,z=mid+half
    // The facade's Wall coordinate runs in the opposite direction to V.
    shops(w,34,a,1,9.84,17.8)
    shops(w,z,49,2,9.84,17.8)
    w.panel(a,z,8,bottom,ink)
    w.panel(a,z,top,top+.22,ink)
    w.pane(a,z,top+.22,17.8,smoke)
    for(const v of [a,z])w.lip(v-.06,v+.06,bottom,top,steel,.15)
  }else shops(w,34,49,3,9.84,17.8,1)
  shops(w,49,61.88,2,9.96,17.8)
  if(metroD){
    w.panel(61.88,79.48-7.49,8,17.8,stone,-.065)
    w.panel(79.48-4.62,79.48,8,17.8,stone,-.065)
    w.panel(79.48-7.49,79.48-4.62,14.1,17.8,stone,-.065)
  }else w.panel(61.88,79.48,8,17.8,stone,-.065)
  w.canopy(0,61.84,17.57,5.48,15)
  w.canopy(33.55,49.12,14.18,2.52,4)
  sign(w,41.5,15,1.88,.51)
  w.panel(49.27,50.18,11.86,12.85,0xf07432,.11,b.lights)
  for(const t of [0,1])w.panel(49.27,50.18,12.89+1.04*t,13.89+1.04*t,t?0xf9cd3a:0x669ed8,.11,b.lights)
  for(const [a,end] of [[0,3.8],[44.22,48.61],[75.62,79.48]])w.panel(a,end,17.8,34.34,steel)
  curtain(w,3.8,44.22,6)
  curtain(w,48.61,75.62,4)
  for(const x of [1.87,77.57])directory(w,x,20.78,11)
  w.panel(0,79.48,34.34,34.92,steel)
  w.pane(0,79.48,34.92,38.1,0x537fa0)
  for(let i=0;i<32;i++)w.panel(i*2.48,i*2.48+.086,34.92,38.1,ink,.065)
  w.lip(0,79.48,38.01,38.22,trim,.4)
  // Glazed lift shaft and the narrow reveal on either side of the lift.
  const a=44.22,r=48.61
  w.pane(a,r,17.82,44.4,smoke,1.1)
  for(const i of [a,r]){
    b.glass.quad(w.p(i,17.82),w.p(i,17.82,1.1),w.p(i,44.4,1.1),w.p(i,44.4),smoke)
    w.panel(i-.077,i+.077,17.82,44.4,steel,1.15)
  }
  for(let j=1;j<12;j++)w.panel(a,r,17.8+j*2.2,17.91+j*2.2,steel,1.14)
  w.panel(a+2.13,a+2.24,17.82,44.4,steel,1.17)
  b.flat(0,1.1,30.87,35.26,44.4)
  b.wall(0,30.87,-1).panel(0,6.6,38.1,44.4,steel)
  b.wall(0,35.26).panel(-6.6,0,38.1,44.4,steel)
  b.flat(-6.6,0,30.87,35.26,44.4)
  // Original illuminated colour field where the square has an ad screen.
  w.lip(36.18,43.76,18.26,33.85,ink,.46)
  for(let i=0;i<5;i++){
    const h=18.45+i*3.04
    w.panel(36.36,43.58,h,h+3.04,[0x485c71,0x728a94,0x93abb1,0xdd966f,0xeac292][i],.51,b.lights)
  }
}

function street(b:Site){
  const w=b.wall(0,79.48)
  shops(w,-67.2,-42.05,4,16.18,24.85)
  w.panel(-67.2,-42.05,24.85,38.1,steel)
  for(let i=0;i<16;i++){
    const y=25.18+i*.775
    w.panel(-67.2,-42.05,y,y+.076,ink,.041)
  }
  directory(w,-45.04,25.9,10)
  const entry=b.wall(0,80.25)
  shops(entry,-42.05,-31.16,2,15.46,21.32,1)
  entry.pane(-42.05,-31.16,21.32,38.1,smoke)
  for(let i=0;i<=10;i++){
    const x=-42+i*1.079
    entry.panel(x-.049,x+.049,21.32,38.1,ink,.062)
  }
  for(const y of [21.32,25.1,29.4,33.8,37.88])entry.panel(-42.05,-31.16,y,y+.21,ink,.089)
  entry.canopy(-42.05,-31.16,19.37,2.1,4)
  sign(entry,-36.6,19.9,1.18,.27)
  for(const x of [-42.05,-31.16])b.wall(x,0,0,1).panel(79.48,80.25,8,38.1,steel)
  b.flat(-42.05,-31.16,79.48,80.25,38.1)
  w.panel(-31.16,-26.22,8,38.1,stone)
  w.panel(-20.76,-18.05,8,38.1,stone)
  shops(w,-18.05,0,3,10.05,17.8,1)
  curtain(w,-18.05,0,3)
  w.pane(-18.05,0,34.34,38.1,smoke)
  // A separate tower stands on the projecting part of the survey polygon.
  w.pane(-26.22,-20.76,8,38.1,smoke)
  for(const x of [-26.22,-20.76])b.wall(x,0,0,1).pane(79.48,82.25,8,38.1,smoke)
  b.flat(-26.22,-20.76,79.48,82.25,38.1)
  const t=b.wall(-18.08,87.33,0,-1)
  t.pane(0,5.08,8,50.2,smoke)
  t.panel(.1,2.35,8,50.2,steel,.04)
  for(let i=0;i<8;i++){
    const y=15.5+i*4.25
    t.panel(0,5.08,y,y+.18,ink,.078)
  }
  sign(t,2.5,47.82,.77,.13)
  b.wall(-28.94,0,0,1).panel(82.25,87.33,8,50.2,steel)
  b.wall(0,82.25,-1).panel(18.08,28.94,8,50.2,steel)
  const end=b.wall(0,87.33)
  end.panel(-28.94,-18.08,8,50.2,steel)
  end.pane(-27.9,-21.03,15.8,46.6,smoke,.066)
  for(let i=0;i<8;i++)end.panel(-27.9,-21.03,15.9+i*4.25,16.12+i*4.25,ink,.11)
  b.flat(-28.94,-18.08,82.25,87.33,50.2)
  return clock(t)
}

function clock(w:Wall){
  const m=w.site.lights,x=-1.24,y=32.4
  w.lip(-2.48,.06,y-1.24,y+1.24,ink,.27,-.28)
  w.panel(-2.36,-.12,y-1.12,y+1.12,pearl,.31,m)
  for(let i=0;i<12;i++){
    const t=i*Math.PI/6,s=x+.91*Math.sin(t),h=y+.91*Math.cos(t)
    w.panel(s-.048,s+.048,h-.048,h+.048,ink,.35)
  }
  // These eight vertices share the existing lit batch and change once a minute.
  const start=m.p.length/3
  for(const d of [.39,.43])w.panel(x-.05,x+.05,y-.12,y+.81,ink,d,m)
  let last=NaN
  return (position:BufferAttribute,seconds:number)=>{
    const minute=Math.floor(seconds/60)
    if(!Number.isFinite(minute)||minute===last)return
    last=minute
    let j=start
    for(const [period,len,width,d] of [[720,.63,.064,.39],[60,.86,.04,.43]]){
      const theta=minute*2*Math.PI/period,s=Math.sin(theta),c=Math.cos(theta)
      for(const [u,v] of [[-width,-.12],[width,-.12],[width,len],[-width,len]])
        position.setXYZ(j++,...w.p(x+u*c+v*s,y-u*s+v*c,d))
    }
    position.clearUpdateRanges()
    position.addUpdateRange(start*3,24)
    position.needsUpdate=true
  }
}

function crown(b:Site){
  b.flat(-67.2,0,0,79.48,38.1)
  b.wall(-64,0,0,1).panel(3.9,76.4,38.1,44.4,steel)
  b.wall(0,3.9,-1).panel(8.48,64,38.1,44.4,steel)
  const south=b.wall(0,76.4)
  south.pane(-64,-8.48,38.1,41.55,blue)
  south.panel(-64,-8.48,41.55,44.4,steel)
  for(let j=0;j<23;j++)south.panel(-63+j*2.4,-62.91+j*2.4,38.1,41.55,trim,.08)
  b.flat(-64,-8.48,3.9,76.4,44.4)
  for(const [l,r] of [[3.9,30.87],[35.26,76.4]]){
    b.wall(-4,0,0,-1).pane(-r,-l,38.1,41.55,smoke)
    b.flat(-6.6,-4,l,r,41.55,steel)
  }
  for(const v of [3.9,76.4]){
    b.wall(0,v).panel(-8.48,-4,38.1,41.55,steel)
    const n=b.shell.p.length/3
    for(const p of [[-8.48,41.55,v],[-8.48,44.4,v],[-6.6,41.55,v]] as const)b.shell.vertex(p,steel)
    b.shell.i.push(n,n+1,n+2)
  }
  b.glass.quad([-6.6,41.55,3.9],[-6.6,41.55,76.4],[-8.48,44.4,76.4],[-8.48,44.4,3.9],blue)
  for(let v=4;v<76.4;v+=b.detail?1.52:3.04)b.shell.beam([-6.57,41.6,v],[-8.45,44.46,v],.092,.1,trim)
  for(const v of [26.5,49]){
    b.plant(-29.4,-16.9,v,v+4.9,44.4,46.7,steel)
    for(let i=0;i<7;i++)b.flat(-28.94+i*1.69,-27.5+i*1.69,v+.27,v+4.63,46.79,smoke)
  }
  for(const x of [-57,-46,-35])for(const v of [14,37,63]){
    b.plant(x,x+5,v,v+3.1,44.4,45.68,roof)
    b.flat(x+.32,x+4.68,v+.34,v+2.76,45.76,steel)
  }
}

export function narinkka(b:Site,metroD=false){
  square(b,metroD)
  const north=b.wall(0,0,-1)
  shops(north,0,31.15,5,13.65,20.6)
  shops(north,42.05,67.2,4,14.91,20.6)
  shops(b.wall(0,-.82,-1),31.15,42.05,2,13.97,20.6,0)
  for(const x of [-31.15,-42.05])b.wall(x,0,0,1).panel(-.82,0,8,20.6,steel)
  b.flat(-42.05,-31.15,-.82,0,20.6)
  north.canopy(28.7,44.34,19.24,2.8,4)
  sign(north,36.6,17.77,1.2,.92)
  north.panel(0,67.2,20.6,38.1,steel)
  const west=b.wall(-67.2,0,0,1)
  shops(west,0,30,5,15.35,25.14,2)
  west.panel(0,79.48,25.14,38.1,stone)
  west.panel(76.45,79.48,8,25.14,stone)
  for(const [w,n] of [[north,8],[west,9]] as const){
    for(let i=0;i<n;i++){
      const x=1.6+i*8.15
      w.pane(x,x+6.65,26.1,36.82,smoke,.074)
      for(const y of [29.5,33.3])w.panel(x,x+6.65,y,y+.18,ink,.14)
    }
  }
  crown(b)
  return street(b)
}
