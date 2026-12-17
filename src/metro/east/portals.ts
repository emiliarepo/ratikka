import type { Batch } from '../stations/frame.js'

export type EastPortal='south'|'north'|'kurvi'|'island'

// In the existing entrance frame the street is at negative Z. Nothing solid
// projects across a walker approaching the lintel from either direction.
export function eastPortal(b:Batch,kind:EastPortal) {
  const box=b.box.bind(b)
  const open=kind==='north'||kind==='south', kurvi=kind==='kurvi'
  const half=open?3.16:kurvi?2.54:2.76
  const head=kind==='north'?2.08:2.44
  const top=open?3.89:kurvi?3.68:3.72
  const depth=kind==='north'?2.04:open?1.8:1.55
  const frame=open?0x2d3539:0x708086, trim=0xc6cece,stone=0x938e85
  const warm=kind==='north', rib=warm?0x996c49:0x46525c
  const glow=[1.55,1.55,1.55,1.55]
  const bays=6, width=half*2/bays
  for(let i=0;i<bays;i++) {
    const door=i===2||i===3, x=(i+.5-bays/2)*width
    const l=x-width/2+.033,r=x+width/2-.033
    // Glazing split at the reflected horizon, and colder in the sidelights.
    const bottom=door?.1:.34, line=(p:number)=>1.31-.042*p
    b.quad([l,bottom,0],[r,bottom,0],[r,line(r),0],[l,line(l),0],
      door?0x829293:0x557483,[.27,.23,.47,.54])
    b.quad([l,line(l),0],[r,line(r),0],[r,head,0],[l,head,0],
      door?0xb8c6c2:0x81a8b8,[.27,.33,.79,.69])
    b.quad([l,head+.06,0],[r,head+.06,0],[r,top,0],[l,top,0],0x819ca2,[.22,.25,.68,.73])
    b.quad([l,bottom+.03,-.008],[l+width*.19,bottom+.03,-.008],
      [r,head-.1,-.008],[r-width*.19,head-.1,-.008],0xc1cccd,[.14,.16,.66,.72])
    box(x,-.38,-.045,width,.38+bottom,.115,door?trim:stone)
    box(x,head,-.043,width,.082,.112,frame)
    for(let j=-2;j<=2;j++)box(x+j*width*.175,1.52,-.024,.053,.054,.017,0xeee9dc)
    if(door){
      box(x,1.01,-.109,width-.12,.042,.053,trim)
      box(x*.26,.76,-.099,.044,.58,.047,trim)
      box(x,head-.12,-.036,width-.08,.022,.035,0xf2edd3)
    }
  }
  for(let i=0;i<=bays;i++)box((i-3)*width,-.38,-.05,.072,top+.38,.145,frame)
  for(const s of [-1,1]){
    box(s*(half+.07),-.36,0,.115,top+.36,.28,frame)
    box(s*(half+.07),-.36,-.09,.135,.76,.19,stone)
  }
  // Slim projecting glass & steel frame, not an opaque wall covering the
  // perpendicular approach along Toinen linja.
  box(0,top-.12,-depth/2,2*half+.32,.16,depth+.12,frame)
  box(0,top-.105,-depth-.067,2*half+.35,.135,.06,trim)
  for(let j=-12;j<=12;j++)box(j*half/12,top-.19,-depth/2,.055,.073,depth,rib)
  for(const z of [-depth+.19,-.38]){
    b.quad([-half+.11,top-.2,z],[half-.11,top-.2,z],[half-.11,top-.2,z+.091],
      [-half+.11,top-.2,z+.091],warm?0xffe6bc:0xf9fcff,glow)
  }
  // Timetable cabinet with header, line strip and departures beside the door.
  const x=width*1.52
  box(x,.88,-.099,.73,1.21,.09,frame)
  box(x,.93,-.159,.65,1.11,.042,0xf6f5ec)
  box(x,1.91,-.188,.655,.13,.019,0x0375ad)
  box(x,1.67,-.188,.58,.023,.019,0xf76336)
  for(let j=0;j<5;j++)box(x+(.012*j),1.08+j*.105,-.188,.53-.024*j,.028,.019,0x737e85)
}
