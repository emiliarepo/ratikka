import {kurviRoom} from './kurvi.js'
import type { HallBatches, TicketHall, TicketHallFixture, TicketHallObstacle } from '../passage/hall.js'
import {islandVestibule} from './island.js'
import {hakaniemiRoom} from './hakaniemi.js'
import {rediHall} from './redi-hall.js'

const sides=[-1,1]
const easternStations=new Set(['1000105','1000106','1000107','1000108'])
export const isEastHall=(hall:TicketHall)=>easternStations.has(hall.stationId)

// A retail counter against the wall is not a ticket machine in the aisle.
// Position the solids once, for both rendering and walking collision.
export function eastFixtures(h:TicketHall){
  const {start:a,end:e,halfWidth:w,stationId:id}=h
  const fixtures:TicketHallFixture[]=[], obstacles:TicketHallObstacle[]=[]
  function post(kind:'pillar'|'reader',s:number,offset:number,r:number){
    fixtures.push({kind,s,offset,facing:offset<0?1:-1})
    obstacles.push({s,offset,halfS:r,halfOffset:r})
  }
  const line=id==='1000107'?a+2.01:id==='1000106'?e-.7:e-Math.min(2.1,(e-a)*.22)
  for(const z of id==='1000106'?[-3.35,-2.12,2.12,3.35]:[-2.12,2.12])post('reader',line,z,.24)
  if(id==='1000105'){
    post('pillar',a+1.01,-w+.54,.32)
    post('pillar',(a+e)/2+.29,w-1.69,.32)
  }else if(id==='1000107'){
    post('pillar',a+2.69,w-.65,.32)
    post('pillar',e-1.42,w-.65,.32)
    // Guard rail at the outer reader and floor-standing information panel.
    obstacles.push({s:line,offset:-2.69,halfS:.08,halfOffset:.62})
    obstacles.push({s:a+2.2,offset:w-.65,halfS:.29,halfOffset:.14})
  }else if(id==='1000108'){
    fixtures.push({kind:'lift',s:e-.14,offset:2.68,facing:-1})
    for(const offset of sides)obstacles.push({s:line-.63,offset:offset*1.98,halfS:1.04,halfOffset:.055})
  }
  return {fixtures,obstacles}
}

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

  if(h.stationId==='1000105'||h.stationId==='1000107'){
    // Both sides of the through door have bilingual red/white fascias.
    for(const offset of [0,192]){
      block(0,offset,1024,98,'#dc2a19')
      text(h.nameFi,15,offset+77,77,493)
      text(h.nameSv,531,offset+76,66,465,'#ffe2ce')
      block(0,offset+98,1024,94,'#fafaf5')
      block(0,offset+98,157,94,blue)
      text('↑ M',18,offset+169,66,124)
      text(offset?'Laituri    Plattform':'Ulos    Utgång',180,offset+165,55,602,dark)
      if(!offset){
        block(923,offset+98,101,94,blue)
        text(h.activeExit,951,offset+172,72,57)
      }
    }
    if(h.stationId==='1000105'){
      block(0,384,1024,192,'#12386e')
      text('Kioski',232,534,153,568)
      // Backlit triangular perforations arranged in alternating bands.
      block(0,576,1024,192,'#efede7')
      c.fillStyle='#a7a29c'
      for(let j=0;j<6;j++)for(let i=0;i<32;i++){
        c.save()
        c.translate(i*32+16,592+j*32)
        c.rotate((i%2===0?1:-1)*.52+((i+j)%3)*Math.PI/2)
        c.beginPath()
        c.moveTo(-14,-7)
        c.lineTo(13,-6)
        c.lineTo(11,7)
        c.closePath()
        c.fill()
        c.fillRect(-14,-14,22,4)
        c.restore()
      }
    }else{
      // The room is shared by both decks; avoid made-up departure times.
      block(0,384,1024,192,'#171a1b')
      text('M    Kalasatama',28,462,68,932,'#ffdea8')
      text('M    Fiskehamnen',28,545,68,932,'#ffdea8')
    }
  }

  if(h.stationId==='1000108'){
    block(0,384,1024,192,'#164f82')
    text('M1 · M2',23,468,75,962)
    text('Laituri   Plattform',23,539,60,961,'#d7eaff')
    for(const y of [0,192]){
      block(0,y,1024,106,'#e13822')
      text(h.nameFi,102,y+81,84,458)
      text(h.nameSv,576,y+80,74,398,'#ffece0')
      text('M',17,y+84,80,74)
      block(0,y+106,1024,86,'#fcfbf2')
      block(0,y+106,156,86,blue)
      text(y?'↕':'←',18,y+174,65,123)
      if(y){
        block(921,y+106,103,86,blue)
        text('A',941,y+175,73,71)
      }else text('Ulos / Utgång',180,y+168,56,710,dark)
    }
  }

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
  if(h.stationId==='1000105')return hakaniemiRoom(h,b,high)
  if(h.stationId==='1000107')return rediHall(h,b,high)
}
