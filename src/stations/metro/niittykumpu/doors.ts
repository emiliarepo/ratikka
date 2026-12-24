import type {Batch,Point} from '../../parts/platforms/frame.js'
import {portals,roof,street,type Exit} from './access.js'

/** The sloped vestibules of A and C inside the fronts of the mall. */
export function mallDoors(batch:Batch,glass:Batch,wall:(a:Point,b:Point,h:number,color:number)=>void,
  sign:(at:Point,yaw:number,width:number,letter:Exit)=>void){
  for(const {z,end,y,letter,side} of portals){
    const a:Point=[17.6,street,z],b:Point=[24.4,street,z],d:Point=[17.6,y,end],e:Point=[24.4,y,end]
    batch.quad(a,b,e,d,0x777878)
    batch.box(21,y-.055,end+side*.175,4.3,.058,.35,0x8c9495)
    for(const d of [.04,.11,.18,.25,.32])batch.box(21,y+.003,end+side*d,4.28,.003,.012,0x434d52)
    for(let i=0;i<15;i++){
      const v=end-side*(.09+i*.07),h=y+(street-y)*(v-end)/(z-end)
      batch.box(21,h+.002,v,4.25,.004,.061,0x424749)
    }
    const mat=end-side*1.12,level=y+(street-y)*(mat-end)/(z-end)
    for(const x of [20.91,21,21.09]){
      batch.quad([x-.019,street+.008,z],[x+.019,street+.008,z],
        [x+.019,level+.008,mat],[x-.019,level+.008,mat],0xe5d7ab)
    }
    const up=([x,h,v]:Point):Point=>[x,h+roof,v]
    batch.quad(up(a),up(b),up(e),up(d),0xcecdca)
    wall(a,d,roof,0x404c57)
    wall(b,e,roof,0x404c57)
    batch.box(21,y+2.55,end,6.8,roof-2.55,.14,0x293740)
    // Line the inside of the packed facade, including the angled corner beside C.
    for(const k of [-1,1]){
      batch.box(21+k*2.22,y-.02,end,.14,2.57,.28,0x74818b)
      batch.box(21+k*2.79,y-.06,end-side*.10,1.22,2.62,.05,0x354752)
      // The east end of C turns back into the packed wall at u = 23.89.
      const width=letter==='C'&&k>0?.56:1.04,x=21+k*(2.3+width/2)
      for(const face of [-1,1]){
        const v=end+face*.22
        const pane=(u:number,h:number):Point=>[x+u*width,y+h,v]
        glass.quad(pane(-.5,.1),pane(.5,.1),pane(.5,2.52),pane(-.5,2.52),0x92bfd4,[.38,.67,1.42,.83])
        for(const h of [.11,1.04,1.15,2.46])batch.box(x,y+h,v,width,.042,.026,0xc3cbc9)
        for(const edge of [-.5,.5])batch.box(x+edge*width,y,v,.052,2.55,.085,0x27343d)
      }
    }
    batch.box(21,y+2.55,end+side*.19,5.75,.12,.43,0x26323b)
    batch.box(21,y+2.54,end+side*.32,4.28,.016,.06,0xfff7dc)
    if(letter==='A')for(let i=0;i<12;i++){
      const edge=(j:number,h:number):Point=>[17.4+j*.6,y+h,end-.14-(j%2)*.24]
      batch.quad(edge(i,3.55),edge(i+1,3.55),edge(i+1,4.8),edge(i,4.8),0xd6dedc,
        i%2?[.6,.89,1,.75]:[.85,.68,.77,1])
    }
    sign([21,y+3.12,end+side*.16],side>0?0:Math.PI,4.28,letter)
    sign([21,y+3,end-side*.09],side>0?Math.PI:0,6.4,letter)
  }
}
