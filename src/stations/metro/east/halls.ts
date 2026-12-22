import type { TicketHall, TicketHallFixture, TicketHallObstacle } from '../../parts/passage/hall.js'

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
