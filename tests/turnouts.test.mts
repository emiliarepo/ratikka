import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {Point} from '../web/core/route.js'
import {xyz} from '../web/render/mesh.js'
import {crowded,fittings,jointsAlong,planTurnouts,poseAt,sleeperAt,type MappedLine,type Track} from '../web/stations/rail/turnouts.js'
import {plainRail} from '../web/stations/rail/switch-rails.js'

type Plan=ReturnType<typeof planTurnouts>
type Quad=Point[]
const straight=(x:number,from=-120,to=120):MappedLine=>({points:Array.from({length:25},(_,i):Point=>[x,5,from+(to-from)*i/24])})
const end=(line:MappedLine,at:number)=>line.points.at(at)!
/** A mapped link between two tracks 4.5 m apart, cut 1 m short of each like the packed city. */
const link=(from:number,to:number,z:number):MappedLine=>{
  const u=1/4.5,at=(t:number):Point=>[from+(to-from)*t,5,z+40*t]
  return {points:[at(u),at(.5),at(1-u)]}
}

/** The heads of the rails near one place, seen from above. */
function heads(plan:Plan,x:number,z:number,reach:number){
  const quads:Quad[]=[],near=(p:Point)=>Math.hypot(p[0]-x,p[2]-z)<reach
  for(const track of plan.tracks)for(let i=1;i<track.p.length;i++){
    const s=track.s[i-1],n=track.s[i]-s
    if(n<.001||!near(track.p[i-1])&&!near(track.p[i]))continue
    for(const side of [-1,1])for(const [u,v] of plainRail(track,jointsAlong(track,s,n),s,n,side)){
      const a=poseAt(track,s+u*n),b=poseAt(track,s+v*n)
      quads.push([xyz(a,side*.724),xyz(a,side*.8),xyz(b,side*.8),xyz(b,side*.724)])
    }
  }
  for(const joint of plan.joints)if(near(joint.at))for(const f of fittings(joint).strips){
    if(!f.guard||!crowded(joint,f.guard))quads.push([xyz(f.a,f.l),xyz(f.a,f.r),xyz(f.b,f.r1),xyz(f.b,f.l1)])
  }
  return quads
}
const covers=(q:Quad,[x,,z]:Point)=>{
  let side=0
  for(let i=0;i<4;i++){
    const a=q[i],b=q[(i+1)%4],turn=(b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0])
    if(Math.abs(turn)<1e-9)continue
    if(side&&Math.sign(turn)!==side)return false
    side=Math.sign(turn)
  }
  return true
}
/** Places where a rail stands in the way of a wheel flange. */
function blocked(quads:readonly Quad[],track:Track,from:number,to:number){
  const found:number[]=[]
  for(let s=from;s<to;s+=.1)for(const side of [-1,1])for(const r of [.69,.715]){
    const p=xyz(poseAt(track,s),side*r)
    if(quads.some(q=>covers(q,p)))found.push(+s.toFixed(1))
  }
  return found
}
/** The longest stretch where a wheel has no rail under it. */
function gap(quads:readonly Quad[],track:Track,from:number,to:number){
  let worst=0
  for(const side of [-1,1]){
    let run=0
    for(let s=from;s<to;s+=.05){
      const a=poseAt(track,s)
      run=[.735,.755,.775,.79].some(r=>quads.some(q=>covers(q,xyz(a,side*r))))?0:run+.05
      worst=Math.max(worst,run)
    }
  }
  return worst
}
/** Track ends that run at another track and stop beside it. */
function abrupt(plan:Plan){
  const found:string[]=[],cells=new Map<string,{track:Track,i:number}[]>()
  const cell=(x:number,z:number)=>Math.floor(x/32)+' '+Math.floor(z/32)
  for(const track of plan.tracks)for(let i=1;i<track.p.length;i++){
    const [x,,z]=track.p[i-1],k=cell(x,z),row=cells.get(k)
    if(row)row.push({track,i})
    else cells.set(k,[{track,i}])
  }
  for(const track of plan.tracks)for(const head of [true,false]){
    if(plan.joints.some(j=>j.toe&&j.branch===track&&j.shape.turn>0===head))continue
    const length=track.s.at(-1)!,p=track.p.at(head?0:-1)!,back=poseAt(track,head?Math.min(6,length):Math.max(0,length-6))
    const n=Math.hypot(p[0]-back.x,p[2]-back.z)||1,dx=(p[0]-back.x)/n,dz=(p[2]-back.z)/n
    for(const ox of [-32,0,32])for(const oz of [-32,0,32])for(const {track:other,i} of cells.get(cell(p[0]+ox,p[2]+oz))??[]){
      if(other===track)continue
      const a=other.p[i-1],b=other.p[i],m=other.s[i]-other.s[i-1]||1,tx=(b[0]-a[0])/m,tz=(b[2]-a[2])/m
      const t=(p[0]-a[0])*tx+(p[2]-a[2])*tz,y=(p[2]-a[2])*tx-(p[0]-a[0])*tz
      if(t<0||t>m||Math.abs(y)>2.6||Math.abs(a[1]+(b[1]-a[1])*t/m-p[1])>.4)continue
      const along=dx*tx+dz*tz,aside=dz*tx-dx*tz,s=other.s[i-1]+t,ahead=along>0?other.s.at(-1)!-s:s
      if(Math.abs(along)>.94&&ahead>Math.abs(y)/.12&&(Math.abs(y)<.3||aside*Math.sign(y)<-.012))found.push(p.map(v=>v.toFixed(1)).join())
    }
  }
  return found
}

for(const hand of [-1,1])for(const way of [-1,1])test(`a branch to the ${hand*way<0?'left':'right'} heading ${way<0?'north':'south'} gets a smooth switch`,()=>{
  const main=straight(0),branch:MappedLine={points:Array.from({length:11},(_,i):Point=>[hand*(1+i*.9),5,way*(9+i*8)])}
  const plan=planTurnouts([main,branch])
  assert.equal(plan.joints.length,1)
  assert.deepEqual(abrupt(plan),[])
  const [joint]=plan.joints
  assert.equal(joint.main.p.length<25,true)
  assert.ok(joint.toe&&joint.shape.samples.every((row,i)=>!i||Math.abs(row.y)>=Math.abs(joint.shape.samples[i-1].y)-1e-6))
  // The curve leaves the straight track without a kink and no sharper than a yard switch.
  const s=(u:number)=>joint.shape.turn>0?u:joint.branch.s.at(-1)!-u
  const angle=(u:number)=>{const p=poseAt(joint.branch,s(u));return Math.asin(Math.min(1,Math.abs(p.tx)/Math.hypot(p.tx,p.tz)))}
  assert.ok(angle(.5)<.01,String(angle(.5)))
  for(let u=4;u<40;u+=2)assert.ok(Math.abs(angle(u+2)-angle(u-2))/4<1/180,'radius at '+u)
  // Both ways through are open, apart from the blade that is set for the main track.
  const quads=heads(plan,0,0,400),toe=joint.shape.samples[0].main
  assert.deepEqual(blocked(quads,joint.main,1,joint.main.s.at(-1)!-1),[])
  const length=joint.branch.s.at(-1)!
  assert.deepEqual(joint.shape.turn>0?blocked(quads,joint.branch,9,length-1):blocked(quads,joint.branch,1,length-9),[])
  assert.ok(gap(quads,joint.main,1,joint.main.s.at(-1)!-1)<1.2)
  assert.ok(gap(quads,joint.branch,1,length-1)<1.2)
  assert.ok(toe>0)
  // One set of long sleepers carries both tracks until they part.
  const middle=joint.shape.samples.find(row=>Math.abs(row.y)>1.4)!
  assert.equal(sleeperAt(joint.branch,middle.branch),null)
  const tie=sleeperAt(joint.main,middle.main)!
  assert.ok(tie.long&&tie.hi-tie.lo>3.9&&tie.hi-tie.lo<4.2)
  assert.equal(sleeperAt(joint.main,2)?.long,false)
})

test('a crossover joins two tracks and leaves a plain neighbour alone',()=>{
  const plan=planTurnouts([straight(0),straight(4.5),straight(9),link(0,4.5,-20)])
  assert.equal(plan.joints.length,2)
  assert.deepEqual(abrupt(plan),[])
  const plain=plan.tracks.find(t=>t.p[0][0]===9)!
  assert.equal(plain.joints.length,0)
  assert.equal(plain.p.length<25,true)
  const quads=heads(plan,2,0,400)
  for(const {main} of plan.joints)assert.deepEqual(blocked(quads,main,1,239),[])
  // The sleepers of the two tracks meet without running through each other's rails.
  for(let z=-60;z<60;z+=.65){
    const [a,b]=[0,4.5].map(x=>sleeperAt(plan.tracks.find(t=>t.p[0][0]===x&&t.joints[0]?.main===t)!,z+120)!)
    assert.ok(a.hi<=4.5-.762&&4.5+b.lo>=.762,`${z} ${a.hi} ${b.lo}`)
  }
})

test('a double crossover has four switches and a crossing between them',()=>{
  const plan=planTurnouts([straight(0),straight(4.5),link(0,4.5,-20),link(4.5,0,-20)])
  assert.equal(plan.joints.filter(j=>j.toe).length,4)
  assert.equal(plan.joints.filter(j=>!j.toe).length,1)
  assert.deepEqual(abrupt(plan),[])
  const quads=heads(plan,2,0,400)
  for(const main of new Set(plan.joints.filter(j=>j.toe).map(j=>j.main)))assert.deepEqual(blocked(quads,main,1,239),[])
  const cross=plan.joints.find(j=>!j.toe)!
  for(const [track,on] of [[cross.main,'main'],[cross.branch,'branch']] as const){
    const s=cross.shape.samples.find(row=>Math.abs(row.y)<.2)![on]
    assert.deepEqual(blocked(quads,track,s-6,s+6),[])
    assert.ok(gap(quads,track,s-6,s+6)<1.3)
  }
})

test('separate levels, parallel tracks and small gaps in the map are not switches',()=>{
  const above=link(0,4.5,-20)
  for(const p of above.points)p[1]=8
  assert.equal(planTurnouts([straight(0),above]).joints.length,0)
  assert.equal(planTurnouts([straight(0),straight(2.2,-60,60)]).joints.length,0)
  const joined=planTurnouts([straight(0,-120,0),straight(0,2,120)])
  assert.equal(joined.tracks.length,1)
  assert.equal(joined.joints.length,0)
})

const city=process.env.RATIKKA_CITY??'web/city'
const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null
const points=(v:unknown):v is Point[]=>Array.isArray(v)&&v.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))
const mapped=(v:unknown):v is MappedLine=>record(v)&&points(v.points)
// Places where a bend at a switch still moves the track further from the train's own line, with how far it may be.
const KNOWN=[[-10318.9,-5280.1,.053],[136,-5711,.07]] as const
test('no railway track in the packed city ends beside another one',t=>{
  if(!existsSync(city+'/paths.rc'))return t.skip('No local city')
  const paths:unknown=JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString())
  if(!record(paths)||!record(paths.rata)||!Array.isArray(paths.rata.lines))return t.skip('No railway')
  const lines=paths.rata.lines.filter(mapped)
  assert.equal(lines.length,paths.rata.lines.length)
  const routes=record(paths.routes)?Object.values(paths.routes).flatMap(r=>record(r)&&r.vehicle==='sm5'&&points(r.points)?[r.points]:[]):[]
  const plan=planTurnouts(lines,routes)
  if(routes.length)assert.ok(plan.joints.length>400,String(plan.joints.length))
  assert.deepEqual(abrupt(plan),[])

  // Trains stay on the rails in both directions, whatever the simulation step.
  type Bit=[Point,Point]
  const index=(paths:readonly (readonly Point[])[])=>{
    const cells=new Map<number,Bit[]>()
    for(const p of paths)for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/2)),seen=new Set<number>()
      for(let k=0;k<=n;k++){
        const cell=Math.floor((a[0]+(b[0]-a[0])*k/n)/16)*65536+Math.floor((a[2]+(b[2]-a[2])*k/n)/16)
        if(seen.has(cell))continue
        seen.add(cell)
        const row=cells.get(cell)
        if(row)row.push([a,b])
        else cells.set(cell,[[a,b]])
      }
    }
    return ([x,,z]:Point)=>{
      let best=Infinity
      const seen=new Set<number>()
      for(const ox of [-2,2])for(const oz of [-2,2])seen.add(Math.floor((x+ox)/16)*65536+Math.floor((z+oz)/16))
      for(const cell of seen)for(const [a,b] of cells.get(cell)??[]){
        const dx=b[0]-a[0],dz=b[2]-a[2],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)))
        best=Math.min(best,Math.hypot(a[0]+dx*u-x,a[2]+dz*u-z))
      }
      return best
    }
  }
  const before=index(lines.map(l=>l.points)),after=index(plan.tracks.map(l=>l.p))
  for(const route of routes)for(const hz of [15,60]){
    // 80 km/h, sampled over whole seconds spread along the line.
    const step=22/hz/2
    for(let from=100;from<route.length-60;from+=hz===15?40:160)for(let n=0;n<hz;n+=hz===15?3:6){
      const v=from+n*step,i=Math.floor(v),a=route[i],b=route[i+1],t=v-i
      const p:Point=[a[0]+(b[0]-a[0])*t,a[1],a[2]+(b[2]-a[2])*t],was=before(p)
      if(was>=1)continue
      const now=after(p),known=now>=was+.05&&KNOWN.find(([x,z])=>Math.hypot(x-p[0],z-p[2])<8)
      assert.ok(now<was+(known?known[2]:.05),`${p} ${was} ${now}`)
    }
  }
})
