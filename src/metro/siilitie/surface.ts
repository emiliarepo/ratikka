import type {Point} from '../stations/frame.js'
import {siiliLocal,siiliWorld,siiliThresholds,siiliMainBank,type SiiliLevels} from './survey.js'

const A_LEFT=-2.0338,A_RIGHT=4.326
const B_LEFT=-8.81,B_RIGHT=10.1
export const aVestibule={start:siiliMainBank.lower,end:48.1,left:A_LEFT,right:A_RIGHT} as const
export const bApron={start:8.63,end:27.7,left:B_LEFT,right:B_RIGHT} as const
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(v,b))

/** Blend toward the archive's elevated upper apron instead of flattening the bus stop. */
export function siiliApronY(x:number,z:number,levels:SiiliLevels){
  const progress=clamp(x-siiliThresholds.b.walkFrom,0,bApron.end-siiliThresholds.b.walkFrom)
  const span=1-.74*Math.min(1,Math.abs(z-siiliThresholds.b.z)/10)
  return levels.b+.023*progress*span
}
function asNumber(n:number){return n.toFixed(7)}
// A safe public connector uses only the authored, visible floors; the
// unmodelled surrounding slope retains the packed height and wall semantics.
export function siiliPublicFloor(pos:Point,levels:SiiliLevels){
  const [x,,z]=siiliLocal(pos)
  const a=x>=aVestibule.start&&x<=aVestibule.end&&z>=aVestibule.left&&z<=aVestibule.right
  if(a)return levels.a
  const b=x>=siiliThresholds.b.s&&x<=bApron.end&&z>=bApron.left&&z<=bApron.right
  if(b)return siiliApronY(x,z,levels)
}
export function siiliTerrainCut(x:number,z:number,size:number){
  const {a,b}=siiliThresholds
  const [cx,,cz]=siiliWorld([(a.s+b.s)/2,0,1.3])
  if(x>cx+43||x+size<cx-43||z>cz+48||z+size<cz-48)return ''
  const [v,,w]=siiliWorld([0,0,0]),[p,,q]=siiliWorld([1,0,0])
  return '\n{\n'+
    'vec2 siiliAxis=vec2('+asNumber(p-v)+','+asNumber(q-w)+');\n'+
    'vec2 siiliDelta=worldPos.xz-vec2('+asNumber(v)+','+asNumber(w)+');\n'+
    'float siiliS=dot(siiliDelta,siiliAxis), siiliT=dot(siiliDelta,vec2(-siiliAxis.y,siiliAxis.x));\n'+
    'if(siiliS > '+asNumber(aVestibule.start+.035)+' && siiliS < '+asNumber(aVestibule.end-.014)+
        ' && siiliT > '+asNumber(A_LEFT+.014)+' && siiliT < '+asNumber(A_RIGHT-.014)+') discard;\n'+
    'if(siiliS > '+asNumber(b.walkFrom+.012)+' && siiliS < '+asNumber(bApron.end-.013)+
        ' && siiliT > '+asNumber(B_LEFT+.014)+' && siiliT < '+asNumber(B_RIGHT-.014)+') discard;\n}\n'
}
