import {lerp3,type Point} from '../../../render/mesh.js'
import {type Face,type Workshop,clay,sienna,zinc,iron,plaster,honey,granite} from './craft.js'

type Section = [Point,Point,Point]

// Courses run parallel to the ridge. A separate narrow lip gives the
// street-facing clay roofs a serrated profile without individual tiles.
function slope(w:Workshop,a:Point,b:Point,c:Point,d:Point,edge=1){
  const n=Math.max(3,Math.round(Math.hypot(a[1]-c[1],a[2]-c[2],a[0]-c[0])/.32))
  const tones=[0x944c35,0x904631,0x874432,0x9a5039,0x904933]
  for(let i=0;i<n;i++){
    const l=lerp3(a,c,i/n),r=lerp3(b,d,i/n)
    const p=lerp3(a,c,(i+1)/n),q=lerp3(b,d,(i+1)/n)
    const x:Point=[l[0],l[1]+.045,l[2]],y:Point=[r[0],r[1]+.045,r[2]]
    w.stone.quad(l,r,y,x,0x5b342b)
    w.stone.quad(x,y,q,p,tones[Math.floor(w.rand()*5)])
  }
  b=lerp3(a,b,edge)
  w.stone.beam(a,b,.19,.18,iron)
  const l:Point=[a[0],a[1]-.12,a[2]],r:Point=[b[0],b[1]-.12,b[2]]
  w.stone.beam(l,r,.155,.095,zinc)
}

function span(w:Workshop,a:Section,b:Section,edge=1){
  slope(w,a[0],b[0],a[1],b[1],edge)
  slope(w,a[2],b[2],a[1],b[1])
  w.stone.beam(a[1],b[1],.21,.2,clay)
}
function end(w:Workshop,[l,r,h]:Section){
  w.tri(l,r,h,plaster)
  for(const a of [l,h])w.stone.beam(a,r,.18,.19,zinc)
}

function dormer(f:Face,u:number,width:number,y:number,d:number,peak:boolean){
  const a=f.sub(u-width/2,u+width/2,d),w=f.w
  const h=peak?.29:.84,b=y+h
  a.panel(width/2,width,y,b,0,iron)
  if(peak){
    const l=a.p(0,b),r=a.p(width,b),t=a.p(width/2,b+1.23)
    w.tri(l,r,t,0x748584,w.rooms)
    for(const p of [l,r]){
      a.bar(p,t,.105,iron)
      w.stone.quad(p,t,a.p(width/2,b+1.23,-1.7),[p[0]+a.dz*1.7,b,p[2]-a.dx*1.7],clay)
    }
    a.panel(width/2,.055,b,b+1.2,.03,zinc)
    a.panel(width/2,width*.64,b+.33,b+.39,.03,zinc)
  }else{
    a.window(width/2,y+.08,width-.25,h-.16,Math.round(width/.46),false)
    w.stone.quad(a.p(-.12,b,.14),a.p(width+.12,b,.14),a.p(width+.12,b+1.1,-1.95),a.p(-.12,b+1.1,-1.95),clay)
    a.finish(b-.06,b+.05,.14,zinc)
  }
  for(const x of [0,width])w.stone.quad(a.p(x,y),a.p(x,b),a.p(x,b,-1.9),a.p(x,y,-1.9),zinc)
}

export function roofs(w:Workshop,north:Face,west:Face){
  const gable:Section=[[-251.933,18.74,1330.127],[-250.65,24.67,1335.23],[-249.389,18.74,1340.264]]
  const cross:Section=[[-248.897,18.74,1327.658],[-247.55,24.66,1334.7],[-246.139,18.74,1339.491]]
  const t:Section=[[-224.512,18.74,1324.991],[-223.87,23.58,1331.55],[-223.705,18.74,1335.897]]
  span(w,gable,cross);span(w,cross,t,.6)
  end(w,gable);end(w,t)
  // Two cut-back corners return to the higher street pitch.
  w.tri(gable[0],cross[0],[-248.812,18.74,1329.309],plaster)
  const front:Section=[[-234.136,18.74,1325.617],[-229.34,25.19,1325.305],t[0]]
  const inner:Section=[[-233.05,18.74,1336.38],[-228.18,25.07,1335.98],t[2]]
  span(w,front,inner);end(w,front);end(w,inner)
  const garden:Section=[[-241.095,18.74,1364.357],[-235.87,23.98,1363.11],[-230.705,18.74,1361.884]]
  const elbow:Section=[[-246.139,18.74,1339.491],[-242.75,24.65,1333.95],[-237.035,18.74,1337.282]]
  const mid:Section=[[-243.594,18.74,1350.599],[-238.75,23.98,1350.94],[-229.008,18.74,1348.161]]
  const tail:Section=[[-242.203,18.74,1356.537],[-237.45,23.99,1356.43],[-231.785,18.74,1357.1]]
  span(w,elbow,mid);span(w,mid,tail);span(w,tail,garden)
  end(w,garden)
  // The inward roof folds around the yard stair.
  for(const [a,b,c] of [
    [elbow[2],[-236.421,18.74,1339.961],mid[2]],
    [[-236.421,18.74,1339.961],[-234.982,18.74,1339.579],mid[2]],
    [[-234.982,18.74,1339.579],[-234.087,18.74,1342.95],mid[2]],
    [mid[2],[-227.596,18.74,1354.192],tail[2]],
    [[-227.596,18.74,1354.192],[-230.438,18.74,1354.793],tail[2]]
  ] as [Point,Point,Point][])w.tri(a,b,c,clay)
  dormer(north,7.1,1.56,20.05,-1.35,true)
  dormer(north,9.25,1.56,20.05,-1.35,true)
  dormer(north,11.4,1.56,20.05,-1.35,true)
  dormer(north,13.4,1.86,20.07,-1.38,false)
  dormer(west,8.35,11.55,20.42,-1.39,false)
  for(const [x,z,width,top] of [[-244.67,1333.92,.88,25.84],[-231.73,1332.03,3.8,25.52],[-241.86,1340.73,1.25,25.78],[-237.64,1358.11,1.17,25.67]]){
    const f=w.face([x,z],[x+.97,z-.23])
    f.box(0,width,21.5,top,-.43,.43,granite)
    f.box(0,width+.1,top-.41,top-.34,-.48,.48,zinc)
    f.box(0,width+.12,top,top+.11,-.49,.49,iron)
  }
}

export function cone(w:Workshop,x:number,z:number,r:number,y:number,top:number,spire=false){
  const n=20
  const p=(a:number,s:number,h:number):Point=>[x+Math.sin(a*Math.PI*2/n)*s,h,z+Math.cos(a*Math.PI*2/n)*s]
  const rings=spire?10:7
  for(let j=0;j<rings;j++){
    const a=1-j/rings,b=1-(j+1)/rings,lo=top-(top-y)*a,hi=top-(top-y)*b
    for(let i=0;i<n;i++){
      const left=p(i,a*r+.04,lo),right=p(i+1,a*r+.04,lo)
      const ink=spire?(j%2?clay:sienna):(j%2?0x603c30:0x684135)
      if(!b)w.tri(left,right,[x,top,z],ink)
      else w.stone.quad(left,right,p(i+1,b*r+.04,hi),p(i,b*r+.04,hi),ink)
    }
  }
  for(let i=0;i<n;i++)w.tri([x,y,z],p(i,r+.04,y),p(i+1,r+.04,y),iron)
  if(spire){
    w.stone.post([x,top-.68,z],.41,.84,0x5e9487,.05,12)
    w.stone.post([x,top,z],.056,.86,iron,.025)
    for(let i=0;i<8;i++)w.tri([x,top+.86,z],p(i*2.5,.025,top+.86),p((i+1)*2.5,.025,top+.86),iron)
  }
}

export function shed(f:Face,u:number,width:number,y:number,depth:number,rise:number){
  const w=f.w,a=f.p(u-width/2,y,depth),b=f.p(u+width/2,y,depth)
  const c=f.p(u-width*.38,y+rise,-.04),d=f.p(u+width*.38,y+rise,-.04)
  slope(w,a,b,c,d)
  w.tri(a,c,f.p(u-width/2,y,-.04),honey)
  w.tri(b,d,f.p(u+width/2,y,-.04),honey)
}
