import {furnished,rooms} from './hall-plan.js'

/** Tables and sofas of the two restaurants beside the entrance hall. The furniture and the guests both read this plan. */
export type Way='north'|'south'|'east'|'west'
/** A chair round a table, or a place on a sofa. `yaw` is where somebody who sits here looks, as for a traveller. */
export interface Seat {u:number;v:number;yaw:number;sofa:boolean}
/** What guests find or leave on a table. Only those who eat or drink sit there. */
export type Setting='eaten'|'coffee'|'laid'|'left'|'reserved'
export interface Table {u:number;v:number;yaw:number;chairs:readonly Seat[];places:readonly Seat[];setting:Setting;/** For four, with its length along `u`. */long?:true}
export const taken=({setting}:Table)=>setting==='eaten'||setting==='coffee'
export interface Sofa {u:number;v:number;length:number;faces:Way}
export interface Divider {u:number;v:number;length:number}
export interface Dining {tables:readonly Table[];sofas:readonly Sofa[];dividers:readonly Divider[];
  /** Lamps hang low over these places. */ lamps:readonly (readonly [u:number,v:number])[];
  /** What stands by the walls and at the door, and the way that it faces. Phones have none of it. */
  things:readonly {kind:'menu'|'trays'|'buscart'|'highchairs';u:number;v:number;faces:Way}[];
  /** Cases of guests who travel on. */ cases:readonly (readonly [u:number,v:number,yaw:number])[];
  desk:readonly [u:number,v:number];coats:readonly (readonly [u:number,v:number])[]}

/** Metres from the middle of a table to its chairs, and from the line of a sofa to the middle of a table and of whoever sits. */
const CHAIR=.66,REACH=.84,SITS=.1
/** The way that somebody looks who sits towards `du`, `dv`. */
const towards=(du:number,dv:number)=>Math.atan2(-du,-dv)
const ways:Record<Way,readonly [number,number]>={north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]}

function build(room:typeof rooms.westDining|typeof rooms.eastDining,door:1|-1):Dining{
  const cases:[number,number,number][]=[],settings:readonly Setting[]=['eaten','coffee','eaten','left','eaten','laid','coffee','eaten','reserved','eaten','coffee','eaten','left','eaten','laid','eaten','coffee']
  const tables:Table[]=[],sofas:Sofa[]=[],dividers:Divider[]=[],lamps:[number,number][]=[]
  /** A table with chairs at these angles, where 0 is south of it and a quarter of a circle is east. */
  const setting=()=>settings[(tables.length*5+(door>0?0:7))%settings.length]
  const table=(u:number,v:number,angles:readonly number[],places:readonly Seat[]=[],yaw=0)=>tables.push({u,v,yaw,places,setting:setting(),
    chairs:angles.map(a=>({u:u+CHAIR*Math.sin(a),v:v+CHAIR*Math.cos(a),yaw:towards(-Math.sin(a),-Math.cos(a)),sofa:false}))})
  /** A row of tables before a sofa, with a chair across each. */
  const row=(sofa:Sofa,pitch:number,lit=2)=>{
    sofas.push(sofa)
    const [du,dv]=ways[sofa.faces],n=Math.floor(sofa.length/pitch),long=sofa.faces==='north'||sofa.faces==='south'
    for(let i=0;i<n;i++){
      const d=(i-(n-1)/2)*pitch,u=sofa.u+(long?d:0),v=sofa.v+(long?0:d),angle=Math.atan2(du,dv)
      table(u+du*REACH,v+dv*REACH,[angle],[{u:u+du*SITS,v:v+dv*SITS,yaw:towards(du,dv),sofa:true}],angle)
      if(lit&&i%lit===0)lamps.push([u+du*REACH+(long&&i+1<n?pitch/2:0),v+dv*REACH+(!long&&i+1<n?pitch/2:0)])
    }
  }
  const inner=door>0?room.u1:room.u0,outer=door>0?room.u0:room.u1,mid=(room.u0+room.u1)/2
  // A sofa along the end wall, and one under the windows with a gap in the middle.
  row({u:outer+door*.36,v:-25.2,length:14.4,faces:door>0?'east':'west'},1.44,2)
  for(const s of [-1,1])row({u:mid+s*(room.u1-room.u0)*.235-door*.6,v:room.v1-.42,length:7.2,faces:'north'},1.44,2)
  // Two sofas back to back stand twice in the middle of the room, with leaves between them.
  for(const s of [-1,1]){
    const u=mid+s*4.6-door*.4,v=-26.6,length=5.76
    dividers.push({u,v,length})
    row({u,v:v-.37,length,faces:'north'},1.44,2);row({u,v:v+.37,length,faces:'south'},1.44,2)
  }
  // Round tables for four along the way in, and for two by the bar.
  for(let i=0;i<4;i++){const u=mid-door*1.6+(i-1.5)*4.1;table(u,-23+(i%2)*.15,[.4,1.97,3.54,5.11].slice(0,i===1?3:4));lamps.push([u,-22.9])}
  for(let i=0;i<5;i++)table(mid-door*.8+(i-2)*3.1,-30.7+(i%2)*.3,[1.57+.2*i,4.71+.2*i])
  const side=inner-door*.55,faces:Way=door>0?'west':'east'
  // The middle of the room: a row on each side of the way in from the door, and a few tables between the sofas and the inner wall.
  if(furnished){
    const pair=(u:number,v:number,lean=0)=>table(u,v,[Math.PI/2+lean,-Math.PI/2+lean])
    const four=(u:number,v:number)=>tables.push({u,v,yaw:0,places:[],long:true,setting:setting(),
      chairs:[-.34,.34].flatMap(d=>[1,-1].map(s=>({u:u+d,v:v+s*CHAIR,yaw:towards(0,-s),sofa:false})))})
    for(let i=0;i<7;i++){
      const u=outer+door*(3.1+i*2.52)
      if(i%3===1){four(u,-17.85);lamps.push([u,-17.85])}else{pair(u,-17.85+.1*(i%2),.12*(i%2?1:-1));if(i%3===0)lamps.push([u,-17.85])}
    }
    for(let i=0;i<7;i++){
      const u=outer+door*(3.6+i*2.75)
      // The way in stays open round the desk.
      if((inner-u)*door<3.2)continue
      pair(u,-21.15+.08*(i%2),.1*(i%2?-1:1));if(i%2)lamps.push([u,-21.15])
    }
    for(const [d,v] of [[2.9,-25.6],[2.85,-28.5]] as const){four(inner-door*d,v);lamps.push([inner-door*d,v])}
    // Whoever has a train to catch keeps the case beside the table.
    for(const [i,t] of tables.entries())if(taken(t)&&!t.places.length&&i%3===1)cases.push([t.u+(t.long?1.02:.16),t.v+(t.long?.1:.66),.3*(i%5)-.5])
  }
  return {tables,sofas,dividers,lamps,cases,things:!furnished?[]:[{kind:'menu',u:inner-door*1.5,v:-18.05,faces:'north'},{kind:'trays',u:side,v:-27.6,faces},
    {kind:'buscart',u:side-door*.05,v:-29.1,faces},{kind:'highchairs',u:side,v:-30.35,faces}],desk:[inner-door*1.35,-22.35],coats:[[inner-door*.75,-23.6],[inner-door*.75,-16.5]]}
}
export const westTables=build(rooms.westDining,1),eastTables=build(rooms.eastDining,-1)
/** Every place where a guest can sit. */
export const diningSeats:readonly Seat[]=[westTables,eastTables].flatMap(({tables})=>tables.flatMap(({chairs,places})=>[...places,...chairs]))
