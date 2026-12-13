import * as T from 'three'
import {Batch,group,xyz,paint,porcelain,lerp3} from './mesh.js'
import {clamp,clock,mix} from '../core/route.js'
import {platformHeight,offset} from '../core/spatial.js'
import {createStop} from '../stops/index.js'

const iron=0x323535, wire=0x393d3b, pole=0x546365, collar=0x87908c
const glow=0xffe6ba
const routeLamps=paint({emissive:0xffe0b0,emissiveIntensity:0})
const wireFinish=paint()
const sleeper=paint()
const platform=paint()
const railFinish=porcelain()

// The 1,000 mm gauge is between the inside running faces. The inset flangeway
// and its inner check lip are separate from the reflective head.
function pair(batch,a,b,detailed=true){
  for(const s of [-1,1]){
    const f=(l,r,y,c,h=y)=>batch.stripe(a,b,s*l,s*r,y,c,h)
    if(detailed){
      f(.413,.468,-.013,0x64564c)
      f(.468,.5,-.011,0x211d1e)
      f(.5,.51,-.008,0x7e736d,.001)
      f(.51,.559,.001,0xb7bdbe)
      f(.559,.567,.001,0x8c9393,-.008)
      f(.567,.612,-.011,0x473e38)
      f(.413,.413,-.014,0x5e4d44,-.086)
      f(.612,.612,-.086,0x5b4b42,-.011)
    }else{
      f(.43,.612,-.012,0x443c38)
      f(.494,.566,.001,0xa6a7a4)
    }
  }
}

function tangent(list,i){
  const [x,y,z]=list[i],prev=list[Math.max(0,i-1)],next=list[Math.min(i+1,list.length-1)]
  const d=Math.hypot(next[0]-prev[0],next[2]-prev[2])||1
  return {x,y,z,tx:(next[0]-prev[0])/d,tz:(next[2]-prev[2])/d}
}
export function sideRails(tile,level){
  if(level>1||!tile.rails.length)return null
  const mesh=new Batch()
  for(const [id,pts] of tile.rails){
    let a=tangent(pts,0)
    for(let i=1;i<pts.length;i++){
      const b=tangent(pts,i)
      pair(mesh,a,b,false)
      a=b
    }
  }
  return mesh.mesh(railFinish,'junctions')
}

function platformMesh(d){
  const m=new Batch(),n=d.points.length-1,L=d.end-d.start
  for(let i=0;i<n;++i){
    const a=d.points[i],b=d.points[i+1]
    const ya=platformHeight(i*L/n,L),yb=platformHeight((i+1)*L/n,L)
    const p=(pt,r,dy)=>offset(pt,(1.35+r)*d.side,dy)
    const band=(l,r,y0,y1,c)=>m.quad(p(a,l,ya+y0),p(a,r,ya+y1),p(b,r,yb+y1),p(b,l,yb+y0),c)
    const side=(r,c)=>m.quad(p(a,r,ya),p(b,r,yb),p(b,r,-.22),p(a,r,-.22),c)
    side(0,0x928780)
    side(d.width,0x827a73)
    band(0,.033,-.027,0,0xcac8c2)
    band(.033,.21,0,0,i%3?0xe0dcd2:0xd9d5cf)
    band(.21,.231,0,0,0x756d62)
    band(.231,.52,0,0,0xd1c4a4)
    band(.52,.56,0,0,0xb2aba0)
    band(.56,d.width-.106,0,0,i%3?0xb5afa5:0xb8b3a8)
    band(d.width-.106,d.width,0,-.013,0xd2cfc4)
    const mark=(a,h)=>{
      m.quad(p(a,.04,h+.002),p(a,d.width-.06,h+.002),
        p(a,d.width-.06,h+.002).map((v,j)=>v+.012*(j===0?a[3]:j===2?a[4]:0)),
        p(a,.04,h+.002).map((v,j)=>v+.012*(j===0?a[3]:j===2?a[4]:0)),0x817d76)
    }
    mark(a,ya)
    if(i>1&&i<n-2){
      for(const r of [.273,.34,.407,.474])band(r,r+.019,.006,.006,0xe2d7b8)
    }
  }
  return m.mesh(platform,'island '+d.name)
}

// Catenary poles are shared at the median where the measured track spacing
// allows it. Across narrow central streets the low wire is carried by spans.
function nearestLine(route){
  const grid=new Map()
  const key=(x,z)=>Math.floor(x/16)+Math.floor(z/16)*8192
  for(let i=0;i<route.points.length;i+=3){
    const [x,,z]=route.points[i],k=key(x,z)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(i)
  }
  return p=>{
    const k=key(p.x,p.z)
    let best=23*23,at=-1
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const q=grid.get(k+a+8192*b)
      if(!q)continue
      for(const i of q){
        const [x,,z]=route.points[i],d=(x-p.x)**2+(z-p.z)**2
        if(d<best){best=d;at=i}
      }
    }
    if(at<0)return null
    return route.nearest(p.x,p.z,(at-6)*route.step,(at+6)*route.step)
  }
}
function supportingPole(m,lamp,p,dx,span,armature){
  const urban=armature==='street'
  const h=urban?7.46:9.66
  m.post(xyz(p,dx,-.14),.143,h+.14,pole,.077,10)
  m.post(xyz(p,dx,-.056),.18,.39,iron,.164)
  m.post(xyz(p,dx,.325),.169,.05,collar)
  for(const y of [5.92,6.34,6.69,h-.21])m.post(xyz(p,dx,y),.116,.074,collar)
  if(urban)return
  const reach=clamp(span*.5+.76,2.1,4.7)
  const left=dx-reach,right=dx+reach
  m.beam(xyz(p,left,6.32),xyz(p,right,6.32),.077,.091,pole)
  for(const s of [-1,1]){
    const r=dx+s*(reach-.12)
    m.beam(xyz(p,dx,7.36),xyz(p,r,6.32),.043,.044,collar)
    m.post(xyz(p,dx+s*(reach-.64),5.58),.034,.72,pole)
    m.beam(xyz(p,dx,h-.37),xyz(p,dx+s*2.11,h+.05),.091,.10,pole)
    m.axis(p,dx+s*2.19,h+.034,0,.98,.134,.356,iron)
    lamp.axis(p,dx+s*2.19,h-.036,0,.793,.02,.271,glow)
  }
}

export function createTrack(routes,paths,schedule){
  const railLayer=group('rails'),wireLayer=group('overhead'),stops=group('platforms')
  const blocks=[],furniture=[]
  const fwd=routes['12-0'],other=routes['12-1']
  const nearest=nearestLine(other)
  const reverseNearest=nearestLine(fwd)
  function block(mesh,layer,p,range){
    if(!mesh)return
    layer.add(mesh)
    blocks.push({mesh,x:p.x,z:p.z,range})
  }
  for(const route of [fwd,other]){
    const outbound=route===fwd
    const n=route.points.length-1
    for(let start=0;start<n;start+=185){
      const end=Math.min(n,start+185),steel=new Batch(),lines=new Batch()
      const mid=route.pose((start+end)*.5*route.step)
      let a=route.pose(start*route.step)
      for(let j=start+1;j<=end;++j){
        const b=route.pose(j*route.step)
        if(outbound || (reverseNearest(a)?.distance??2)>.15)pair(steel,a,b)
        a=b
      }
      const step=5
      for(let j=start;j<end;j+=step){
        const k=Math.min(end,j+step)
        const a=route.pose(j*route.step),b=route.pose(k*route.step)
        if(!outbound && (reverseNearest(a)?.distance??2)<.15)continue
        const wave=i=>Math.sin(i*.085)*.135
        lines.wire(xyz(a,wave(j),5.5),xyz(b,wave(k),5.5),.016,wire)
        if(!outbound?j<4900:j>1590){
          const sag=i=>.39+.32*Math.cos(i/37*Math.PI*2)*.5
          lines.wire(xyz(a,wave(j),5.5+sag(j)),xyz(b,wave(k),5.5+sag(k)),.012,iron)
          if(j%10===0)lines.wire(xyz(a,wave(j),5.5),xyz(a,wave(j)+.001,5.5+sag(j)),.008,pole)
        }
      }
      block(steel.mesh(railFinish,'railhead '+route.key),railLayer,mid,473)
      block(lines.mesh(wireFinish,'contact wire'),wireLayer,mid,472)
    }
  }
  const rods=[],poleMap=[]
  let start=0
  while(start<fwd.length){
    const end=Math.min(fwd.length,start+285)
    const m=new Batch(),lamps=new Batch(),mid=fwd.pose(.5*(start+end))
    for(let s=Math.floor(start/35)*35+17.5;s<end;s+=35){
      if(s<start)continue
      const p=fwd.pose(s),b=nearest(p)
      const dx=b?-(b.x-p.x)*p.tz+(b.z-p.z)*p.tx:0
      const width=b?.distance??0
      const span=fwd.bridgeAt(s)
      const running=s>=1150&&width>=3.33&&width<7.36
      if(running||span&&span.kind!=='granite'&&width>3.1&&width<8){
        supportingPole(m,lamps,p,dx/2,Math.abs(dx),'median')
        poleMap.push(xyz(p,dx/2))
      }else if(span&&span.kind==='granite'){
        for(const lateral of [-8.65,5.85]){
          supportingPole(m,lamps,p,lateral,0,'street')
          poleMap.push(xyz(p,lateral))
        }
        m.wire(xyz(p,-8.65,6.64),xyz(p,5.85,6.64),.018,collar)
        m.wire(xyz(p,0,6.64),xyz(p,.001,5.5),.016,iron)
      }else{
        const l=width>1&&width<14?Math.min(dx-5.8,-6.8):-9
        const r=width>1&&width<14?Math.max(dx+5.8,6.8):9
        const cross=s<1530
        if(cross){
          // Façade-to-façade suspension across the older streets.
          m.wire(xyz(p,-24,8.05),xyz(p,0,6.19),.018,iron)
          m.wire(xyz(p,0,6.19),xyz(p,24,8.05),.018,iron)
        }else{
          const lateral=s/35%2<1?l:r
          supportingPole(m,lamps,p,lateral,0,'street')
          poleMap.push(xyz(p,lateral))
          m.beam(xyz(p,lateral,6.26),xyz(p,0,6.17),.058,.061,collar)
          m.wire(xyz(p,lateral,7.24),xyz(p,0,6.17),.024,pole)
        }
        m.wire(xyz(p,.001,6.23),xyz(p,0,5.5),.017,iron)
        if(width>2&&width<12&&cross)m.wire(xyz(p,dx,6.19+Math.abs(dx)*.0775),xyz(p,dx+.001,5.5),.019,iron)
      }
    }
    block(m.mesh(wireFinish,'traction poles',true),wireLayer,mid,735)
    block(lamps.mesh(routeLamps,'pole lights'),wireLayer,mid,580)
    start=end
  }

  for(const d of paths.platforms){
    const r=routes[d.track],p=r.pose(d.s)
    const index=r.stops.findIndex(k=>k.code===d.code)
    const stop=r.stops[index]
    const base=platformMesh(d)
    block(base,stops,p,550)
    const origin=r.pose(d.s,d.side*1.35)
    const target=r.destination
    const fixture=createStop({
      name:d.name,nameSV:stop.name_sv,code:d.code,platform:stop.platform,side:d.side,
      width:d.width,line:'12',destination:target,destinationSV:r.destinationSV
    })
    fixture.group.position.set(origin.x,origin.y+.27,origin.z)
    fixture.group.rotation.y+=-origin.bearing
    stops.add(fixture.group)
    fixture.group.visible=false
    furniture.push({fixture,p,d,index,stop,target,displayed:-1})
  }
  function update(camera,ctx){
    const {x,z}=camera.position
    for(const b of blocks)b.mesh.visible=(b.x-x)**2+(b.z-z)**2<b.range*b.range
    routeLamps.emissiveIntensity=ctx.night*2.5
    for(const {fixture,p,d,index,target} of furniture){
      const visible=(p.x-x)**2+(p.z-z)**2<253*253
      fixture.group.visible=visible
      if(!visible)continue
      const localTime=ctx.clock??ctx.time
      const departures=schedule.next(d.track,index,localTime).map(r=>({line:'12',destination:target,minutes:r.minutes}))
      fixture.update({time:localTime,night:ctx.night,departures,clock:clock(localTime)})
    }
  }
  return {railLayer,wireLayer,stops,blocks,furniture,poleMap,update}
}
