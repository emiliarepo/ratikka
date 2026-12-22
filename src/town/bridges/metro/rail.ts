import {Batch,xyz,lerp3,type LinePose} from '../../../render/mesh.js'

const stone=0x605e5a,iron=0x414c50,rust=0x825640,crown=0xbec1bc
const bevel=0x8c8a83,limestone=0xbcb8af,concrete=0xa7a49b

export function rail(m:Batch,fine:Batch,a:LinePose,b:LinePose,sign:number,bed:'bridge'|'cut'|'bank',at:number,length:number){
  const bridge=bed==='bridge'
  m.stripe(a,b,-1.42,1.42,-.14,stone)
  for(const side of [-1,1]){
    m.stripe(a,b,side*1.42,side*(bridge?1.57:1.75),-.14,0x4f4c48,bridge?-.29:-.51)
    const rail=side*.76
    m.stripe(a,b,rail-.045,rail+.045,0,crown)
    m.stripe(a,b,rail-.045,rail-.045,-.14,rust,0)
    m.stripe(a,b,rail+.045,rail+.045,0,rust,-.14)
  }
  // Protected conductor on the outer side, clear of the two running rails.
  m.stripe(a,b,sign*1.24,sign*1.42,.15,0xc0b89f)
  m.stripe(a,b,sign*1.42,sign*1.42,.15,iron,.022)
  const point=(u:number,v:number)=>lerp3(xyz(a,v,-.118),xyz(b,v,-.118),u)
  for(let s=Math.ceil((at-.32)/.64)*.64+.32-at;s<length;s+=.64){
    const u=(s-.115)/length,v=(s+.115)/length
    const tint=Math.floor((at+s)/.64)%5===0?0x827d72:0x928e84
    fine.quad(point(u,-1.22),point(u,1.22),point(v,1.22),point(v,-1.22),tint)
  }
  if(bed==='cut'){
    // Retaining faces keep both track elevations legible in the split cut.
    m.stripe(a,b,sign*1.79,sign*1.79,-.56,bevel,.16)
    m.stripe(a,b,sign*1.79,sign*1.99,.16,limestone)
    m.stripe(a,b,sign*1.99,sign*1.99,.16,concrete,-1.16)
  }
}
