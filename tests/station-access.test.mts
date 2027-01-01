import {mockCanvas} from './station-canvas.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Group,Mesh,PlaneGeometry,Raycaster,Vector3} from 'three'
import {section} from '../web/town/bridges/profile.js'
import {Ground,hydrate,levelPaths} from '../web/town/ground/spatial.js'
import {createRata} from '../web/stations/rail/index.js'
import {coastCrossings} from '../web/stations/rail/coast-crossings.js'
import {cutAround,finish,levelFaces} from '../web/stations/rail/ground-cuts.js'
import {Batch,paint,xyz,type Point} from '../web/render/mesh.js'
import {end,entrances,run} from '../web/stations/rail/airport-plan.js'
import {kivistoEntries} from '../web/stations/rail/kivisto-plan.js'
import {accessDeck} from '../web/stations/rail/access.js'

// City checks unpack the city in web/city.
const city=process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(`${city}/${name}.rc`)).toString())
const skip=!existsSync(city+'/paths.rc')&&'No local city'
interface Position {x:number,y:number,z:number}

/** Every railway station of the city, built at once. */
function world(){
  mockCanvas()
  const paths=read('paths'),rata=createRata(paths)
  assert.ok(rata&&levelPaths(paths)&&paths.crossings)
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),{...paths,crossings:coastCrossings(paths.crossings)},section)
  ground.rata=rata
  function open(x:number,z:number){
    const key=Math.floor(x/192)+'_'+Math.floor(z/192)
    if(ground.tiles.has(key)||!existsSync(`${city}/tiles/${key}.rc`))return
    const tile=hydrate(read('tiles/'+key) as Parameters<typeof hydrate>[0])
    // Houses that the map draws over stairs give way, as in the game.
    rata!.inTheWay(tile)
    tile.walls=rata!.openWalls(tile.walls)
    ground.tiles.set(key,tile)
  }
  rata.group.updateMatrixWorld(true)
  return {rata,ground,open}
}
let built:ReturnType<typeof world>|undefined
const stations=()=>built??=world()

function walk([x,y,z]:Point,[u,,v]:Point){
  const {open,ground}=stations()
  open(x,z)
  const p={x,y,z},n=Math.ceil(Math.hypot(u-x,v-z)/.04)
  for(let i=0;i<n;i++)if(!ground.move(p,(u-x)/n,(v-z)/n))return false
  return true
}

test('The three escalator lanes at Kivistö stay open between solid posts at both ends',{skip},()=>{
  for(const p of kivistoEntries)for(const d of [-1,1]){
    const h=d<0?0:p.street-p.y,s=d<0?-1:p.run+1.3
    for(const r of [-1.52,0,1.52])assert.ok(walk(xyz(p,r,h,s+d*1.25),xyz(p,r,h,s-d*1.45)),p.exit+' lane')
    for(const side of [-1,1]){
      const r=side*.86
      assert.ok(!walk(xyz(p,r-.63,h,s),xyz(p,r+.63,h,s)),p.exit+' indicator')
      assert.ok(!walk(xyz(p,side*2.5,h,s+d*1.1),xyz(p,side*2.5,h,s-d*.7)),p.exit+' outer post')
    }
  }
})

test('The ceiling follows both sides of each Kivistö lobby and leaves the stairs open',{skip},()=>{
  const {rata}=stations()
  const missing:string[]=[]
  for(const p of kivistoEntries)for(const side of [-1,1]){
    const closed=(r:number,s:number)=>{
      const eye=new Vector3(...xyz(p,side*r,5.4,s))
      return new Raycaster(eye,new Vector3(0,1,0),0,1.3).intersectObject(rata.group).length>0
    }
    for(const s of [-2,p.run/2,p.run,p.lift+1.9])
      if(!closed(3.35,s))missing.push(p.exit+' '+side+' at '+s)
    if(closed(2.35,p.run-4))missing.push(p.exit+' '+side+' over the escalator')
  }
  assert.deepEqual(missing,[])
})

test('The closed bridge at Kannelmäki stops a walker at the orange bars but leaves space beside them',{skip},()=>{
  const p={x:-3800.71,z:-7764.3,y:24.56,tx:-.841,tz:-Math.sqrt(1-.841**2)}
  for(const [side,r,s] of [[-1,-7.2,20],[1,8.4,26]]){
    const from=(along:number)=>xyz(p,r+side*1.1,0,s+along)
    for(const a of [-1.4,0,1.4])assert.ok(!walk(from(a),xyz(p,r-side*.3,0,s+a)))
    for(const a of [-2.7,2.7])assert.ok(walk(from(a),xyz(p,r-side*.3,0,s+a)))
    // From either platform the whole notice stands in front of the glass and the blue posts.
    for(const a of [-1.25,0,1.25]){
      const eye=new Vector3(...xyz(p,r-side*3,1.66,s+a)),out=new Vector3(-side*p.tz,0,side*p.tx)
      const [hit]=new Raycaster(eye,out,0,3).intersectObject(stations().rata.group)
      assert.ok(hit?.object instanceof Mesh&&hit.object.geometry instanceof PlaneGeometry,'bridge notice '+side+' at '+a)
    }
  }
})

test('Aviapolis gates keep all three lanes open and stop people at the posts',{skip},()=>{
  for(const entry of entrances.filter(e=>e.station==='Aviapolis')){
    const p=entry.flights.at(-1)!
    for(const r of [-1.6,0,1.6])assert.ok(walk(end(p,r,3),end(p,r,.2)),entry.name+' lane')
    for(const r of [-2.4,-.8,.8,2.4])for(const s of [.55,1.5])
      assert.ok(!walk(end(p,r-.6,s),end(p,r+.6,s)),entry.name+' post')
  }
})

test('The airport terminal has a clear escalator and door between solid posts and windows',{skip},()=>{
  const terminal=entrances.find(e=>e.name==='Lentoasema')!,{street}=terminal
  const p=terminal.flights.at(-1)!,q=run(street[1],street[2]),door=run(street[3],street[4])
  const {rata}=stations()
  for(const r of [-1.215,1.215]){
    const a=end(p,r,2.5),b=end(p,r,-2)
    assert.ok(walk(a,b),'way to the escalator')
    const eye=new Vector3(...a),dir=new Vector3(...b).sub(eye)
    eye.y+=1.1
    assert.equal(new Raycaster(eye,dir.normalize(),0,4.5).intersectObject(rata.group).length,0,'post across the steps')
  }
  for(const side of [-1,1])assert.ok(!walk(xyz(q,side*4.5,0,6.2),xyz(q,side*5.7,0,6.2)),'post beside the path')
  for(const r of [-4,4])assert.ok(!walk(end(p,r,1),end(p,r,-.7)),'wall beside the escalator')
  assert.ok(walk(xyz(q,3.3,0,-4),xyz(q,3.3,0,3)),'way from the lift')
  const overhead=new Raycaster(new Vector3(...xyz(q,3,1.66,-2)),new Vector3(0,1,0),0,3.7)
  assert.ok(overhead.intersectObject(rata.group).length,'ceiling above the lift landing')
  const lobby=run(street[2],street[3]),corner=end(q,-4,-4)
  assert.ok(walk(end(q,-4,-9),corner)&&walk(corner,xyz(lobby,-4,0,9)),'inside of the turn')
  for(const r of [-5,0,5])assert.equal(walk(xyz(door,r,0,-1),xyz(door,r,0,1)),r===0,'terminal door')
})

test('walkers go around the lift tower at Kera and the walls and fittings at Pasila',{skip},()=>{
  const c=Math.cos(.233),s=Math.sin(.233)
  const pasila=(u:number,v:number,y=31.94):Point=>[-700+u*c+v*s,y,-3133-u*s+v*c]
  const through:string[]=[]
  const blocked=(name:string,a:Point,b:Point)=>{if(walk(a,b))through.push(name)}
  blocked('Kera tower post',[-10462.94,26.9,-5240.99],[-10462.17,26.9,-5242.05])
  assert.ok(walk([-10462.14,26.9,-5240.99],[-10461.37,26.9,-5242.05]))
  blocked('lockers by tracks 9–11',pasila(-15.6,-120.45),pasila(-15,-120.45))
  blocked('shop column',pasila(56.48,-105.65),pasila(56.48,-104.79))
  blocked('stair wall',pasila(-13.1,-104.99),pasila(-10.7,-104.99))
  blocked('ramp wall',pasila(25,-350,21.2),pasila(26.64,-350,21.2))
  blocked('end of the ramp wall',pasila(23.32,-369.4,18),pasila(23.32,-368.95,18))
  assert.ok(walk(pasila(22.8,-369.3,18),pasila(24.2,-369.3,18)))
  blocked('underpass wall',pasila(23,-369.4,18),pasila(23,-368.63,18))
  const bottom=pasila(25,-371.8,18),top=pasila(25,-330,24.65)
  assert.ok(walk(bottom,top)&&walk(top,bottom))
  assert.deepEqual(through,[])
})

test('the sloping handrails at Pohjois-Haaga keep walkers on the stairs and leave both landings open',{skip},()=>{
  const s=.393,c=Math.sqrt(1-s*s)
  for(const side of [-1,1]){
    const at=(across:number,along:number,y:number):Point=>{
      const r=side*10.6+across
      return [-3453.93+c*r+s*along,y,-6747.62+s*r-c*along]
    }
    const foot=at(0,.4,22.94),head=at(0,16,28.81)
    assert.ok(walk(foot,head)&&walk(head,foot))
    assert.ok(walk(head,at(-side*1.9,16,28.81)))
    for(const edge of [-1,1]){
      assert.ok(walk(foot,at(edge*1.9,.4,22.94)))
      assert.ok(!walk(at(edge*.9,1.2,22.94),at(edge*1.9,1.2,22.94)))
    }
  }
})

test('there is room to turn between consecutive flights at Kera',{skip},()=>{
  assert.ok(walk([-10452.45,27.334,-5209.525],[-10453.507,27.334,-5209.113]))
  assert.ok(walk([-10454.12,33.755,-5213.805],[-10455.176,33.755,-5213.393]))
})

test('walkers keep clear of the stair frames and can pass between the legs under the stairs',{skip},()=>{
  assert.ok(!walk([-7234.43,9.42,-5514.46],[-7233.38,9.42,-5514.33]),'Leppävaara stair frame')
  assert.ok(!walk([-7222.79,9.4,-5516.7],[-7222.93,9.4,-5515.57]),'Leppävaara support')
  assert.ok(walk([-7223.37,9.4,-5516.76],[-7222.22,9.4,-5516.61]))
  assert.ok(!walk([-4860.17,21.37,-5984.19],[-4859.9,21.32,-5985.26]),'Pitäjänmäki stair frame')
  assert.ok(!walk([-4870.32,20.96,-5989.53],[-4870.04,21.32,-5990.63]),'Pitäjänmäki support')
  assert.ok(walk([-4869.48,21.28,-5990.47],[-4870.61,21.32,-5990.76]))
})

test('a walker can turn past the end of a glass railing but cannot cut across it',{skip},()=>{
  assert.ok(!walk([-8963.55,20.36,-5400.63],[-8963.79,20.36,-5401.7]),'Kilo path')
  assert.ok(walk([-8966.57,20.36,-5401.08],[-8966.33,20.36,-5400]),'Kilo platform opening')
  assert.ok(!walk([5526.36,31.02,-13703.55],[5527.44,31.02,-13703.3]),'Tikkurila railing')
  assert.ok(walk([5448.78,31.02,-13728.73],[5449.01,31.02,-13729.8]),'Tikkurila landing')
  assert.ok(walk([5440.259,25.65,-13712.699],[5439.497,25.65,-13711.905]),'Tikkurila turn')
  assert.ok(walk([-10457.933,35.2,-5213.255],[-10456.909,35.2,-5213.657]),'Kera turn')
})

/** The lifts as they are drawn: the two leaves of every landing door show its floor and its side. */
function drawnLifts(root:Group){
  const lifts:{name:string,doors:{y:number,at:Vector3,out:Vector3}[]}[]=[]
  root.traverse(o=>{
    const leaves=o.children.filter(c=>c.name==='Landing door leaf')
    if(!leaves.length)return
    const middle=o.getWorldPosition(new Vector3()),floors=new Map<number,Box3>()
    for(const leaf of leaves){
      const box=new Box3().setFromObject(leaf),y=Math.round(box.min.y*20)/20
      floors.set(y,(floors.get(y)??new Box3()).union(box))
    }
    lifts.push({name:o.name,doors:[...floors].map(([y,box])=>{
      const at=box.getCenter(new Vector3()).setY(y)
      return {y,at,out:at.clone().sub(middle).setY(0).normalize()}
    }).sort((a,b)=>b.y-a.y)})
  })
  return lifts
}

test('fixed glass leaves the railway lift doorways clear',{skip},()=>{
  const {rata}=stations(),panes:Mesh[]=[]
  rata.group.traverse(o=>{
    if(o instanceof Mesh&&!Array.isArray(o.material)&&o.material.transparent&&!o.parent?.name.endsWith('door leaf'))panes.push(o)
  })
  for(const {name,doors} of drawnLifts(rata.group))for(const {at,out,y} of doors){
    // Look both ways through the centre of the doorway, including single-sided panes.
    for(const side of [-1,1]){
      const start=at.clone().addScaledVector(out,-side*.32).setY(y+1.1)
      const ray=new Raycaster(start,out.clone().multiplyScalar(side),0,.64)
      const [hit]=ray.intersectObjects(panes,false)
      assert.ok(!hit,`${name} at ${y} m opens into ${hit?.object.name}`)
    }
  }
})

test('every lift at a railway station answers and takes people to its other floors',{skip},t=>{
  const {rata,ground,open}=stations(),faults:string[]=[],lifts=drawnLifts(rata.group)
  for(const {name,doors} of lifts){
    for(const {at} of doors)for(const d of [-20,0,20]){open(at.x+d,at.z);open(at.x,at.z+d)}
    const outside=({at,out}:typeof doors[number],d:number)=>at.clone().addScaledVector(out,d)
    for(const from of doors)for(const to of doors){
      if(from===to)continue
      const p:Position={...outside(from,.65)},label=`${name} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}, ${from.y} to ${to.y}`
      const walk=({x,z}:Vector3)=>{
        const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.1),dx=(x-p.x)/n,dz=(z-p.z)/n
        for(let i=0;i<n;i++)if(!ground.move(p,dx,dz))return false
        return true
      }
      const wait=()=>{for(let i=0;i<30*30;i++)rata.advanceStreetLifts(p,1/30)}
      const fault=()=>{
        const floor=ground.surface(p.x,p.z,p.y+.2)
        if(!floor||floor.blocked||Math.abs(floor.y-from.y)>.12)return `no floor before the door, but ${floor?.kind} at ${floor?.y.toFixed(2)}`
        p.y=floor.y
        // The car may stand at another floor.
        rata.lift(p,true);wait()
        if(!walk(outside(from,-1.1)))return 'blocked on the way in'
        // With three floors a second press changes to the other one.
        const press=()=>rata.lift(p,true)?.handled
        if(!press())return 'does not answer'
        wait()
        if(Math.abs(p.y-to.y)>.12){
          if(doors.length<3)return `goes to ${p.y.toFixed(2)}`
          for(let i=0;i<4&&Math.abs(p.y-to.y)>.12;i++){press();if(i%2)press();wait()}
          if(Math.abs(p.y-to.y)>.12)return 'never gets there'
        }
        if(!walk(outside(to,.65)))return 'blocked on the way out'
      }
      const found=fault()
      if(found)faults.push(label+': '+found)
    }
  }
  t.diagnostic(lifts.length+' lifts')
  assert.ok(lifts.length>60,'The lifts are found in the drawing')
  assert.deepEqual(faults,[])
})

/** Floors that hide a stair: whoever walks down it sinks through paving. */
function covered(root:Group,surface:(x:number,z:number,y:number)=>{y:number,kind:string,blocked?:boolean,id?:string|number}|null|undefined,middle:readonly [number,number],reach:number){
  const [x,z]=middle,faces=finish(levelFaces(root,[cutAround({x,y:0,z,tx:0,tz:1},0,0,2*reach,2*reach)]))
  const cell=2,buckets=new Map<string,number[]>(),hidden=new Map<string,Set<string>>()
  for(let i=0;i<faces.length;i+=9){
    const xs=[faces[i],faces[i+3],faces[i+6]],zs=[faces[i+2],faces[i+5],faces[i+8]]
    for(let a=Math.floor(Math.min(...xs)/cell);a<=Math.floor(Math.max(...xs)/cell);a++)
      for(let b=Math.floor(Math.min(...zs)/cell);b<=Math.floor(Math.max(...zs)/cell);b++){
        const key=a+' '+b,row=buckets.get(key)
        if(row)row.push(i)
        else buckets.set(key,[i])
      }
  }
  for(let i=0;i<faces.length;i+=9){
    // A drawn step, where the game also has a step to stand on.
    const u=(faces[i]+faces[i+3]+faces[i+6])/3,h=(faces[i+1]+faces[i+4]+faces[i+7])/3,v=(faces[i+2]+faces[i+5]+faces[i+8])/3
    if(Math.max(faces[i+1],faces[i+4],faces[i+7])-Math.min(faces[i+1],faces[i+4],faces[i+7])>.02)continue
    const step=surface(u,v,h+.05)
    if(!step||step.kind!=='steps'||step.blocked||Math.abs(step.y-h)>.03)continue
    for(const j of buckets.get(Math.floor(u/cell)+' '+Math.floor(v/cell))??[]){
      const [a,b,c,d,e,f,g,k,l]=faces.subarray(j,j+9)
      const det=(d-a)*(l-c)-(f-c)*(g-a),long=Math.max(Math.hypot(d-a,f-c),Math.hypot(g-d,l-f),Math.hypot(a-g,c-l)),m=((u-a)*(l-c)-(v-c)*(g-a))/det,n=((d-a)*(v-c)-(f-c)*(u-a))/det
      // Signs and handrails are not floors: they are narrower than 10 cm or small.
      if(m<0||n<0||m+n>1||Math.abs(det)<.1*Math.max(1,long))continue
      const over=b+m*(e-b)+n*(k-b)-h
      // From the knee of somebody on the step to just below the eyes.
      if(over<.45||over>1.55)continue
      const id=String(step.id??''),spots=hidden.get(id)??new Set()
      hidden.set(id,spots.add(Math.round(u*2)/2+' '+Math.round(h*100)/100+' '+Math.round(v*2)/2))
    }
  }
  return hidden
}

test('a floor over a stair is found',()=>{
  const root=new Group(),batch=new Batch(),stair=accessDeck({id:'stair',points:[[0,5,0],[0,0,9]],width:3,steps:30,covered:false},batch)
  batch.add(root,paint(),'stair')
  assert.equal(covered(root,stair,[0,0],20).size,0)
  const deck=new Batch()
  deck.axis({x:0,y:0,z:0,tx:0,tz:1},0,4.9,4,8,.2,12,0xffffff)
  deck.add(root,paint(),'deck')
  assert.ok(covered(root,stair,[0,0],20).get('stair')!.size>4)
})

test('no platform or other floor lies over a stair that people walk down',{skip},()=>{
  const {rata}=stations(),faults:string[]=[]
  for(const [id,spots] of covered(rata.group,rata.surface,[0,0],1e5))faults.push(`${id}: ${spots.size} steps, such as ${[...spots][0]}`)
  assert.deepEqual(faults,[])
})

test('The bridge abutment at Ilmala opens across the lower flight and stays beside it',{skip},()=>{
  const {rata}=stations()
  const along=new Vector3(.695,0,Math.sqrt(1-.695**2)),across=new Vector3(-along.z,0,along.x)
  const foot=new Vector3(-1383.35,19.96,-4221.3).addScaledVector(along,5).addScaledVector(across,-.3)
  function wall(r:number){
    const from=foot.clone().addScaledVector(across,r)
    from.y+=1.2
    return [1,-1].some(side=>{
      const eye=from.clone().addScaledVector(along,side>0?0:1.2)
      return new Raycaster(eye,along.clone().multiplyScalar(side),0,1.2).intersectObject(rata.group).length>0
    })
  }
  for(const r of [-1,0,1])assert.ok(!wall(r),'clear to the landing')
  for(const r of [-5,5])assert.ok(wall(r),'wall under the tracks')
})
