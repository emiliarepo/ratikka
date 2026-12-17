import type { Batch } from '../stations/frame.js'

// Brändö A is recessed under a deep concrete beam, with service bays
// either side of the glazed mouth. The moving walk is straight ahead.
export function kulosaariFront(b:Batch){
  const box=b.box.bind(b)
  const jamb=0x323d42, stone=0xaaa9a1, trim=0x848786
  box(0,3.8,.56,6.53,.59,1.56,stone)
  box(0,3.68,-.08,6.36,.137,.24,jamb)
  box(0,2.52,-.082,6.18,.098,.28,trim)
  for(const s of [-1,1]){
    const x=s*2.39,l=x-.57,r=x+.57
    box(s*3.13,-.31,.1,.325,4.43,.49,stone)
    box(s*1.795,-.21,.028,.14,4.06,.23,jamb)
    box(x,-.29,-.111,1.12,.342,.146,trim)
    box(x,.04,.32,1.19,2.5,.049,s<0?0x687977:0xb6a76c)
    box(x,.04,.28,.96,.53,.056,s<0?0x3d4746:0xd9a731)
    for(let i=0;i<5;i++){
      const u=x-.4+i*.17
      box(u,.56+(i%3)*.07,.19,.114,.081,.178,s<0?0x34687c:0xe9d988)
    }
    b.quad([l,.31,-.023],[r,.31,-.023],[r,2.47,-.023],[l,2.47,-.023],
      s<0?0xa9b8b2:0xb1bdad,[.48,.21,.65,.79])
    b.quad([l,2.66,-.02],[r,2.66,-.02],[r,3.71,-.02],[l,3.71,-.02],0x758785,[.38,.52,.73,1.1])
    b.quad([l,.45,-.04],[l+.092,.45,-.04],[r,2.47,-.04],[r-.177,2.47,-.04],0xccded7,[.16,.27,.54,.73])
    box(x,.84,-.083,.4,.052,.045,jamb)
    box(x+s*.527,.039,-.068,.049,3.72,.083,jamb)
    box(x,.063,-.069,1.113,.069,.083,jamb)
    for(let j=0;j<7;j++)box(l+(j+.53)*.165,1.41,-.059,.063,.042,.016,0xe6eac9)
  }
  // At a distance the station has a glazed face, not a hole showing
  // the terrain behind it. The passage renderer replaces this inner
  // opening at walking distance (separate depth pass).
  box(0,3.608,-.176,4.14,.47,.093,jamb)
  for(const s of [-1,1]){
    const x=s*.86,l=x-.865,r=x+.865
    b.quad([l,.047,.03],[r,.047,.03],[r,2.48,.03],[l,2.48,.03],0x819d9d,[.16,.19,.56,.63])
    b.quad([l,2.637,.028],[r,2.637,.028],[r,3.63,.028],[l,3.63,.028],0xc0caca,[.24,.39,.66,.54])
    b.quad([l,.31,.019],[l+.24,.31,.019],[r-.02,2.46,.019],[r-.25,2.46,.019],0xd0ded8,[.2,.26,.68,.44])
    box(x,.02,-.029,1.77,.122,.115,jamb)
    box(x+s*.855,.029,-.03,.061,2.51,.118,jamb)
    box(x*.115,.79,-.08,.063,.52,.063,trim)
    for(let i=0;i<8;i++)box(l+(i+.48)*.214,1.41,-.007,.064,.043,.013,0xf2f0e2)
    box(s*1.73,.038,.039,.037,2.45,.086,trim)
  }
  box(0,.039,-.04,.063,3.62,.11,jamb)
}


// In the existing entrance frame the street is at negative Z. Nothing solid
// projects across a walker approaching the lintel from either direction.
export function eastPortal(b:Batch) {
  const box=b.box.bind(b)
  const half=2.54
  const head=2.44
  const top=3.68
  const depth=1.55
  const frame=0x708086, trim=0xc6cece,stone=0x938e85
  const rib=0x46525c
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
  // pedestrian approach along the front of the building.
  box(0,top-.12,-depth/2,2*half+.32,.16,depth+.12,frame)
  box(0,top-.105,-depth-.067,2*half+.35,.135,.06,trim)
  for(let j=-12;j<=12;j++)box(j*half/12,top-.19,-depth/2,.055,.073,depth,rib)
  for(const z of [-depth+.19,-.38]){
    b.quad([-half+.11,top-.2,z],[half-.11,top-.2,z],[half-.11,top-.2,z+.091],
      [-half+.11,top-.2,z+.091],0xf9fcff,glow)
  }
  // Timetable cabinet with header, line strip and departures beside the door.
  const x=width*1.52
  box(x,.88,-.099,.73,1.21,.09,frame)
  box(x,.93,-.159,.65,1.11,.042,0xf6f5ec)
  box(x,1.91,-.188,.655,.13,.019,0x0375ad)
  box(x,1.67,-.188,.58,.023,.019,0xf76336)
  for(let j=0;j<5;j++)box(x+(.012*j),1.08+j*.105,-.188,.53-.024*j,.028,.019,0x737e85)
}
