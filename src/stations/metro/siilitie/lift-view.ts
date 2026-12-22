import {Group} from 'three'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import {siiliLiftCar} from './lift.js'
import {siiliWorld,type SiiliLevels} from './survey.js'

type Rect={start:number;end:number;left:number;right:number}
type Level='street'|'hall'
export type SiiliLiftFrame={y:number;doors:Record<Level,number>}
const c=siiliLiftCar
const x0=c.x-.92,x1=c.lowerThreshold,z0=c.z-.86,z1=c.upperThreshold
const shell=.085, doorHeight=2.24
const streetHalf=.53,hallHalf=.475,hallX=c.x-.075
const hole={start:x0,end:x1,left:z0,right:z1}

export function aroundSiiliLift({start:a,end:b,left:p,right:q}:Rect):Rect[]{
  const l=Math.max(a,hole.start),r=Math.min(b,hole.end)
  const v=Math.max(p,hole.left),w=Math.min(q,hole.right)
  if(l>=r||v>=w)return [{start:a,end:b,left:p,right:q}]
  return [[a,l,p,q],[r,b,p,q],[l,r,p,v],[l,r,w,q]].filter(([a,b,c,d])=>a<b&&c<d)
    .map(([start,end,left,right])=>({start,end,left,right}))
}

export const siiliLiftViewFootprint={...hole,streetHalf,hallHalf,hallX} as const

/** Both public thresholds are cut from the same shaft, at different levels. */
export function createSiiliLiftView(levels:SiiliLevels){
  const group=new Group(),cab=new Group(), fixed=new Batch((p)=>p), cleanups:(()=>void)[]=[]
  group.name='Siilitie lift B'
  const [x,,z]=siiliWorld([0,0,0]),[u,,v]=siiliWorld([1,0,0])
  group.position.set(x,0,z)
  group.rotation.y=Math.atan2(z-v,u-x)
  const y0=levels.b,y1=levels.platform, bottom=y0-.23,top=y1+c.ySpan+.23
  const mx=(x0+x1)/2,mz=(z0+z1)/2,dx=x1-x0,dz=z1-z0
  const stone=0x5e6567,back=0x535b5c,steel=0xa3a9a7,jamb=0x555f60
  const xwall=(x:number,y:number,t:number,l:number,r:number,col=stone)=>{
    if(r>l&&t>y)fixed.box(x,y,(l+r)/2,shell,t-y,r-l,col)
  }
  const zwall=(z:number,y:number,t:number,l:number,r:number,col=stone)=>{
    if(r>l&&t>y)fixed.box((l+r)/2,y,z,r-l,t-y,shell,col)
  }
  xwall(x0-shell*.5,bottom,top,z0-shell,z1+shell,back)
  zwall(z0-shell*.5,bottom,top,x0,x1+shell,back)
  xwall(x1+shell*.5,y0+doorHeight,top,z0,z1+shell)
  xwall(x1+shell*.5,bottom,y0,z0,z1+shell)
  xwall(x1+shell*.5,y0,y0+doorHeight,z0,c.z-streetHalf,jamb)
  xwall(x1+shell*.5,y0,y0+doorHeight,c.z+streetHalf,z1+shell,jamb)
  zwall(z1+shell*.5,bottom,y1,x0,x1)
  zwall(z1+shell*.5,y1+doorHeight,top,x0,x1)
  zwall(z1+shell*.5,y1,y1+doorHeight,x0,hallX-hallHalf,jamb)
  zwall(z1+shell*.5,y1,y1+doorHeight,hallX+hallHalf,x1,jamb)
  fixed.box(mx,top,mz,dx+2*shell,.12,dz+2*shell,back)
  // Brushed header and side frames stay OUTSIDE the body clearance.
  for(const s of [-1,1]){
    fixed.box(x1+.073,y0+.023,c.z+s*(streetHalf+.045),.145,2.30,.065,steel)
    fixed.box(hallX+s*(hallHalf+.045),y1+.023,z1+.073,.065,2.30,.145,steel)
  }
  // Front plates are deep enough to conceal the sliding leaves' pockets.
  // Neither pocket reduces the open aperture: its close edge is exactly
  // the measured frame/jamb boundary, outside the foot and body probes.
  for(const s of [-1,1]){
    const a=streetHalf+.012,b=streetHalf*2+.095
    fixed.box(x1+.096,y0+.018,c.z+s*(a+b)/2,.038,doorHeight+.11,b-a,0x828d8c)
    const p=hallHalf+.012,q=hallHalf*2+.095
    fixed.box(hallX+s*(p+q)/2,y1+.018,z1+.096,q-p,doorHeight+.11,.038,0x828d8c)
  }
  for(const side of [-1,1]){
    const u=hallX+side*(hallHalf+.064),v=hallX+side*(hallHalf*2+.09),z=z1+.119
    fixed.quad([u,y1+.017,z],[v,y1+.017,z],[v,y1+doorHeight,z],[u,y1+doorHeight,z],
      [0x6a716c,0x989893,0xd3d5d1,0x929d9c])
    fixed.box(u,y1+.027,z,.022,2.16,.025,steel)
    fixed.box((u+v)/2,y1+.037,z+.013,Math.abs(v-u),.045,.019,jamb)
  }
  fixed.box(x1+.083,y0+doorHeight-.006,c.z,.165,.118,streetHalf*4+.19,steel)
  fixed.box(hallX,y1+doorHeight-.006,z1+.083,hallHalf*4+.19,.118,.165,steel)
  for(const [x,y,z,street] of [[x1+.139,y0,c.z,true],[hallX,y1,z1+.139,false]] as const){
    const sill=(h:number,width:number,depth:number,tint:number)=>
      fixed.box(x,y+h,z,street?depth:width,.021,street?width:depth,tint)
    sill(-.012,street?1.06:hallHalf*2,.124,steel)
    sill(2.205,.87,.111,0xfffadb)
  }
  for(const street of [true,false]){
    const x=street?x1+.14:hallX+.762,z=street?c.z+.764:z1+.14,y=street?y0:y1
    const front=(offset:number,h:number,w:number,rise:number,depth:number,colour:number)=>
      fixed.box(x+(street?offset:0),y+h,z+(street?0:offset),street?depth:w,rise,street?w:depth,colour)
    front(0,.873,.178,.47,.035,jamb)
    front(.02,.895,.155,.418,.012,0xc1c4c0)
    front(.032,1.008,.102,.107,.017,0x1e313a)
    front(.046,1.019,.084,.085,.014,0x8de4c8)
    const p=(u:number,h:number):Point=>[x+(street?.056:u),y+1.061+(street?h:-h),z+(street?-u:.056)]
    fixed.quad(p(-.032,-.018),p(0,.019),p(.032,-.018),p(0,-.006),0x193038)
    front(.033,1.165,.124,.116,.01,0x193848)
    if(street){
      for(const h of [1.181,1.252])front(.042,h,.054,.01,.01,0xdcf8fb)
      for(const side of [-1,1])fixed.box(x+.042,y+1.184,z+side*.022,.011,.078,.01,0xdcf8fb)
    }else front(.042,1.181,.012,.08,.011,0xdcf8fb)
  }
  // Flush moving tray. Its top is the exact same datum used by the carried eye.
  const inside=new Batch((p)=>p)
  inside.box(mx,-.073,mz,dx,.073,dz,0x5f6462)
  inside.box(mx,c.ySpan,mz,dx,.081,dz,0xb5b7ac)
  inside.box(x0+.022,0,mz,.042,c.ySpan,dz,0x8c9391)
  inside.box(mx,0,z0+.021,dx,c.ySpan,.042,0x868f8e)
  const wall=x0+.045
  for(const [a,b,tint] of [[-.923,-.61,0xafafab],[-.61,-.32,0xc0c0b9],[-.32,.16,0xaeb4b6],[.16,.51,0xb6b8b2],[.51,.92,0xb0b4b1]]){
    const p=(u:number,y:number):Point=>[wall,y,mz+u]
    inside.quad(p(a,.1),p(b,.1),p(b,2.37),p(a,2.37),tint,[.37,.5,1.33,.81])
  }
  inside.box(x0+.065,.81,mz,.041,.046,dz-.11,steel)
  inside.box(mx,.81,z0+.064,dx-.11,.046,.048,steel)
  for(const z of [mz-.49,mz+.49]){
    inside.box(mx,c.ySpan-.038,z,dx-.23,.035,.23,0x535960)
    inside.box(mx,c.ySpan-.043,z,dx-.27,.01,.17,0xffefd4)
  }
  for(const u of [.09,.78,1.94,2.38]){
    inside.box(x0+.046,u,mz,.007,.021,dz-.11,0x596668)
    inside.box(mx,u,z0+.045,dx-.1,.021,.009,0x596668)
  }
  inside.box(mx,1.027,z0+.056,dx-.29,1.024,.016,0x445556)
  const mirror=(s:number,y:number):Point=>[mx+s*(dx-.337)/2,y,z0+.079]
  inside.quad(mirror(-1,1.053),mirror(1,1.053),mirror(1,2.024),mirror(-1,2.024),
    [0x768690,0x596567,0xadc2c4,0xc0e2e7])
  for(const d of [-.61,-.32,.16,.51]){
    inside.box(x0+.046,.12,mz+d,.006,2.24,.006,0x5d686a)
  }
  for(const d of [-.5,-.17,.17,.5]){
    inside.box(mx+d,.798,z0+.075,.048,.077,.08,0x576567)
  }
  inside.box(x0+.086,.845,mz,.013,.013,dz-.11,0xf6fff9)
  inside.box(mx,.845,z0+.087,dx-.11,.013,.012,0xf6fff9)
  inside.box(x1-.027,doorHeight,mz,.04,.22,dz,steel)
  inside.box(mx,doorHeight,z1-.027,dx,.22,.04,steel)
  inside.box(x0+.051,.44,mz+.32,.019,1.42,.34,0x697474)
  for(const [l,r] of [[-.16,-.122],[.122,.16]]){
    const p=(offset:number,y:number):Point=>[x0+.067,y,mz+.32+offset]
    inside.quad(p(l,.47),p(r,.47),p(r,1.842),p(l,1.842),0xa7b0b0,[.45,.83,1.51,.64])
  }
  for(const d of [-.126,.126])for(const y of [.498,1.808])inside.box(x0+.073,y,mz+.32+d,.014,.017,.017,0x445556)
  inside.box(x0+.063,.895,mz+.32,.014,.462,.218,0x43555a)
  for(const d of [-1,1]){
    inside.box(x0+.066,.465,mz+.32+d*.154,.017,1.38,.012,0xc8ccc6)
    inside.box(x0+.056,2.044,mz+.545*d,.015,.247,.038,0xfff5dc)
  }
  for(let i=0;i<5;i++)for(let j=0;j<4;j++)inside.box(x0+.062,1.607+j*.027,mz+.257+i*.03,.011,.011,.012,0x252b30)
  inside.box(x0+.064,1.39,mz+.32,.019,.116,.219,0x142a37)
  const indicators=[0,1].map(floor=>{
    const mount=new Group(),digits=new Batch(p=>p)
    const dot=(u:number,y:number,w:number,h:number)=>digits.box(x0+.078,1.416+y,mz+.32+u,.009,h,w,0x79f6dc)
    dot(-.017,0,.009,.061)
    if(!floor){
      dot(.017,0,.009,.061)
      for(const h of [0,.054])dot(0,h,.038,.007)
    }
    cleanups.push(digits.finish(mount))
    cab.add(mount)
    return mount
  })
  for(const y of [.976,1.09,1.204]){
    inside.box(x0+.067,y,mz+.32,.023,.082,.084,0x353c3b)
    inside.box(x0+.086,y+.012,mz+.32,.016,.06,.058,y===.976?0xf9cb66:0xe8eced)
    for(const d of [-.021,0,.021])inside.box(x0+.084,y+.034,mz+.398+d,.01,.008,.008,0xd7d8ca)
    if(y>.98){
      const up=y>1.16?1:-1
      const p=(u:number,h:number):Point=>[x0+.096,y+.039+h*up,mz+.32+u]
      inside.quad(p(-.016,-.009),p(0,.01),p(.016,-.009),p(0,-.004),0x212b3b)
    }else{
      inside.box(x0+.096,y+.031,mz+.32,.004,.018,.024,0x2d3536)
      inside.box(x0+.096,y+.029,mz+.32,.004,.005,.033,0x2d3536)
      inside.box(x0+.096,y+.021,mz+.32,.004,.007,.008,0x2d3536)
    }
  }
  cleanups.push(inside.finish(cab),fixed.finish(group))
  group.add(cab)
  const leaves=([-1,1] as const).map(s=>{
    const street=new Group(),hall=new Group()
    for(const [which,g,half] of [['street',street,streetHalf],['hall',hall,hallHalf]] as const){
      const b=new Batch((p:Point)=>p)
      const streetSide=which==='street'
      const face=(u:number,y:number,d:number):Point=>streetSide?[d,y,u]:[u,y,d]
      const recess=(width:number,y:number,h:number,d:number,tint:number,light:number[])=>{
        const w=width/2
        b.quad(face(-w,y,d),face(w,y,d),face(w,y+h,d),face(-w,y+h,d),tint,light)
      }
      if(streetSide)b.box(0,0,0,.057,doorHeight+.013,half+.01,jamb)
      else b.box(0,0,0,half+.01,doorHeight+.013,.057,jamb)
      recess(half-.018,.04,doorHeight-.07,.031,0xbdc1c2,[.28,.6,1.3,.75])
      recess(half-.15,.485,1.459,.034,0x354549,[.52,.68,1.1,.9])
      recess(half-.178,.499,1.43,.037,0x809699,[.31,.45,.89,1.15])
      recess(half-.18,1.56,.36,.04,0xd3e3ed,[.28,.36,.62,.51])
      cleanups.push(b.finish(g))
      group.add(g)
    }
    const innerStreet=new Group(),innerHall=new Group()
    const low=new Batch((p)=>p),high=new Batch((p)=>p)
    low.box(0,0,0,.033,doorHeight,streetHalf,steel)
    for(const [lo,hi,shade] of [[.06,.83,.44],[.83,1.67,.66],[1.67,2.22,.92]]){
      const a=streetHalf/2-.022,b=hallHalf/2-.021
      const light=[shade,shade+.19,shade+.42,shade+.20]
      low.quad([-.019,lo,-a],[-.019,lo,a],[-.019,hi,a],[-.019,hi,-a],0xb0b9ba,light)
      high.quad([-b,lo,-.019],[b,lo,-.019],[b,hi,-.019],[-b,hi,-.019],0xb0b9ba,light)
    }
    low.box(-.021,.06,-s*.242,.009,doorHeight-.11,.029,jamb)
    high.box(0,0,0,hallHalf,doorHeight,.033,steel)
    high.box(-s*.212,.06,-.021,.029,doorHeight-.11,.009,jamb)
    cleanups.push(low.finish(innerStreet),high.finish(innerHall))
    cab.add(innerStreet,innerHall)
    return {s,street,hall,innerStreet,innerHall}
  })
  function update(p:SiiliLiftFrame){
    const l=p.doors.street,h=p.doors.hall
    if(![p.y,l,h].every(Number.isFinite)||p.y<y0-1e-8||p.y>y1+1e-8||
       l<0||l>1||h<0||h>1||l*h!==0||l>0&&Math.abs(p.y-y0)>1e-6||h>0&&Math.abs(p.y-y1)>1e-6)
      throw Error('Siilitie lift car and gate disagree')
    cab.position.y=p.y
    indicators[0].visible=p.y<(y0+y1)/2
    indicators[1].visible=!indicators[0].visible
    for(const {street,hall,innerStreet,innerHall,s} of leaves){
      // Leafs slide into the side jambs, not out into the public hall.
      street.position.set(x1+.04,y0+.008,c.z+s*(streetHalf*.5+(streetHalf+.055)*l))
      hall.position.set(hallX+s*(hallHalf*.5+(hallHalf+.055)*h),y1+.008,z1+.04)
      innerStreet.position.set(x1-.029,.009,street.position.z)
      innerHall.position.set(hall.position.x,.009,z1-.029)
    }
  }
  update({y:y0,doors:{street:1,hall:0}})
  return {group,cab,update,dispose(){group.removeFromParent();for(const f of cleanups)f();group.clear()}}
}
