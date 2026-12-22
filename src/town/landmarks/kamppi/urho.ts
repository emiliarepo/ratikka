import {Site,Wall,sign,shops,blue,ink,pearl,roof,smoke,steel,stone,trim} from './facade.js'

const brick=0x9d5a48,base=25.14

// Vertical brick piers and four courses of deep bronze-framed office lights.
// The windows narrow by different amounts as they climb the street wall.
function office(w:Wall,a:number,r:number,n:number){
  const pitch=(r-a)/n
  for(let i=0;i<n;i++){
    const x=a+pitch*(i+.5),width=pitch*(i%3===0?.34:.27)
    for(let k=0;k<4;k++){
      const lo=base+k*3.715,y=lo+3.715
      const u=x-width*(k>(i*5)%4?.34:1),v=x+width
      w.panel(x-pitch/2,u,lo,y,brick)
      w.panel(v,x+pitch/2,lo,y,brick)
      w.pane(u,v,lo,y,[smoke,0x59707c,0x6a7779][(i+k)%3],-.14)
      w.panel(u,v,lo,lo+.21,ink,-.094)
      for(const s of [u,v])w.site.shell.quad(w.p(s,lo),w.p(s,lo,-.14),w.p(s,y,-.14),w.p(s,y),ink)
      for(const h of [lo,y-.012])w.site.shell.quad(w.p(u,h),w.p(v,h),w.p(v,h,-.14),w.p(u,h,-.14),steel)
      if(w.site.detail&&v-u>1.68)w.panel(x-.038,x+.038,lo+.23,y,steel,-.06)
    }
  }
  w.lip(a+.03,r-.03,39.89,40.08,steel,.14)
}

function flats(b:Site,left:number,idx:number){
  const r=left+30.98,tone=[0xd3c5a5,0xb28367,0xd7d3c6][idx]
  const wall=b.wall(r,30,-1)
  wall.panel(0,30.98,base,40.6,tone)
  // Faceted projecting balconies, facing the quieter square.
  for(let j=0;j<5;j++){
    const a=.5+j*6.02,v=idx===1?.96:.44
    for(let k=0;k<4;k++){
      const y=base+k*3.69
      wall.pane(a,a+5.51,y+.4,y+3.25,smoke,.1)
      const lower=wall.p(a,y+.5,.4),upper=wall.p(a+5.51,y+.5,v+1.12)
      b.glass.quad(lower,upper,wall.p(a+5.51,y+1.5,v+1.12),wall.p(a,y+1.5,.4),blue)
      b.shell.quad(wall.p(a,y+.47),wall.p(a+5.51,y+.47),upper,lower,trim)
      if(b.detail)b.shell.beam(wall.p(a,y+1.54,.4),wall.p(a+5.51,y+1.54,v+1.12),.071,.078,trim)
    }
    wall.lip(a-.16,a,base,40.6,trim,.56)
  }
  for(const [x,side] of [[left,1],[r,-1]]){
    const w=b.wall(x,0,0,side)
    w.panel(side*30,side*49.56,base,40.6,tone)
    for(let i=0;i<4;i++)w.pane(side*(31.3+i*4.5),side*(33.45+i*4.5),26.1,39.81,smoke,.076)
  }
  b.wall(0,49.56).panel(left,r,base,40.6,tone)
  b.flat(left,r,30,49.56,40.6)
  b.plant(left,r,39.33,49.56,40.6,46.3,stone)
  for(const x of [left+.5,left+11.4,left+22.5]){
    b.plant(x,x+6.6,35.6,39.26,40.6,43.1,steel)
    b.wall(0,35.6,-1).pane(-x-6.25,-x-.35,40.74,42.85,blue,.048)
  }
}

// The surveyed penthouses have an arc along the terrace. Close it with
// a straight rear chord, leaving the neighbouring courtyard roofs visible.
function penthouse(b:Site,x:number){
  const n=b.detail?18:10,z=63.5,y=48
  for(let i=0;i<=n;i++){
    const t=i*Math.PI/n
    const a=x+10.5*Math.cos(t),v=z+10.5*Math.sin(t)
    const next=(i+1)*Math.PI/n
    const r=i===n?x+10.5:x+10.5*Math.cos(next),w=i===n?z:z+10.5*Math.sin(next)
    b.shell.quad([a,43.5,v],[r,43.5,w],[r,y,w],[a,y,v],i%2===0?0x775347:0x80584a)
    if(i===n)break
    const j=b.shell.p.length/3
    b.shell.vertex([x,y,z],roof);b.shell.vertex([a,y,v],roof);b.shell.vertex([r,y,w],roof)
    b.shell.i.push(j,j+2,j+1)
  }
  b.plant(x-7,x+7,z-7,z-.13,43.5,46.14,stone)
}

export function urho(b:Site,metroD=false){
  const w=b.wall(0,79.48),gap=b.wall(0,76.45)
  for(let i=0;i<3;i++){
    const a=-193.33+i*42,r=a+28.47,end=i===2?-67.2:a+42
    const sill=[19.24,19.1,18.1][i]
    shops(w,a,r,5,sill,base,i===0?1:3)
    shops(gap,r,end,2,sill-.39,base,1)
    gap.canopy(r+.18,end-.18,23.13,3.8,4)
    if(i===2)sign(gap,(r+end)*.5,23.62,1.08,.44)
    for(const x of i===2?[r]:[r,end])b.wall(x,0,0,1).pane(76.45,79.48,8,base,smoke)
    office(w,a,r,8)
    const left=i===0?a+2.72:a
    for(const [x,dir] of [[a,1],[r,-1]]){
      const side=b.wall(x,0,0,dir)
      side.panel(49.67*dir,79.48*dir,base,40,brick)
      for(let j=0;j<5;j++)side.pane((50.6+j*4.75)*dir,(53.4+j*4.75)*dir,26.01,39.31,smoke,.07)
    }
    b.wall(0,49.67,-1).panel(-r,-a,base,40,brick)
    b.flat(a,r,49.67,79.48,40)
    b.plant(left,r,49.75,76.44,40,43.5,steel)
    b.wall(0,76.44).pane(left+.2,r-.2,40.03,43.23,blue,.07)
    b.flat(left,r,76.55,79.57,44.1,trim)
    for(let j=0;j<=10;j++){
      const x=left+.16+(r-left-.32)*j/10
      b.shell.beam([x,43.99,76.39],[x,43.99,79.71],.087,.13,steel)
      if(j%2===0)b.shell.beam([x,39.96,78.93],[x,44,78.93],.086,.092,trim)
    }
    penthouse(b,[-178,-135.88,-93.5][i])
    flats(b,-187.33+42*i,i)
  }
  const rear=b.wall(-67.2,30,-1)
  shops(rear,0,120.13,20,16.14,base,11)
  rear.canopy(1.15,119.7,21.88,3.1,18)
  b.flat(-187.33,-67.2,30,76.45,base)
  b.flat(-193.33,-187.33,45.46,76.45,base)
  const west=b.wall(-193.33,0,0,1)
  shops(west,45.46,79.48,5,18.55,base,3)
  west.canopy(46,78.8,23.87,2.1,6)
  sign(west,69.28,22.17,1.23,.29)
  const below=b.wall(-187.33,0,0,1)
  if(metroD){
    below.pane(30,36.73,8,base,smoke)
    below.pane(44.35,45.46,8,base,smoke)
    below.pane(36.73,44.35,8,10.22,smoke)
    below.pane(36.73,44.35,14.18,base,smoke)
  }else below.pane(30,45.46,8,base,smoke)
  b.wall(0,45.46,-1).panel(187.33,193.33,8,base,steel)
  if(b.detail)for(let k=0;k<3;k++){
    const x=-158.1+42*k
    b.plant(x-1.94,x+1.94,66.94,75.92,base,28.77,steel)
    b.wall(0,75.92).panel(x-1.56,x+1.56,27.56,27.88,pearl,.08,b.lights)
  }
}
