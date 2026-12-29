// What reaches into the outline of a moving vehicle: trams, commuter trains, the open-air Metro and lorries.
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import type {MetroData} from '../../web/travel/metro/data.js'
import {World,triangles,type Point} from './ground.mjs'
import {list,numbers,record} from '../waychecks/paths.mjs'
import {createRata} from '../../web/stations/rail/index.js'
import {easternScenery} from '../../web/scene/east-scenery.js'
import {tunnelMouths} from '../../web/stations/metro/mellunmaki/clearance.js'
import {kontula,mellunmaki,myllypuro,stationPlan,stationRoom} from '../../web/stations/metro/mellunmaki/plan.js'

export type Mode='tram'|'train'|'metro'|'lorry'
// Half width, and from which height to which above the rails or the road. Kerbs and platforms may come up to the side.
const OUTLINE:Record<Mode,readonly [half:number,low:number,high:number]>={tram:[1.15,.35,3.5],train:[1.5,.65,4.3],metro:[1.5,.5,3.6],lorry:[1.15,.4,3.9]}
const PACE=2,CELL=8,MOUTH=30
const METRO=['trunk/metro.rc','vuosaari.json','mellunmaki.json']

/** How close to the middle a triangle comes inside the outline, in the frame of the vehicle. `half` when it stays out. */
export function reach(q:ArrayLike<number>,k:number,[x,y,z]:Point,tx:number,tz:number,[half,low,high]:readonly [number,number,number]){
  let row:number[][]=[]
  for(let i=k;i<k+9;i+=3){
    const dx=q[i]-x,dz=q[i+2]-z
    row.push([dz*tx-dx*tz,q[i+1]-y,dx*tx+dz*tz])
  }
  for(const [axis,sign,limit] of [[1,1,low],[1,-1,-high],[2,1,-PACE/2],[2,-1,-PACE/2],[0,1,-half],[0,-1,-half]] as const){
    const next:number[][]=[]
    for(let i=0;i<row.length;i++){
      const p=row[i],r=row[(i+1)%row.length],d=sign*p[axis]-limit,e=sign*r[axis]-limit
      if(d>=0)next.push(p)
      if(d*e<0){const t=d/(d-e);next.push(p.map((v,n)=>v+(r[n]-v)*t))}
    }
    row=next
    if(!row.length)return half
  }
  const xs=row.map(p=>p[0])
  return Math.min(...xs)<=0&&Math.max(...xs)>=0?0:Math.min(...xs.map(Math.abs))
}

/** Triangles in square bins, with what they belong to. */
class Mass{
  private readonly bins=new Map<number,[string,ArrayLike<number>,number][]>()
  add(what:string,q:ArrayLike<number>){
    for(let k=0;k+8<q.length;k+=9){
      const i0=Math.floor(Math.min(q[k],q[k+3],q[k+6])/CELL),i1=Math.floor(Math.max(q[k],q[k+3],q[k+6])/CELL)
      const j0=Math.floor(Math.min(q[k+2],q[k+5],q[k+8])/CELL),j1=Math.floor(Math.max(q[k+2],q[k+5],q[k+8])/CELL)
      for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
        const key=i+65536*j,row=this.bins.get(key)
        if(row)row.push([what,q,k])
        else this.bins.set(key,[[what,q,k]])
      }
    }
  }
  *near(x:number,z:number,out:number){
    const seen=new Set<number>()
    for(const a of [x-out,x+out])for(const b of [z-out,z+out]){
      const key=Math.floor(a/CELL)+65536*Math.floor(b/CELL)
      if(seen.has(key))continue
      seen.add(key)
      yield* this.bins.get(key)??[]
    }
  }
}

const quad=(a:Point,b:Point,c:Point,d:Point)=>[...a,...b,...c,...a,...c,...d]
const isPoints=(value:unknown):value is Point[]=>list(value)&&value.every(p=>numbers(p)&&p.length>2)

function tileMass(world:World,key:string){
  const out=new Mass(),[i,k]=key.split('_').map(Number),tile=world.tile(i*192+1,k*192+1)
  if(!tile)return out
  for(const b of tile.buildings)if(!world.own.has(b.id))
    // Corners count in centimetres from the middle of the tile.
    out.add('house '+b.id,Float64Array.from(b.tri,(n,at)=>n*.01+(at%3===0?tile.x+96:at%3===2?tile.z+96:0)))
  for(const f of world.fences(i*192+1,k*192+1)?.all??[]){
    const [p,q,r,s]:Point[]=[[f.a[0],f.low[0],f.a[1]],[f.b[0],f.low[1],f.b[1]],[f.b[0],f.high[1],f.b[1]],[f.a[0],f.high[0],f.a[1]]]
    out.add(f.kind+' '+f.id,quad(p,q,r,s))
  }
  const post=(what:string,x:number,y:number,z:number,r:number,h:number)=>
    out.add(what,[...quad([x-r,y,z-r],[x+r,y,z+r],[x+r,y+h,z+r],[x-r,y+h,z-r]),...quad([x-r,y,z+r],[x+r,y,z-r],[x+r,y+h,z-r],[x-r,y+h,z+r])])
  for(const [x,y,z,height,kind,,id] of tile.plants)if(height>1.2)post('tree '+(id??kind),x,y,z,.12,Math.min(height,3))
  for(const [kind,x,y,z,,,id] of tile.props)post(kind+' '+id,x,y,z,kind==='parked_car'?.8:.06,kind==='light'?4:1)
  return out
}

/** Decks from paths.rc: the surface, the underside and the sides. */
export function decks(paths:Record<string,unknown>){
  const out=new Mass()
  for(const deck of list(paths.crossings)?paths.crossings:[]){
    if(!record(deck))continue
    const name='bridge '+String(deck.way),depth=Number(deck.depth)||.4
    for(const face of list(deck.faces)?deck.faces:[]){
      const corners=list(face)?face[2]:null
      if(numbers(corners))for(const drop of [0,depth])out.add(name,corners.map((n,i)=>i%3===1?n-drop:n))
    }
    for(const wall of list(deck.walls)?deck.walls:[]){
      const [a,b,foot]=list(wall)?wall:[]
      // The last number is the height of the foot, not how far the wall comes down.
      if(isPoints([a,b])&&typeof foot==='number'){
        const [p,q]=[a,b] as Point[]
        out.add(name,quad(p,q,[q[0],foot,q[2]],[p[0],foot,p[2]]))
      }
    }
  }
  return out
}

/** `opens` tells where the game takes the ground out of a tunnel mouth or a station. `deep` is a tunnel, which only models can block. */
interface Sample {mode:Mode;line:string;at:Point;tx:number;tz:number;opens?:(at:Point)=>boolean;deep?:boolean}
/** Every two metres of track and street that a vehicle uses, once. */
function* samples(world:World,wanted:(key:string)=>boolean):Generator<Sample>{
  const seen=new Set<string>()
  function* along(mode:Mode,line:string,points:readonly (readonly number[])[],opens?:Sample['opens'],deep=false):Generator<Sample>{
    let rest=0
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],d=Math.hypot(b[0]-a[0],b[2]-a[2])
      if(!d)continue
      const tx=(b[0]-a[0])/d,tz=(b[2]-a[2])/d
      let s=rest
      for(;s<d;s+=PACE){
        const at=[0,1,2].map(n=>a[n]+(b[n]-a[n])*s/d) as Point
        if(!wanted(Math.floor(at[0]/192)+'_'+Math.floor(at[2]/192)))continue
        const id=mode+[at[0]/1.2,at[1]/2,at[2]/1.2].map(Math.round).join()
        if(seen.has(id))continue
        seen.add(id)
        yield {mode,line,at,tx,tz,opens,deep}
      }
      rest=s-d
    }
  }
  for(const [key,r] of Object.entries(world.routes))
    // Beyond the last served stop a line may run on out of the map.
    if(key.indexOf('-')>0)yield* along(r.vehicle==='sm5'?'train':'tram',r.line??key,[...r.points])
  for(const file of METRO.filter(f=>existsSync(join(world.city,f)))){
    const {directions,stations}=world.read(file) as MetroData
    const rooms=file==='mellunmaki.json'?stations.filter(s=>[myllypuro,kontula,mellunmaki].includes(s.id)).map(s=>stationRoom(stationPlan(s))):[]
    const cuts=[...tunnelMouths(directions),...rooms],opens=(at:Point)=>cuts.some(cut=>cut.contains(at))
    for(const {points,corridorSections=[]} of directions)for(const [n,{kind,fromS,toS}] of corridorSections.entries()){
      const between=(from:number,to:number)=>points.filter(([s])=>s>=from&&s<=to).map(p=>p.slice(1))
      if(kind!=='covered')yield* along('metro','M',between(fromS,toS),opens)
      else{
        // The hill over a tunnel stays, but none of it may hang into the mouth.
        const open=(at:number)=>corridorSections[at]&&corridorSections[at].kind!=='covered'
        if(open(n-1))yield* along('metro','M',between(fromS,Math.min(toS,fromS+MOUTH)),opens)
        if(open(n+1))yield* along('metro','M',between(Math.max(fromS,toS-MOUTH),toS),opens)
        yield* along('metro','M',between(fromS,toS),undefined,true)
      }
    }
  }
  const traffic=existsSync(join(world.city,'traffic.rc'))?world.read('traffic.rc'):undefined,modes=record(traffic)&&record(traffic.modes)?traffic.modes:{}
  for(const row of [...list(modes.car)?modes.car:[],...list(modes.bus)?modes.bus:[]])if(record(row)&&isPoints(row.p))yield* along('lorry','w'+String(row.w),row.p)
}

/** Both tunnel builders leave space for all four tracks at the fork, as in prepareEast. */
export function easternModels(branches:readonly {name:'mellunmaki'|'vuosaari';data:MetroData}[],each:Parameters<typeof triangles>[1]){
  const tracks=branches.flatMap(({data})=>data.directions)
  for(const {name,data} of branches){
    // Scenery removes the trunk sections from the joined route. Supply a matching prefix or suffix.
    const west=data.directions.map(d=>({...d,corridorSections:d.corridorSections!.slice(0,1)}))
    const joined=data.directions.map((d,i)=>({...d,corridorSections:d.id?[...d.corridorSections!,...west[i].corridorSections]:[...west[i].corridorSections,...d.corridorSections!]}))
    const {group,doors}=easternScenery(name,{...data,surroundings:undefined},joined,west,false,tracks)
    for(const root of new Set([group,...doors.map(d=>d.group)]))triangles(root,each)
  }
}

export function clearance(world:World,cells:ReadonlySet<string>,all:boolean,report:(row:object)=>void){
  const byTile=new Map<string,Sample[]>(),count:Record<string,number>={}
  for(const s of samples(world,key=>(all||cells.has(key))&&world.ground.keys.has(key))){
    const key=Math.floor(s.at[0]/192)+'_'+Math.floor(s.at[2]/192),row=byTile.get(key)
    if(row)row.push(s)
    else byTile.set(key,[s])
  }
  let models:{deck:Mass;model:Mass;under(x:number,z:number):boolean}|undefined
  const drawn=()=>{
    const deck=decks(world.paths),model=new Mass()
    const rail=world.paths.rata as Record<string,unknown>|undefined
    const whole=rail&&createRata(world.paths as Parameters<typeof createRata>[0])
    if(whole)triangles(whole.group,(name,corners)=>model.add('station '+name,corners))
    const branches=(['mellunmaki','vuosaari'] as const).flatMap(name=>existsSync(join(world.city,name+'.json'))?
      [{name,data:world.read(name+'.json') as MetroData}]:[])
    easternModels(branches,(part,corners)=>model.add('model '+part,corners))
    const airport=record(rail?.airportTunnel)?rail.airportTunnel:{}
    // The ground over tunnels and rock stations stays. Their own models are measured instead.
    const bores=[...list(airport.tubes)?airport.tubes:[],...['airport','aviapolis'].map(n=>airport[n]),...list(rail?.kivisto)?rail.kivisto:[],rail?.rockStation,
      ...(list(rail?.tunnels)?rail.tunnels:[]).map(t=>record(t)?t.points:null)].filter(isPoints)
    const under=(x:number,z:number)=>bores.some(line=>line.some((b,i)=>{
      if(!i)return false
      const a=line[i-1],u=b[0]-a[0],v=b[2]-a[2],t=Math.min(1,Math.max(0,((x-a[0])*u+(z-a[2])*v)/(u*u+v*v||1)))
      return Math.hypot(x-a[0]-t*u,z-a[2]-t*v)<12
    }))
    return {deck,model,under}
  }
  return {tiles:[...byTile.keys()],count,run(keys:readonly string[]){
    const {deck,model,under}=models??=drawn(),cache=new Map<string,Mass>()
    const solids=(key:string)=>{
      let out=cache.get(key)
      if(!out){
        if(cache.size>30)cache.delete(cache.keys().next().value!)
        cache.set(key,out=tileMass(world,key))
      }
      return out
    }
    for(const key of keys)for(const {mode,line,at,tx,tz,opens,deep} of byTile.get(key)!){
      count[mode]=(count[mode]??0)+1
      const outline=OUTLINE[mode],[half,low,high]=outline,[x,y,z]=at,found=new Map<string,number>()
      const masses=new Set([x-3,x+3].flatMap(a=>[z-3,z+3].map(b=>Math.floor(a/192)+'_'+Math.floor(b/192))))
      for(const mass of deep?[model]:[deck,model,...[...masses].filter(k=>world.ground.keys.has(k)).map(solids)])for(const [what,q,k] of mass.near(x,z,half+1)){
        const got=half-reach(q,k,at,tx,tz,outline)
        if(got>.03)found.set(what,Math.max(found.get(what)??0,got))
      }
      const over=deep?0:Math.max(...[-half*.9,0,half*.9].map(r=>{
        const a=x-tz*r,b=z+tx*r,ground=world.bare(a,b)
        return mode==='metro'&&(ground>y+high||opens?.([a,ground,b]))?-Infinity:ground-y
      }))
      // A street in a tunnel keeps the hill above it, and a deck carries what it carries.
      const roofed=over>3.5&&(mode==='train'?under(x,z):!!world.ground.levels.secondary(x,z,y)||mode==='lorry')
      if(over>low&&!roofed&&!(mode==='train'&&under(x,z)))found.set('ground',over)
      for(const [what,size] of found)report({t:'clear',mode,line,what,size:+size.toFixed(2),at:at.map(v=>+v.toFixed(2))})
    }
  }}
}
