import type { Batch } from '../stations/frame.js'
import type { TicketHall } from '../passage/hall.js'

// The final street preview and the actual walk render the same inner shell.
// Carry the local finishes through both views; do not change the path or
// the dimensions of the three-lane shaft to make space for scenery.
export function eastLining(h:TicketHall,at:number){
  const kurvi=h.stationId==='1000106', hak=h.stationId==='1000105'
  const north=hak&&h.activeExit==='A', first=at<h.start
  const redi=h.stationId==='1000107',kulo=h.stationId==='1000108'
  const glazed=redi||(kulo&&!first)||(kurvi&&first&&h.activeExit==='A'&&at<8)
  const green=first&&(north||kurvi&&h.activeExit==='A'), wood=north&&!first
  const ceiling=green?0xd4cab8:kurvi?0xc0beba:redi?0xe2ded3:kulo?0x989d9a:0xb5aa98

  function bay(b:Batch,x:number,u:number,d:number,high:boolean,wide:boolean){
    const side=Math.sign(d)
    const base=green?0x258573:wood?0x875035:kurvi?0x80776e:
      redi?0x375661:kulo&&side>0?0xc58949:kulo?0xa4a59e:0xb1a291
    function panel(y:number,v:number,z:number,c:number,lo:number,hi:number){
      b.quad([x,y,z],[x,v,z],[u,v,z],[u,y,z],c,[lo,hi,hi,lo])
    }
    const mullion=glazed||!wide
    const cap=d-side*.014
    if(glazed){
      if(kulo&&!first){
        // Bright glazing around the open stair well beyond the fare line.
        panel(.24,1.06,d,side<0?0x596c73:0x8e825d,.48,.8)
        panel(1.06,2.95,d,side<0?0x77989e:0xa3a696,.85,1.48)
        panel(1.07,1.11,cap,0xd3ddd8,.73,1.06)
        panel(2.62,2.71,cap,0x647679,.66,.97)
      }else if(redi&&first){
        // The street vestibule is a glazed return into REDI, with dark
        // framing and a lit gallery behind it instead of an opaque tube.
        const cell=Math.floor(x/1.26)
        const tint=cell%5===1?0x9d8e6e:cell%3===0?0x738a8d:0x567475
        panel(.24,.91,d,tint,.19,.52)
        panel(.91,2.61,d,tint,.63,.92)
        panel(2.61,2.95,d,0x3e4549,.53,.74)
        panel(1.62,1.67,cap,0xa2b4b8,.61,.89)
        if(high&&cell%4===0){
          panel(.35,2.11,cap,0x393e43,.32,.72)
          panel(.71,1.79,cap-side*.006,0xa7bab5,.45,.82)
        }
      }else{
        panel(.24,1.31,d,base,.46,.74)
        panel(1.31,1.49,d,0x597c86,.63,.74)
        panel(1.49,2.95,d,0x8db0bc,.68,1.43)
      }
      panel(1.26,1.31,cap,0xd1d6d3,.72,.91)
      panel(2.56,2.63,cap,0x31383e,.74,.98)
    }else if(green){
      panel(.24,1.1,d,0x00795e,.53,1.22)
      panel(1.1,2.95,d,0x87ab9e,.49,1.1)
      panel(.94,.99,cap,0x36ffbe,1.48,1.48)
    }else {
      panel(.24,2.95,d,base,.54,1.18)
      if(high&&wood){
        const n=Math.max(1,Math.round((u-x)/.135))
        for(let i=0;i<n;i++){
          const a=x+i*(u-x)/n,r=a+.039
          b.quad([a,.24,cap],[r,.24,cap],[r,2.95,cap],[a,2.95,cap],0x4f3121)
        }
      }
      if(high&&kurvi&&!wide){
        b.quad([x,3.535,-1.21*side],[x+.026,3.535,-1.21*side],
          [x+.026,3.535,0],[x,3.535,0],0x716a66)
      }
    }
    // Panel reveals use the same path-space mesh, including on bends.
    if(mullion&&Math.floor(x/1.3)!==Math.floor(u/1.3)){
      const w=Math.min(u-x,glazed?.054:.015),z=d-side*.024
      b.quad([x,.24,z],[x+w,.24,z],[x+w,2.95,z],[x,2.95,z],glazed?0x26373e:0x56514c)
    }
  }
  return {ceiling,bay}
}
