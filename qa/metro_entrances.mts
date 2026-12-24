import {writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {follow,scout,through,type Mode,type Point,type Steps,type Way} from './page/metro-walks.mjs'
import type {Row} from './page/metro-street.mjs'
import {wholeMetro} from './metro_stations.mjs'

/** Walk every Metro entrance between the train and the door, without a browser. See docs/metro.md#checks. */
const {values,positionals:[stage]}=parseArgs({allowPositionals:true,options:{
  station:{type:'string',default:''},part:{type:'string',default:'1/1'},routes:{type:'boolean'},map:{type:'boolean'},lifts:{type:'boolean'},out:{type:'string'},
}})
if(!stage)throw Error('node qa/metro_entrances.mjs STAGE [--station NAMES] [--part 1/4] [--routes] [--map] [--lifts] [--out FILE]')
const city=await wholeMetro(stage),{service,doorsAt,arrive}=city
const names=values.station.split(',').filter(Boolean)

/** Where somebody can go in a straight line from here, for a look at a fault. `o` marks the way. */
function plan(j:ReturnType<typeof arrive>['j'],way:Way){
  const {x,y,z}=j.person,rows=[[x,y,z].map(n=>n.toFixed(2)).join(', ')+' '+(j.lift()?.label??'')]
  const path=way.legs.flatMap(leg=>leg.kind==='walk'?leg.path:[...leg.into,leg.end])
  for(let v=-1.8;v<1.81;v+=.15){
    let row=''
    for(let u=-1.8;u<1.81;u+=.15){
      const p={x,y,z,bearing:0,pitch:0},n=Math.ceil(Math.hypot(u,v)/.05)
      let free=true
      for(let i=0;i<n&&free;i++)free=j.move(p,u/n,v/n)
      const on=path.some(q=>Math.hypot(q[0]-x-u,q[2]-z-v)<.08&&Math.abs(q[1]-y)<.5)
      row+=on?free?'o':'x':free?'.':'#'
    }
    rows.push(row)
  }
  for(const leg of way.legs)rows.push(leg.kind+' '+(leg.kind==='walk'?[leg.path[0],...leg.path.slice(-3)]:[leg.into[0],leg.into.at(-1)!,leg.end]).map(p=>p.map(n=>n.toFixed(2)).join(',')).join('  '))
  return rows.join('\n')
}

/** Some rooms give the bearing into the station. The way itself shows which side the street is. */
function outwards(way:Way,bearing:number){
  const last=way.legs.at(-1)!
  if(last.kind!=='walk'||last.path.length<2)return bearing
  const [a,b]=last.path.slice(-2),out=Math.atan2(b[0]-a[0],a[2]-b[2])
  return Math.cos(out-bearing)<0?bearing+Math.PI:bearing
}

/** Share the stations out by their number of doors. The shares together always hold every station. */
function share(){
  const [part,of]=values.part.split('/').map(Number),loads=Array<number>(of).fill(0)
  if(!(part>=1&&part<=of))throw Error('Give a part such as 2/4')
  const rows=service.stations.filter(s=>!names.length||names.some(n=>s.fi.toLowerCase().startsWith(n.toLowerCase()))).map(station=>({station,doors:doorsAt(station.id).length})).sort((a,b)=>b.doors-a.doors)
  return new Set(rows.filter(({doors})=>{
    const to=loads.indexOf(Math.min(...loads))
    loads[to]+=doors
    return to===part-1
  }).map(row=>row.station))
}

const mine=share()
let failed=0,walks=0,seconds=0
const rows:Row[]=[]
for(const station of service.stations){
  if(!mine.has(station))continue
  const doors=doorsAt(station.id),began=Date.now()
  await city.streets(doors.flatMap(d=>d.at))
  if(values.lifts){
    const {j,start}=arrive(station.id,0),found=scout(j,start,doors,'any',false,new Map(),true).lifts
    // The same car is found from several floors, sometimes from a place beside its door.
    const near=(a:Point,b:Point,reach:number)=>Math.hypot(a[0]-b[0],a[2]-b[2])<reach&&Math.abs(a[1]-b[1])<.3
    const lifts=found.filter((lift,i)=>!found.some((other,k)=>other!==lift&&other.floors.length>0&&(lift.floors.length?
      k<i&&lift.floors.every(f=>other.floors.some(g=>near(f.at,g.at,.6))):other.floors.some(g=>near(lift.lobby,g.at,3.2)))))
    console.log(station.fi,((Date.now()-began)/1000).toFixed(0)+' s, '+lifts.length+' lifts')
    for(const {lobby,floors} of lifts){
      walks++
      const bad=!floors.length?'CANNOT BE USED':floors.some(f=>!f.free)?'NO WAY OUT':''
      if(bad)failed++
      const name=(p:Point)=>{
        const door=doors.map(d=>({label:d.label,far:Math.min(...d.at.map(q=>Math.hypot(q[0]-p[0],(q[1]-p[1])*8,q[2]-p[2])))})).sort((a,b)=>a.far-b.far)[0]
        return p[1].toFixed(1)+' m'+(Math.abs(p[1]-start[1])<.3?' platform':door&&door.far<60?' near '+door.label:'')
      }
      console.log('  '+[lobby,...floors.map(f=>f.at)].map((p,i)=>(i?'to ':'from '+p[0].toFixed(0)+', '+p[2].toFixed(0)+' at ')+name(p)+(i&&!floors[i-1].free?' (no way out)':'')).join(', '),bad)
    }
    continue
  }
  const reached=new Map(doors.map(d=>[d.entrance,[] as string[]]))
  const steps:Steps=new Map()
  for(const mode of ['stairs','lift'] as const satisfies Mode[]){
    const {j,start}=arrive(station.id,0)
    const out=scout(j,start,doors,mode,false,steps)
    const back=mode==='stairs'?scout(j,start,doors,mode,true,steps):out
    for(const door of doors){
      const way=out.ways.get(door.entrance),home=back.ways.get(door.entrance)
      if(!way||!home)continue
      const row=reached.get(door.entrance)!
      row.push(mode+' '+Math.round(way.metres)+' m'+(way.lifts?' '+way.lifts+' lifts':''))
      rows.push({station:station.id,fi:station.fi,entrance:door.entrance,label:door.label,mode,at:[...door.at[0]],outward:outwards(way,door.outward??0),out:way,home})
      if(values.routes)continue
      for(const hz of [15,60]){
        const go=arrive(station.id,0)
        walks++
        try{
          Object.assign(go.j.person,{x:start[0],y:start[1],z:start[2]})
          let before:Point=start,left=false
          const down=follow(go.j,through(way),1/hz,false,()=>{
            left||=door.leaves(before,go.j.person)
            before=[go.j.person.x,go.j.person.y,go.j.person.z]
            return left
          },.03)
          if(!left)throw Error('out: the door does not lead out at '+before.map(n=>n.toFixed(2)).join(', '))
          const up=follow(go.j,home,1/hz,true)
          seconds+=down.seconds+up.seconds
        }catch(error){
          failed++
          row.push(hz+' Hz: '+(error as Error).message)
          if(values.map)console.log(plan(go.j,home))
        }
      }
    }
  }
  const missing=doors.filter(d=>!reached.get(d.entrance)!.length)
  failed+=missing.length
  console.log(station.fi,((Date.now()-began)/1000).toFixed(0)+' s')
  for(const d of doors)console.log('  '+d.label+' '+d.entrance+': '+(reached.get(d.entrance)!.join(', ')||'NO WAY'))
}
// The ways themselves, for qa/metro_walks.py in the running game.
if(values.out)writeFileSync(values.out,JSON.stringify({city:city.release,rows}))
console.log(walks+(values.lifts?' lifts, ':' round trips, ')+failed+' failed, '+Math.round(seconds/60)+' minutes on foot, city '+city.release.slice(0,8))
if(failed||!walks&&!values.routes)process.exitCode=1
