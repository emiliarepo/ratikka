// Looks for the ways out from a train, boards the next one and rides the lifts of the station.
// Evaluated as an async function by Playwright in the live ?qa page.
type ExitsPoint={x:number;y:number;z:number}
type ExitsWay={name:string;x:number;z:number;y?:number|null;lift?:boolean}
type ExitsPose={x:number;z:number;tx:number;tz:number}
type ExitsLift={pose:ExitsPose;r:number;s:number;side:number;top:number;bottom:number;middle?:number|null;same?:boolean}
type ExitsEntry={key:string;s:number;stop:number;doors?:number}
type ExitsRoute={vehicle?:string;passing?:boolean;stops:{name:string;code?:string;s:number}[]}
type ExitsGame={
  clock:number;key:string;mode:string;stop:number;walker:ExitsPoint|null;traffic:ExitsEntry[]
  routes:Record<string,ExitsRoute>
  table:{next(key:string,index:number,time:number):{run:{uid:string;arrive:number[]};offset:number}[]}
  interior:{landing(route:ExitsRoute,entry:ExitsEntry,ground:ExitsGround,door:number):ExitsPoint|undefined}
  ground:ExitsGround
  alight():boolean;wait():boolean;board():boolean;boardable():ExitsEntry|null
}
type ExitsGround={
  move(p:ExitsPoint,dx:number,dz:number):boolean
  surface(x:number,z:number,y:number):{kind:string}
  rata:{lift(p:ExitsPoint,apply?:boolean):{handled?:boolean}|undefined;advanceStreetLifts(p:ExitsPoint,dt:number):void}
}
type ExitsApp={loading:boolean;game:ExitsGame;start(trip:object):Promise<void>}
type ExitsInput={key:string;name:string;time:number;exits:ExitsWay[];lifts:ExitsLift[];ride:boolean}

async ({key,name,time,exits,lifts,ride}:ExitsInput) => {
  const app=(window as Window&typeof globalThis&{ratikka:ExitsApp}).ratikka,g=app.game,{ground}=g
  const faults:string[]=[]
  const index=g.routes[key].stops.findIndex(s=>s.name===name)
  if(index<0)throw Error(key+' does not stop at '+name)
  const {run,offset}=g.table.next(key,0,time)[0]
  app.loading=false
  await app.start({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,offset,index,
    s:g.routes[key].stops[index].s,view:'aisle'})
  app.loading=true
  if(!g.alight()||!g.walker)throw Error(key+' cannot get off at '+name)
  const arrival=g.key,start={x:g.walker.x,y:g.walker.y,z:g.walker.z}

  // Every step is the game's own. A place is a square of the floor on one level. The walker
  // goes on from the place closest to the exit, so it leaves most of the town alone. The answer is
  // how near it came, or nothing once it is there.
  const step=.35,most=1e6,rails=/^(tracks?|rails?|ballast)$/
  type Place=ExitsPoint&{m:number;n:number}
  let places=0
  const miss=(from:ExitsPoint[],{x:u,z:w,y:floor}:{x:number;z:number;y?:number|null})=>{
    const seen=new Set<string>(),rows:Place[][]=[],near={d:Infinity,y:0}
    let low=0
    const add=(p:Place)=>{
      const key=p.m+','+p.n+','+Math.round(p.y/1.6)
      if(seen.has(key)||rails.test(ground.surface(p.x,p.z,p.y).kind))return
      seen.add(key);places++
      const row=Math.floor(Math.hypot(p.x-u,p.z-w)+3*Math.abs(p.y-(floor??p.y)))
      ;(rows[row]??=[]).push(p)
      low=Math.min(low,row)
    }
    for(const p of from)add({...p,m:Math.round((p.x-start.x)/step),n:Math.round((p.z-start.z)/step)})
    while(low<rows.length&&seen.size<most){
      const c=rows[low]?.pop()
      if(!c){low++;continue}
      const d=Math.hypot(c.x-u,c.z-w)
      if(d<near.d)Object.assign(near,{d,y:c.y})
      if(d<.6&&(floor==null||Math.abs(c.y-floor)<.5))return
      for(const [dm,dn] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const m=c.m+dm,n=c.n+dn,x=start.x+m*step,z=start.z+n*step,q={x:c.x,y:c.y,z:c.z}
        if(ground.move(q,x-q.x,z-q.z)&&Math.hypot(q.x-x,q.z-z)<.03)add({...q,m,n})
      }
    }
    return near
  }
  const door=({pose:o,r,s,side}:ExitsLift,d:number)=>({x:o.x-r*o.tz+(s+side*d)*o.tx,z:o.z+r*o.tx+(s+side*d)*o.tz})
  const began=performance.now(),below=lifts.map(l=>({...door(l,l.same?1.9:-1.9),y:l.bottom}))
  for(const e of exits){
    const near=miss(e.lift?below:[start],e)
    if(near)faults.push(`${e.name}: not reached, nearest ${near.d.toFixed(1)} m away at height ${near.y.toFixed(2)}`)
  }

  // Back at the train: the next one may be another line of this platform, or stand at its other edge.
  g.walker=Object.assign(g.walker,start)
  const {code}=g.routes[key].stops[index]
  if(!g.wait())faults.push('no next train')
  else{
    if(!g.boardable())for(const entry of g.traffic){
      const route=g.routes[entry.key],stop=route.stops[entry.stop]
      if(route.vehicle!=='sm5'||route.passing||!stop||!entry.doors)continue
      const to=g.interior.landing(route,entry,ground,0)
      if(!to||Math.hypot(to.x-start.x,to.z-start.z)>25||miss([start],to))continue
      Object.assign(g.walker,{x:to.x,y:to.y,z:to.z})
      if(g.boardable())break
      Object.assign(g.walker,start)
    }
    if(!g.board()||g.mode!=='ride')faults.push('cannot board the next train')
    else if(g.routes[g.key].stops[g.stop]?.name!==name)faults.push('boarded elsewhere, '+g.key)
  }

  for(const car of ride?lifts:[]){
    const {r,s,top,bottom,middle,same}=car,lift=`lift ${r},${s}`
    // One press rides to the next floor. With three floors a second one changes to the other.
    const lower=same?1:-1
    const rides:[presses:number,floor:number,out:number][]=middle==null?[[1,bottom,lower],[1,top,1]]:
      [[1,middle,-1],[1,bottom,1],[1,top,1],[2,bottom,1],[2,middle,-1],[2,top,1]]
    for(const hz of [15,60]){
      const p={...door(car,1.9),y:top}
      const walk=({x,z}:{x:number;z:number})=>{
        const n=Math.max(1,Math.ceil(Math.hypot(x-p.x,z-p.z)/.1)),dx=(x-p.x)/n,dz=(z-p.z)/n
        for(let i=0;i<n;i++)if(!ground.move(p,dx,dz))return false
        return true
      }
      for(const [presses,floor,out] of rides){
        const fault=()=>{
          if(!walk(door(car,0)))return 'blocked on the way in'
          for(let i=0;i<presses;i++)if(!ground.rata.lift(p,true)?.handled)return 'does not answer'
          for(let i=0;i<hz*12;i++)ground.rata.advanceStreetLifts(p,1/hz)
          if(Math.abs(p.y-floor)>.1)return `went to ${p.y.toFixed(2)}, not ${floor}`
          if(!walk(door(car,out*1.9)))return `blocked on the way out at ${floor}`
        }
        const found=fault()
        if(found){faults.push(`${lift} at ${hz} Hz: ${found}`);break}
      }
    }
  }
  return {faults,places,seconds:(performance.now()-began)/1000,arrival,from:[start.x,start.z,start.y],boarded:g.key}
}
