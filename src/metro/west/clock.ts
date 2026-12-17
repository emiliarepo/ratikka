import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,type Group} from 'three'
import type {Batch,Point} from '../stations/frame.js'
import type {TicketHall} from '../passage/hall.js'
import type {WestPanels} from './panels.js'

// A ceiling clock at the Itämerenkatu entrance, driven by the same simulated
// Helsinki time as the platform displays. One tiny batch, two hands; no DOM
// or texture updates and no per-frame allocation.
export function harbourClock(hall:TicketHall,plain:Batch,skin:WestPanels,world:(p:Point)=>Point,group:Group){
  const s=hall.start+3.77,z=1.38,h=hall.ceiling-.34
  const p=(angle:number,r:number,d=0):Point=>[s+d,h+r*Math.cos(angle),z+r*Math.sin(angle)]
  const count=60
  for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count,b=2*Math.PI*(i+1)/count
    plain.quad(p(a,0),p(a,.216),p(b,.216),p(b,0),0xfdfcf5)
    plain.quad(p(a,.216),p(a,.24),p(b,.24),p(b,.216),0xb8b8b2)
    plain.quad(p(a,.24),p(a,.24,.093),p(b,.24,.093),p(b,.24),0x6e7275)
    plain.quad(p(a,0,.093),p(a,.24,.093),p(b,.24,.093),p(b,0,.093),0x414347)
    const r=i%5?.187:.154
    plain.quad(p(a,r,-.006),p(a,.203,-.006),p(a+.043,.203,-.006),p(a+.043,r,-.006),0x2d3034)
  }
  plain.box(s+.043,h+.22,z,.047,.12,.064,0xb8b8b2)
  const x=hall.end-3.52
  plain.box(x,2.52,1.14,.093,.414,1.658,0x263336)
  skin.panel('board',[x-.05,2.56,.36],[x-.05,2.56,1.92],[x-.05,2.897,1.92],[x-.05,2.897,.36])
  skin.panel('board',[x+.05,2.56,1.92],[x+.05,2.56,.36],[x+.05,2.897,.36],[x+.05,2.897,1.92])
  for(const u of [.52,1.76])plain.box(x,2.933,u,.032,hall.ceiling-2.933,.034,0x636462)
  const geo=new BufferGeometry()
  const pos=new Float32BufferAttribute(new Float32Array(24),3)
  geo.setAttribute('position',pos)
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
  const mat=new MeshBasicMaterial({color:0x252327,fog:false,side:DoubleSide})
  const hands=new Mesh(geo,mat)
  group.add(hands)
  let minute=-1
  function hand(index:number,angle:number,length:number,width:number){
    const c=Math.cos(angle),d=Math.sin(angle)
    for(let i=0;i<4;i++){
      const along=i<2?-.032:length,side=i===1||i===2?width:-width
      const u=world([s-.012-index*.001,h+c*along-d*side,z+d*along+c*side])
      pos.setXYZ(index+i,...u)
    }
  }
  return {
    update(clock:number){
      const m=Math.floor(clock/60)
      if(m===minute)return
      minute=m
      hand(0,m*Math.PI/360,.13,.013)
      hand(4,m*Math.PI/30,.17,.008)
      pos.needsUpdate=true
      geo.computeBoundingSphere()
    },
    dispose(){hands.removeFromParent();geo.dispose();mat.dispose()}
  }
}
