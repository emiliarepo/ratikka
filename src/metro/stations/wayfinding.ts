import type {Batch,Point} from './frame.js'

type Sign=(a:Point,b:Point,h:number,row:number)=>void

// The two decks use opposite approaches. +z always serves eastbound trains
// but it is on the left when approaching from the east (Sörnäinen).
export function arrivalBoards(b:Batch,sign:Sign,diagram:number,x:number,z:number,forward:1|-1){
  const u=x-.108*forward
  const p=(height:number,offset:number):Point=>[u-.012*forward,height,offset]
  for(const k of [-1,1]){
    const d=z+k*2.08,w=d+k*1.615,h=2.866
    b.box(x,2.52,d,.184,.68,3.97,0x292d34)
    b.box(x,3.20,d,.084,.7,.095,0x9ca5a5)
    b.box(u+.016*forward,2.552,w,.03,.591,.565,0x225788)
    const centre=d-k*.25
    sign([u,2.575,centre-1.62*forward],[u,2.575,centre+1.62*forward],.54,k<0?diagram-1:diagram-2)
    b.quad(p(h-.064,w-k*.152),p(h-.064,w+k*.027),p(h+.06,w+k*.027),p(h+.06,w-k*.152),0xf1fbff)
    b.quad(p(h-.129,w-k*.008),p(h,w+k*.172),p(h+.129,w-k*.008),p(h+.129,w-k*.008),0xf1fbff)
  }
}
