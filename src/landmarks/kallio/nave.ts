import {ash,cap,cu,dark,joint,pi,seam,sides,trim,type Face,type Stonework} from './masonry.js'

// Fill the bay around the curved opening without putting a panel across its recess.
function portal(f:Face,w:number,b:number,t:number,y:number,r:number,door=true){
  const outside=r+(door?.62:.23)
  for(const s of sides)f.wall(s*(w/4+outside/2),b,t,w/2-outside)
  f.wall(0,y+outside,t,2*outside)
  const at=(i:number,top:boolean)=>f.point(Math.cos(pi*i/16)*outside,
    y+(top?1:Math.sin(pi*i/16))*outside,0)
  for(let i=0;i<16;i++)
    f.kit.stone.quad(at(i,false),at(i+1,false),at(i+1,true),at(i,true),ash)
  f.opening(0,b,y,r,door)
}

function westAndEast(m:Stonework,s:number){
  const f=m.face(9.25*s,-29.47,s*pi/2)
  f.wall(0,37.42,39.97,29.52)
  f.box(0,39.96,0,29.57,.24,.52,trim)
  for(let i=-3;i<=3;i++){
    const bay=f.offset(i*4.2,0)
    portal(bay,4.2,40.12,48.02,43.89,1.22,false)
    for(const j of [-1,0,1])bay.panel(j,47.55,.069,.57,.79,dark)
    for(const j of [-1,1]){
      bay.box(j*1.96,43.6,.063,.24,7.18,.4,0xbab2a7)
      bay.box(j*1.96,46.13,.14,.33,.31,.44,trim)
    }
  }
  for(const u of [-14.45,-6.3,6.3,14.45]){
    f.box(u,44.47,.15,.65,9.3,.65,trim)
    f.box(u,48.82,.14,.82,.39,.85,0xab9e91)
    f.box(u,48.93,.14,.85,.115,.88,cu)
  }
  f.box(0,48.25,.04,29.65,.45,.37,trim)
  f.box(0,48.59,.05,29.66,.25,.6,seam)
  const roof=(u:number,h:number,d:number)=>f.point(u,h,d)
  m.stone.quad(roof(-14.69,48.66,.24),roof(14.69,48.66,.24),roof(14.69,56.1,-9.25),roof(-14.69,56.1,-9.25),cu)
  for(let j=-20;j<=20;j++)m.stone.wire(roof(j*.71,48.7,.26),roof(j*.71,56.15,-9.25),.031,seam)
  // Low aisle, separate from the clerestory and its steep copper roof.
  const aisle=f.offset(0,4.65)
  aisle.wall(0,29.55,37.45,29.47)
  aisle.box(0,37.73,.02,29.5,.57,.28,trim)
  for(let k=-13;k<=13;k++)aisle.panel(k,37.68,.17,.51,.4,joint)
  aisle.box(0,38.09,.03,29.52,.23,.36,seam)
  const top=(u:number)=>aisle.point(u,39.94,-4.65)
  const base=(u:number)=>aisle.point(u,38.18,.13)
  m.stone.quad(base(-14.7),base(14.7),top(14.7),top(-14.7),cu)
  for(let i=-17;i<=17;i++)m.stone.wire(base(i*.83),top(i*.83),.028,seam)
  const side=m.face(14*s,-39.09,s*pi/2)
  side.box(0,34.49,.182,8.52,10.06,.53,joint)
  const arch=side.offset(0,.96)
  portal(arch,8.56,30.23,39.39,32.89,1.3)
  arch.box(0,39.42,-2.62,8.69,.2,5.88,cu)
  arch.box(0,39.04,.073,8.63,.66,.35,trim)
  for(const k of sides)arch.box(k*4.24,34.68,-2.6,.26,9.28,5.3,ash)
  // Entry threshold.
  arch.box(0,30.02,.53,4.42,.44,1.88,trim)
  arch.box(0,30.13,1.5,4.6,.1,.32,0xad9d90)
  const apse=m.face(10.73*s,-2.61)
  apse.wall(0,29.56,41.54,9.62)
  apse.box(0,41.67,-4.91,9.63,.22,10.42,cu)
  apse.box(0,39.44,.05,9.7,.41,.42,trim)
  for(let j=-1;j<=1;j++){
    const u=j*1.72
    for(const h of [30.61,35.04]){
      apse.box(u,h+1.55,.06,1.51,3.21,.17,dark)
      apse.grid(u,h,h+3.1,1.31,.16)
      apse.box(u,h,.15,1.59,.15,.46,trim)
    }
  }
  // Square chapel pavilions with pale crossbands, stepped corners and slit windows.
  const centre=m.face(s*19.86,-8.89)
  centre.box(0,35.38,0,8.45,12.58,12.85,ash)
  centre.box(0,41.68,0,8.82,.23,13.07,seam)
  for(const dir of [0,s*pi/2,pi]){
    const wide=dir!==0&&dir!==pi
    const a=centre.offset(0,0,dir).offset(0,wide?4.4:6.62)
    const w=wide?13.27:8.82
    a.wall(0,29.6,42.38,w)
    a.box(0,34.82,0,w,.91,.32,trim)
    a.box(0,42.39,-.06,w+.16,.17,.42,0xaaa095)
    for(const sign of sides){
      const u=sign*(w/2-.6)
      a.box(u,36.29,.032,1.15,12.46,.22,ash)
      a.box(u,41.69,.164,.53,.63,.18,trim)
      a.box(u,42.58,0,1.26,.26,.49,0xa69b90)
    }
    for(const j of [-1,0,1]){
      const u=j*1.71
      for(const h of [30.64,35.28]){
        a.box(u,h+1.17,.06,1.51,2.52,.14,0x413837)
        a.grid(u,h,h+2.31,1.18,.146)
        a.box(u,h-.05,.14,1.48,.15,.49,trim)
        for(const sign of sides)a.box(u+sign*.725,h+1.21,.18,.16,2.53,.39,0xaba194)
      }
    }
    if(wide)for(const sign of sides){
      a.box(sign*3.13,36,.14,.14,11.38,.19,seam)
      a.box(sign*4.78,31.28,.16,.9,2.34,.14,0x583a2a)
      a.box(sign*4.78,32.63,.17,.31,.22,.21,dark)
    }
  }
  const rear=m.face(s*10.47,-44.1,pi)
  rear.wall(0,29.71,39.33,6.94)
  for(const j of [-1,0,1])rear.grid(j*1.56,31.62,34.86,1.04,.097)
  rear.box(0,39.38,-.4,7.06,.2,1.44,cu)
}

export function nave(m:Stonework){
  const body=m.face()
  body.box(0,38.79,-29.34,17.41,18.85,28.93,joint)
  body.box(0,33.23,-29.37,27.56,8.54,28.89,ash)
  body.box(0,34.69,-8.89,31.1,11.85,12.21,ash)
  body.box(0,56.09,-29.43,.37,.31,29.61,cap)
  for(const z of [-23.64,-41.43]){
    body.box(0,56.04,z,1.59,2.05,1.33,seam)
    body.box(0,57.02,z,1.85,.21,1.6,cu)
  }
  for(const s of sides)westAndEast(m,s)
  for(const dir of [0,pi]){
    const g=m.face(0,dir?-44.27:-14.68,dir)
    m.stone.quad(g.point(-9.28,48.49,0),g.point(9.28,48.49,0),g.point(.05,56.1,0),g.point(-.05,56.1,0),ash)
    for(const s of sides)m.stone.beam(g.point(9.25*s,48.55,0),g.point(0,56.11,0),.35,.27,trim)
    if(!dir)g.wall(0,39,48.52,18.52)
    else for(let j=0;j<14;j++){
      const w=17.64*(1-(j+.5)/14)
      g.wall(0,48.53+j*.525,49.05+j*.525,w,.011)
    }
  }
  const f=m.face(0,-44.27,pi)
  f.wall(0,45.21,48.52,18.55)
  for(const s of sides){
    f.wall(s*7.14,38.89,48.55,4.24)
    f.box(s*9.02,44.11,-.26,.6,10.02,1.01,trim)
    f.box(s*7.18,48.55,-.37,4.39,.21,1.01,cu)
    f.box(s*7.3,33.23,1.35,4.85,7.37,2.87,ash)
    f.wall(s*7.3,29.7,36.73,4.85,2.791)
    f.box(s*7.3,36.89,1.4,5,.21,3.04,cu)
    for(const u of [6.25,7.74])f.grid(s*u,31.87,34.34,.97,2.825)
    for(const u of [3.47,6.25,7.74])f.panel(s*u,36.35,2.87,.6,.35,joint)
    m.stone.post(f.point(s*9.42,29.9,.61),2.21,6.89,ash,2.21,24)
    m.stone.post(f.point(s*9.42,36.77,.61),2.25,.24,cu,2.25,24)
    m.stone.post(f.point(s*9.42,36.99,.61),2.25,.04,cu,0,24)
    for(let j=-3;j<=3;j++){
      const turret=f.offset(s*9.42,.61,j*pi/8).offset(0,2.22)
      turret.wall(0,29.82,36.73,.91)
      turret.panel(0,36.23,.061,.55,.37,joint)
    }
    f.box(s*4.9,34.51,3.12,.44,9.34,6.31,ash)
  }
  for(let j=-2;j<=2;j++){
    f.grid(j*1.74,39.46,45.21,1.67,-.22)
    f.panel(j*1.74,45.86,.08,1.57,1.13,0xa19a92)
  }
  for(let j=0;j<=5;j++){
    const u=(j-2.5)*1.74
    f.box(u,43.11,0,.49,7.61,.91,trim)
    f.box(u,46.71,.14,.63,.46,.91,0xada395)
    for(let i=-1;i<=1;i++)f.box(u+i*.15,46.4,.51,.075,.53,.17,0x91857a)
  }
  const porch=f.offset(0,6.28)
  porch.box(0,34.32,-3.45,9.93,9.17,5.89,joint)
  porch.box(0,39.29,-3.1,10.43,.24,6.78,cu)
  porch.box(0,38.72,.035,10.34,.89,.49,trim)
  porch.box(0,29.82,-.06,10.24,1.09,.47,0x90887f)
  for(const s of sides){
    const cheek=porch.offset(5.134*s,-3.22,s*pi/2)
    cheek.wall(0,29.76,38.39,6.37)
    cheek.box(0,38.74,.01,6.53,.81,.21,trim)
  }
  portal(porch,10.22,30.38,38.34,33.49,1.97)
  for(const s of sides){
    porch.box(s*3.84,31.02,.08,2.6,1.45,.42,trim)
    for(let j=0;j<3;j++)porch.panel(s*3.84,30.36+.45*j,.3,2.6,.029,joint)
  }
}
