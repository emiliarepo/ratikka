import {kurviRoom} from './kurvi.js'
import type { HallBatches, TicketHall } from '../passage/hall.js'
import {islandVestibule} from './island.js'
import type { Point } from '../stations/frame.js'

const easternStations=new Set(['1000105','1000106','1000107','1000108'])
export const isEastHall=(hall:TicketHall)=>easternStations.has(hall.stationId)

// Reuse the five-row atlas. No simulated directions to unconnected exits, and
// no down arrows or basement floor numbers for the two elevated stations.
export function paintEastHall(c:CanvasRenderingContext2D,h:TicketHall) {
  function block(x:number,y:number,w:number,d:number,colour:string) {
    c.fillStyle=colour
    c.fillRect(x,y,w,d)
  }
  function text(str:string,x:number,y:number,size:number,width:number,colour='#ffffff') {
    c.font='bold '+size+'px Arial'
    c.fillStyle=colour
    c.fillText(str,x,y,width)
  }
  const blue='#087ebc', dark='#132733'
  block(0,0,1024,192,'#123b39')
  text('↑',32,142,154,130)
  block(179,27,135,135,'#ffde45')
  text(h.activeExit,210,133,103,92,dark)
  text('Ulos',351,129,99,309)
  text('Utgång',656,128,73,340,'#d7e2db')
  block(0,192,1024,112,'#e73518')
  text(h.nameFi,32,271,80,463)
  text(h.nameSv,517,268,67,485,'#fff2e4')
  block(0,304,1024,80,'#f3f5f6')
  block(13,311,66,66,'#ed391a')
  text('M',22,363,54,54)
  text('Laituri    Plattform',104,362,49,682,dark)
  text('↑',936,361,65,58,dark)
  block(0,384,1024,192,blue)
  text('Liput',28,509,92,357)
  text('Biljetter',408,506,75,372)
  text('Tickets',776,505,60,224,'#e7f2ff')
  block(0,576,1024,192,dark)
  block(20,594,156,156,blue)
  text('↕',54,718,130,114)
  text('Hissi',205,709,89,325)
  text('Hiss',524,702,76,237,'#dfecfc')
  text('Lift',791,702,69,199,'#dfecfc')

  if(h.stationId==='1000106'){
    block(0,0,1024,106,'#d72b1e')
    text('Sörnäinen   Sörnäs',24,79,71,648)
    block(0,106,1024,86,'#fffdfa')
    text('↑  Ulos   '+h.activeExit+'      Utgång',18,171,56,973,dark)
    block(0,192,1024,96,'#dc2b19')
    text('Sörnäinen   Sörnäs',22,265,68,682)
    block(0,288,1024,96,'#fffdfa')
    block(0,288,222,96,'#007ac9')
    text('↑ M ↕',14,361,65,191)
    text('Laituri     Plattform',253,362,59,736,dark)
    block(0,384,1024,96,'#dc2b19')
    text('Sörnäinen   Sörnäs',20,455,65,652)
    block(0,480,1024,96,'#fffdfa')
    block(0,480,186,96,'#007ac9')
    text('← ↕',23,549,64,142)
    text('Ulos A–B',205,527,45,216,dark)
    text('Utgång',205,562,33,216,'#46525e')
    text('Helsinginkatu',446,527,45,394,dark)
    text('Helsingegatan',446,562,33,394,'#46525e')
    block(835,490,73,71,'#008166')
    text('T',853,546,54,46)
    text('11',922,549,65,85,dark)
    block(0,576,1024,192,'#12385c')
    text('Kioski',276,721,145,510)
  }

  // Stylised glazed information cabinet; labels large enough for a close look.
  block(0,768,1024,192,'#e5e9e9')
  block(0,768,560,39,blue)
  text('Opaskartta    Karta',14,797,26,525)
  for(let i=0;i<6;i++) for(let j=0;j<3;j++)
    block(9+i*91,814+j*47,81,39,(i+j)%5===0?'#b9d1c7':'#d0d5d4')
  block(13,879,534,7,'#eb561a')
  for(let i=0;i<6;i++) {
    block(42+i*91,873,19,19,'#eb561a')
    block(46+i*91,877,11,11,'#ffffff')
  }
  block(560,768,464,192,'#df3a61')
  text('M',588,825,45,75)
  text(h.nameFi,663,824,38,347)
  text(h.nameSv,665,864,32,347,'#ffefed')
  for(let i=0;i<4;i++)block(592,891+13*i,380-32*(i%3),5,'#ffb4bc')
}

// All surfaces are cut to the same walkable room; none of the details below
// projects into the central travel lane. Reuse the existing material batches.
export function eastRoom(h:TicketHall,b:HallBatches,high:boolean) {
  if(h.stationId==='1000108')return islandVestibule(h,b)
  if(h.stationId==='1000106')return kurviRoom(h,b,high)
  const {start:a,end:e,halfWidth:w,ceiling:y}=h
  const {plain,tiles,hallSigns}=b, box=plain.box.bind(plain)
  const span=e-a, mid=(a+e)/2, sides=[-1,1]
  const hak=h.stationId==='1000105'
  const north=hak&&h.activeExit==='A', redi=h.stationId==='1000107'
  const steel=0x9ca5a6, ink=0x263137, cream=0xfff9e8
  const wall=north?0x56372a:hak?0xb7a58d:0x9caead
  const bays=Math.max(3,Math.round(span/2.95)), step=span/bays
  const lamp=[1.54,1.54,1.54,1.54]
  function panel(x:number,x1:number,z:number,z1:number,height:number,tint:number,lit=false) {
    plain.quad([x,height,z],[x1,height,z],[x1,height,z1],[x,height,z1],tint,lit?lamp:undefined)
  }
  // Large terrazzo slabs. Sample the wall wash and each skylight across the
  // floor instead of changing the whole floor tint at each seam.
  const n=high?8:4
  function light(i:number,j:number) {
    const relief=.82+.17*Math.sin(i*Math.PI/4)**2-.31*Math.abs(2*j/n-1)**3
    return (north?1.12:1)*relief
  }
  for(let i=0;i<bays*4;i++) for(let j=0;j<n;j++){
    const x=a+i*step/4, u=x+step/4, z=w*(2*j/n-1), v=z+2*w/n
    tiles.quad([x,0,z],[x,0,v],[u,0,v],[u,0,z],h.floorTint,
      [light(i,j),light(i,j+1),light(i+1,j+1),light(i+1,j)],(v-z)/4.8,(u-x)/4.8,(x-a)/4.8)
  }
  panel(a,e,-.147,.147,.004,0x44484a)
  for(const s of sides)panel(a,e,s*.148,s*.17,.004,0xbeb9a3)

  panel(a,e,-w,w,y,north?0x825c43:hak?0xceaf8a:0xbfbeba)
  if (north) {
    const count=Math.ceil(span/(high?.117:.248))
    for(let i=0;i<count;i++){
      const x=a+span*i/count
      panel(x,x+span/count*.71,-w,w,y-.032,0x472e24)
    }
  }
  for(let i=0;i<bays;i++) {
    const x=a+step*i
    if(north) {
      // Hakaniemi's northern hall has a field of luminous ceiling panels
      // between warm perimeter battens, with diagonal tracery.
      for(let j=-2;j<2;j++) {
        const d=j*1.48
        panel(x+.023,x+step-.023,d+.022,d+1.455,y-.053,0xfffcf0,true)
        const z=d+((i+j)%2===0?.12:1.35), z1=2*d+1.47-z
        plain.quad([x+.12,y-.06,z],[x+.15,y-.06,z],
          [x+step-.12,y-.06,z1],[x+step-.15,y-.06,z1],0xcbbeaf)
      }
    } else if(redi) {
      // The mall gallery's angular white tubes turn above dark matting.
      const z=1.93*(i%2===0?1:-1)
      plain.quad([x,y-.05,z-.072],[x+step,y-.05,-z-.072],
        [x+step,y-.05,-z+.072],[x,y-.05,z+.072],cream,lamp)
      if(i===bays-1)panel(x,e-.24,-1.56,1.56,.006,0x3c4042)
    } else {
      const centre=x+step*.5
      box(centre,y-.095,0,hak?.26:.12,.05,w*2,ink)
      panel(centre-.039,centre+.039,-w+.07,w-.07,y-.098,cream,true)
    }
    for(const side of sides) {
      const z=side*(w-.92)
      box(x+.46,y-.087,z,.19,.04,.19,ink)
      panel(x+.397,x+.523,z-.063,z+.063,y-.09,cream,true)
    }
  }

  for(const side of sides) {
    const z=side*w, d=z-side*.02
    plain.quad([a,0,z],[e,0,z],[e,y,z],[a,y,z],wall,[.39,.39,.99,.99])
    box(mid,0,d,span,.135,.039,0x535756)
    box(mid,y-.165,d,span,.15,.04,ink)
    const pitch=hak?(high?.115:.23):1.17
    for(let x=a+.08;x<e;x+=pitch) {
      const width=north?.052:.012
      plain.quad([x,.14,d],[x+width,.14,d],[x+width,y-.16,d],[x,y-.16,d],
        north?0x865235:0x72695f)
    }
    // Ground-level glazed frontage and service bays. Dark transoms, a
    // reflected horizon and staggered glimpses of the interior behind it.
    if(side<0||redi) {
      const width=(span-.44)/Math.ceil(span/1.26), q=z-side*.057
      for(let i=0;i<Math.ceil(span/1.26);i++){
        const l=a+.22+i*width, r=l+width
        plain.quad([l,.15,q],[r,.15,q],[r,2.95,q],[l,2.95,q],
          north?0x9e9a80:redi?0x82a1a5:0x839295,[.16,.22,.71,.64])
        const v=q-side*.01
        plain.quad([l,1.68,v],[r,1.61,v],[r,2.58,v],[l,2.58,v],0x52636c,[.28,.39,.53,.42])
        plain.quad([l+.08,1.72,v-side*.007],[r-.25,1.72,v-side*.007],[r-.05,2.53,v-side*.007],[l+.28,2.53,v-side*.007],0x667882)
        box(l,.12,q-side*.033,.045,2.9,.054,ink)
        box(l+width/2,1.24,q-side*.025,width,.053,.012,steel)
        if(high)for(let k=1;k<7;k++)box(l+width*k/7,1.41,q-side*.025,.055,.059,.009,0xe4ebe2)
        box(l+width/2,2.64,q-side*.026,width,.041,.018,steel)
      }
      box(mid,2.95,q,span-.36,.144,.13,ink)
      if(north){
        box(mid,2.52,q+.067,span-.36,.19,.075,0xf5f2e7)
        box(mid,2.71,q+.067,span-.36,.31,.075,0xe33418)
        hallSigns.quad([mid-1.6,2.52,q+.11],[mid+1.6,2.52,q+.11],
          [mid+1.6,2.99,q+.11],[mid-1.6,2.99,q+.11],0xffffff,undefined,1,.196,.602)
      }
    }
  }
  for(const [x,dir] of [[a,1],[e,-1]]) {
    for(const side of sides) {
      const l=side*1.8,r=side*w
      plain.quad([x,0,l],[x,0,r],[x,y,r],[x,y,l],wall,[.63,.37,.73,1.16])
      box(x,.02,l,.125,3.54,.122,steel)
      box(x+dir*.035,.014,(l+r)/2,.048,.12,w-1.8,ink)
      if(redi){
        box(x+dir*.053,.145,(l+r)/2,.08,2.81,w-1.92,0x30515b)
        box(x+dir*.115,1.3,(l+r)/2,.04,.055,w-1.92,steel)
        box(x+dir*.115,.15,(l+r)/2,.04,2.81,.06,steel)
      }
      if(north){
        box(x+dir*.077,2.52,(l+r)/2,.06,.19,w-1.8,0xf5f2e7)
        box(x+dir*.077,2.71,(l+r)/2,.06,.31,w-1.8,0xe33418)
      }
    }
    // Fill the two triangular chamfers where a corridor meets the wider hall.
    plain.quad([x,3.54,-1.8],[x,3.54,1.8],[x,y,1.8],[x,y,-1.8],wall)
    for(const side of sides) plain.quad([x,2.95,side*1.8],[x,3.54,side*1.21],
      [x,3.54,side*1.8],[x,3.54,side*1.8],ink)
    box(x,3.47,0,.13,.11,3.65,ink)
    const sign=x+dir*.48
    box(sign,2.5,0,.12,.74,3.5,ink)
    for(const s of sides)box(sign,3.24,s*1.25,.04,y-3.24,.04,steel)
    function lettering(p:Point,q:Point,row:number) {
      hallSigns.quad(p,q,[q[0],q[1]+.68,q[2]],[p[0],p[1]+.68,p[2]],0xffffff,undefined,1,.196,1-(row+1)/5+.002)
    }
    lettering([sign-.065,2.53,-1.71],[sign-.065,2.53,1.71],1)
    lettering([sign+.065,2.53,1.71],[sign+.065,2.53,-1.71],0)
  }
  // Backlit information panels in the bay *before* the lift.
  const u=a+span*.235
  box(u,.97,w-.135,2.66,1.15,.095,steel)
  hallSigns.quad([u+1.28,1.02,w-.19],[u-1.28,1.02,w-.19],[u-1.28,2.06,w-.19],[u+1.28,2.06,w-.19],
    0xffffff,undefined,1,.196,.002)
}
