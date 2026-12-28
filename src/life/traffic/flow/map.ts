import {finite,list,record} from '../../../core/rc.js'

// Region-wide roads for the flow layer. The published street map names every
// road and draws one-way carriageways in their direction of travel. A city
// that packs its own lane rows replaces these estimates.
export interface Way {
  p:number[]      // x and z of every vertex in turn
  rank:number     // 1 residential to 5 motorway
  speed:number    // metres a second
  daily:number    // vehicles a day in both directions
  oneway:boolean
  forward:number  // lanes in the direction of the line
  back:number
  bridge:boolean
  tunnel?:boolean
  ring:boolean
  open?:number    // who may drive it: cars along the line 1 and against it 2, buses 4 and 8. Without it, both
}

// Sections the older street network already surveyed: way ID, its ends and speed.
export interface Known {id:number;x0:number;z0:number;x1:number;z1:number;v:number}

// Median daily counts from the Digiroad traffic volume layer (Finnish Transport
// Infrastructure Agency, CC BY 4.0) and posted speeds in km/h.
const counted:Readonly<Record<string,readonly [number,number]>>={
  'Kehä I':[63000,80],'Kehä II':[54700,80],'Kehä III':[49000,80],'Lahdenväylä':[54200,100],
  'Länsiväylä':[44300,80],'Hämeenlinnanväylä':[52100,80],'Turunväylä':[45600,100],'Tuusulanväylä':[52500,80],
  'Porvoonväylä':[17900,100],'Itäväylä':[45000,70],'Hakamäentie':[36600,60],'Vihdintie':[20200,60],
  'Mannerheimintie':[30000,40],'Mäkelänkatu':[36000,50],'Lentoasemantie':[21600,70],'Turuntie':[14800,60],
  'Koivukylänväylä':[13000,60],'Kuusisaarentie':[13800,50],'Espoonväylä':[10600,60],'Lahdentie':[9100,60],
}
const motorway=/^(Kehä I{1,3}|Lahdenväylä|Länsiväylä|Hämeenlinnanväylä|Turunväylä|Tuusulanväylä|Porvoonväylä)$/

type Row=readonly [number,readonly (readonly [number,number])[],string|null]
const cell=64,bin=(x:number,z:number)=>Math.floor(x/cell)+65536*Math.floor(z/cell)

// A steady left bend of a small radius is one arc of a roundabout.
function arc(p:number[]){
  let turn=0,length=0
  for(let i=2;i<p.length;i+=2){
    const ux=p[i]-p[i-2],uz=p[i+1]-p[i-1]
    length+=Math.hypot(ux,uz)
    if(i+2>=p.length)break
    const vx=p[i+2]-p[i],vz=p[i+3]-p[i+1],bend=Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz)
    if(bend>.12)return false
    turn-=bend
  }
  return turn>.8&&length<190&&length/turn<42
}

export function estimate(main:readonly Row[],street:readonly Row[],bridges:ReadonlySet<number>,known:readonly Known[]=[]):Way[]{
  const directions=new Map<number,Known[]>()
  for(const k of known){
    const row=directions.get(k.id)
    if(row)row.push(k)
    else directions.set(k.id,[k])
  }
  interface Segment {row:number;x:number;z:number;tx:number;tz:number}
  const rows=[...main,...street],grid=new Map<number,Segment[]>()
  // Opposite carriageways of one road carry the same name.
  rows.forEach(([,p,name],row)=>{
    if(!name)return
    for(let i=1;i<p.length;i++){
      const [x,z]=p[i-1],dx=p[i][0]-x,dz=p[i][1]-z,d=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(d/25))
      if(!d)continue
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,s={row,x:x+dx*t,z:z+dz*t,tx:dx/d,tz:dz/d},key=bin(s.x,s.z),list=grid.get(key)
        if(list)list.push(s)
        else grid.set(key,[s])
      }
    }
  })
  function divided(row:number){
    const [,p,name]=rows[row]
    let hit=0,count=0
    for(let i=1;i<p.length;i++){
      const [a,b]=p[i-1],dx=p[i][0]-a,dz=p[i][1]-b,d=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(d/40))
      if(!d)continue
      const tx=dx/d,tz=dz/d
      for(let j=0;j<n;j++){
        const x=a+dx*(j+.5)/n,z=b+dz*(j+.5)/n,k=bin(x,z)
        count++
        let found=false
        for(let u=-1;u<2&&!found;u++)for(let v=-1;v<2&&!found;v++)for(const s of grid.get(k+u+65536*v)??[]){
          if(s.row===row||rows[s.row][2]!==name||s.tx*tx+s.tz*tz>-.9)continue
          // Finland drives on the right: the other direction lies to the left.
          const left=(s.x-x)*tz-(s.z-z)*tx,along=(s.x-x)*tx+(s.z-z)*tz
          if(left>4.5&&left<48&&Math.abs(along)<26){found=true;break}
        }
        if(found)hit++
      }
    }
    return hit>count*.55
  }
  return rows.map(([id,line,name],row)=>{
    const p=line.flat(),large=row<main.length,fast=!!name&&motorway.test(name)
    const facts=name?counted[name]:undefined,surveyed=directions.get(id)
    const closed=p[0]===p[p.length-2]&&p[1]===p[p.length-1]
    const ring=!fast&&arc(p)&&(closed||line.length>3)
    let one:boolean,speed:number
    if(surveyed){
      // Each surveyed section runs the way traffic does.
      let along=false,against=false
      for(const k of surveyed){
        let best=Infinity,sign=0
        const x=(k.x0+k.x1)/2,z=(k.z0+k.z1)/2
        for(let i=2;i<p.length;i+=2){
          const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],d=dx*dx+dz*dz
          const t=d?Math.max(0,Math.min(1,((x-p[i-2])*dx+(z-p[i-1])*dz)/d)):0
          const off=(p[i-2]+dx*t-x)**2+(p[i-1]+dz*t-z)**2
          if(off<best){best=off;sign=dx*(k.x1-k.x0)+dz*(k.z1-k.z0)}
        }
        if(sign>0)along=true
        else against=true
      }
      one=along!==against
      speed=Math.max(...surveyed.map(k=>k.v))
    }else{
      one=fast||ring||large&&!name||!!name&&divided(row)
      speed=(large?name?50:60:40)/3.6
    }
    if(facts)speed=facts[1]/3.6
    if(ring)speed=Math.min(speed,8.3)
    return {p,rank:fast?5:large?name?4:3:surveyed&&speed>10?2:1,speed,oneway:one,
      daily:facts?.[0]??(large?name?9000:7000:surveyed&&speed>10?4500:1400),
      forward:fast&&!ring?2:1,back:one?0:1,bridge:bridges.has(id),ring}
  })
}

// Rows packed with a newer city: [rank, flags, forward, back, km/h, daily, x, z, ...]
// with vertices in decimetres, each a difference from the one before.
// Higher flags tell of a tunnel, who may drive each way, the bus lanes and their hours. docs/region-traffic.md lists them.
const ONEWAY=1,BRIDGE=2,RING=4,TUNNEL=8,CARS=0b1001<<4,RIGHTS=0b111111<<4
const buses=400       // vehicles a day in a street without cars
/** One road of the source map: name, class, flags, lanes each way, km/h or 0, and its line in decimetres. */
export type Road=readonly [string|null,string,number,number,number,number,readonly (readonly [number,number])[]]
export const estimatedDaily=[1400,4500,7000,9000,40000] as const
export function packRoads(roads:readonly Road[]):number[][]{
  return roads.map(([name,kind,flags,forward,back,posted,line])=>{
    const ring=!!(flags&RING),link=kind.endsWith('_link'),road=link?kind.slice(0,-5):kind,facts=!link&&name?counted[name]:undefined
    const wide=road==='motorway'||road==='trunk',large=wide||road==='primary'||road==='secondary'
    const fast=wide&&!link&&!ring&&(road==='motorway'||!!name&&motorway.test(name))
    const rank=fast?5:large?link?3:4:road==='tertiary'?2:1
    // Smaller roads get no extra lanes. Theirs are mostly for parking or turning.
    const most=ring?1:[1,2,2,3,4][rank-1],speed=posted||facts?.[1]||(large?link?60:50:40)
    const row=[rank,flags,Math.min(most,forward),Math.min(most,back),ring?Math.min(30,speed):speed,
      flags&RIGHTS&&!(flags&CARS)?buses:facts?.[0]??estimatedDaily[rank-1]]
    return [...row,...packLine(line)]
  })
}
/** A line as its first point and the way from each point to the next. */
export function packLine(line:readonly (readonly [number,number])[]):number[]{
  return line.flatMap(([x,z],i)=>i?[x-line[i-1][0],z-line[i-1][1]]:[x,z])
}
/** The rows of a city behind their lengths, ready to hand to a worker. */
export function flatWays(traffic:unknown,streets:boolean):Int32Array<ArrayBuffer>|undefined{
  if(!record(traffic)||!list(traffic.ways))return
  const out:number[]=[];
  [...traffic.ways,...list(traffic.access)?traffic.access:[]].forEach((row:unknown,i)=>{
    if(!list(row)||row.length<10||row.length%2||!row.every(finite))throw Error('Invalid road row '+i)
    if(!streets&&(row as number[])[0]<3)return
    out.push(row.length)
    for(const v of row as number[])out.push(v)
  })
  return Int32Array.from(out)
}
export function packedWays(rows:Int32Array):Way[]{
  const ways:Way[]=[]
  for(let i=0,end:number;i<rows.length;i=end){
    end=i+1+rows[i]
    const [rank,flags,forward,back,speed,daily]=rows.subarray(i+1,i+7),p:number[]=[]
    let x=0,z=0
    for(let j=i+7;j<end;j+=2)p.push((x+=rows[j])/10,(z+=rows[j+1])/10)
    // Rows of an older city do not say who may drive. All were for cars.
    const r=flags&RIGHTS?flags>>4:0b11011
    ways.push({p,rank,speed:speed/3.6,daily,oneway:!!(flags&ONEWAY),forward,back,bridge:!!(flags&BRIDGE),tunnel:!!(flags&TUNNEL),ring:!!(flags&RING),open:r&1|r>>2&2|r<<1&4|r>>1&8})
  }
  return ways
}
