"""Walk the requested route using the player’s ground and the live lift controls."""

WALK = r"""async ({routes,lifts,hz})=>{
 const {stepWalker}=await import('/core/stride.js')
 const ground=player.game.ground,rata=ground.rata,allCars=lifts
const pos=p=>[p.x,p.y,p.z]
const fmt=p=>pos(p).map(q=>q.toFixed(2)).join(',')
const horiz=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
const illegal=/^(tracks?|rails?|ballast|water)$/
const walkable=/^(platform|passage|steps|hall|lift|bridge|ramp|floor|stairs|station|deck)$/
const floor=p=>ground.surface(p.x,p.z,p.y)
function walk(path,reverse,hz,mode,row,wall){
 row.scanned=true;row.samples=[]
 const p={...path[reverse?path.length-1:0].p,bearing:0,pitch:0},v={x:0,z:0},dt=1/hz
 let maxDrop=0,ticks=0,metres=0,stairSteps=0,dropAt,stepAt,lifts=0,waiting=false
 const tick=(right=0,forward=0)=>{
   const {x,y,z}=p
   rata.advanceStreetLifts(p,dt)
   stepWalker(p,v,{right,forward},dt,ground)
   ticks++
   const sample=row.samples.at(-1)
   if(!sample||Math.hypot(p.x-sample[0],p.z-sample[2],p.y-sample[1])>=2)row.samples.push([...pos(p),floor(p).kind])
   if(!waiting){
     wall(x,y,z,p,row)
     const now=floor(p)
     if(illegal.test(now.kind))throw Error('crossed '+now.kind)
     if(now.kind==='steps'||now.kind==='escalator'||now.kind==='stairs'){stairSteps++;stepAt??=fmt(p)}
     if(y-p.y>maxDrop){maxDrop=y-p.y;dropAt=fmt(p)}
     if(Math.abs(y-p.y)>.41)throw Error('height jump '+(p.y-y).toFixed(2))
     metres+=Math.hypot(p.x-x,p.z-z)
   }
 }
 const go=(q,tol=.07)=>{
   let best=Infinity,stuck=0
   while(horiz(p,q)>tol){
     const d=horiz(p,q)
     if(d<best-.02){best=d;stuck=0}
     if(++stuck>hz*1.5||ticks>hz*900)throw Error('stuck aiming at '+fmt(q))
     const speed=Math.min(.91,d/Math.max(.22,dt*3.5))
     tick((q.x-p.x)*speed/d,(p.z-q.z)*speed/d)
   }
   if(Math.abs(p.y-q.y)>.43)throw Error('wrong floor, wanted '+fmt(q))
 }
 const brake=()=>{for(let k=0;k<hz*.28;k++)tick()}
 const ride=(a,b)=>{
   const car=allCars.find(lift=>lift.doors.includes(a))
   const stops=car.doors.map(d=>d.y).sort((a,b)=>b-a)
   const change=stops.length===3&&stops[(stops.indexOf(a.y)+1)%3]!==b.y

   go(a.lobby,.04);brake()
   if(rata.lift(p)?.label.startsWith('Call'))rata.lift(p,true)
   const outside={...p}
   const into={x:a.at.x-a.out.x*1.02,y:a.at.y,z:a.at.z-a.out.z*1.02}
   for(let i=0;i<100*hz;i++){
     const q={...p}
     if(ground.move(q,into.x-p.x,into.z-p.z))break
     if(i===100*hz-1)throw Error('closed lift '+(rata.lift(p)?.label||'no call'))
     tick()
   }
   go(into,.035);brake()
   waiting=true
   for(let count=0;count<5&&Math.abs(p.y-b.y)>.15;count++){
     if(!rata.lift(p,true)?.handled)throw Error('no lift action')
     if(change&&!rata.lift(p,true)?.handled)throw Error('button rejected')
     const y=p.y
     for(let i=0;i<hz*120;i++){
       tick()
       if(Math.abs(p.y-y)>.4&&rata.lift(p))break
       if(i===120*hz-1)throw Error('car did not arrive')
     }
   }
   if(Math.abs(p.y-b.y)>.16)throw Error('wrong landing')
   waiting=false
   go(b.lobby,.05)
   lifts++
 }
 try{
   for(let n=1;n<path.length;n++){
     const i=reverse?path.length-1-n:n
     const {lift}=path[reverse?i+1:i]
     if(lift)ride(reverse?lift.to:lift.from,reverse?lift.from:lift.to)
     else go(path[i].p,n===path.length-1?.03:.07)
   }
   brake()
   if(dist(p,path[reverse?0:path.length-1].p)>.48)throw Error('missed target')
   row.status=mode==='lift'&&stairSteps?'steps on lift route':'ok'
 }catch(e){row.status='stopped';row.reason=e.message}
 Object.assign(row,{end:pos(p),ticks,metres,lifts,stairSteps,drop:maxDrop,seconds:ticks/hz})
 if(stairSteps&&mode==='lift')row.stepAt=stepAt
 if(maxDrop>.4)row.dropAt=dropAt
}



function replay(r,hz,wall=()=>{}){
 const {fi,side,entrance,mode,direction,kind}=r
 const path=r.plan.map(([x,y,z])=>({p:{x,y,z}}))
 const trial={fi,side,entrance,mode,direction,kind,hz}
 for(let i=1;i<path.length;i++){
    const a=path[i-1].p,b=path[i].p
    if(Math.abs(b.y-a.y)<.9)continue
    for(const l of allCars){
     const from=l.doors.find(d=>dist(d.lobby,a)<.24),to=l.doors.find(d=>dist(d.lobby,b)<.24)
     if(from&&to){path[i].lift={from,to,name:l.name};break}
    }
    if(mode==='lift'&&!path[i].lift&&Math.abs(b.y-a.y)>Math.max(.9,.85*horiz(a,b)))return {...trial,status:'unknown lift',a,b}
 }
 walk(path,direction==='in',hz,mode,trial,wall)
 trial.offset=dist(path[direction==='in'?0:path.length-1].p,{x:trial.end[0],y:trial.end[1],z:trial.end[2]})
 return trial
}

 const walked=[]
 for(const r of routes){
  const missing=()=>r.plan.find(([x,y,z])=>ground.surface(x,z,y).missing)
  const pending=missing()
  if(pending){
   const xs=r.plan.map(p=>p[0]),zs=r.plan.map(p=>p[2])
   const x=(Math.min(...xs)+Math.max(...xs))/2,z=(Math.min(...zs)+Math.max(...zs))/2
   const dir=Math.hypot(pending[0]-x,pending[2]-z)||1
   await player.stage.city.prepare({x,z,tx:(pending[0]-x)/dir,tz:(pending[2]-z)/dir},()=>{},true)
  }
  const m=missing()
  const t=replay(r,hz)
  if(pending)t.loadedForWalk=pending
  if(m)t.stillMissing=m
  delete t.samples
  walked.push(t)
 }
 return walked
}"""
