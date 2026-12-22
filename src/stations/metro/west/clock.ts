import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,type Group} from 'three'
import type {Batch,Point} from '../../parts/platforms/frame.js'

export function suspendedClock([s,h,z]:Point,plain:Batch,world:(p:Point)=>Point,group:Group){
  const p=(angle:number,r:number,d=0):Point=>[s+d,h+r*Math.cos(angle),z+r*Math.sin(angle)]
  const count=60
  for(let i=0;i<count;i++){
    const a=2*Math.PI*i/count,b=2*Math.PI*(i+1)/count
    plain.quad(p(a,0),p(a,.216),p(b,.216),p(b,0),0xfdfcf5)
    plain.quad(p(a,.216),p(a,.24),p(b,.24),p(b,.216),0xb8b8b2)
    plain.quad(p(a,.24),p(a,.24,.093),p(b,.24,.093),p(b,.24),0x6e7275)
    plain.quad(p(a,0,.093),p(a,.216,.093),p(b,.216,.093),p(b,0,.093),0xfdfcf5)
    plain.quad(p(a,.216,.093),p(a,.24,.093),p(b,.24,.093),p(b,.216,.093),0xb8b8b2)
    const r=i%5?.187:.154
    for(const d of [-.006,.099])plain.quad(p(a,r,d),p(a,.203,d),p(a+.043,.203,d),p(a+.043,r,d),0x2d3034)
  }
  plain.box(s+.043,h+.22,z,.047,.12,.064,0xb8b8b2)
  const geo=new BufferGeometry()
  const pos=new Float32BufferAttribute(new Float32Array(48),3)
  geo.setAttribute('position',pos)
  geo.setIndex([0,4,8,12].flatMap(i=>[i,i+1,i+2,i,i+2,i+3]))
  const mat=new MeshBasicMaterial({color:0x252327,fog:false,side:DoubleSide})
  const hands=new Mesh(geo,mat)
  group.add(hands)
  let minute=-1
  function hand(index:number,angle:number,length:number,width:number){
    const c=Math.cos(angle),d=Math.sin(angle)
    for(let i=0;i<4;i++){
      const along=i<2?-.032:length,side=i===1||i===2?width:-width
      const y=h+c*along-d*side,offset=d*along+c*side
      pos.setXYZ(index+i,...world([s-.012-index*.001,y,z+offset]))
      pos.setXYZ(index+i+8,...world([s+.105+index*.001,y,z-offset]))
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
