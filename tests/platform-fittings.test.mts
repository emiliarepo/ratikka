import {Solids} from '../web/town/ground/solids.js'
import {stepWalker} from '../web/core/stride.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,BoxGeometry,BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,Triangle,Vector3,type Object3D} from 'three'
import type {Berth} from '../web/stations/rail/berths.js'
import {finish} from '../web/stations/rail/ground-cuts.js'
import {status,timetabled,timeOf} from '../web/stations/rail/departures.js'
import {furnish,survey,type Spot} from '../web/stations/rail/platform-fittings.js'
import {heightOn} from '../web/stations/rail/platform-ground.js'

const context=new Proxy({},{get:()=>()=>undefined,set:()=>true})
Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>context})}})

// A straight track beside a platform from r 1.8 to 10.8, 200 m long.
const berth:Berth={key:'I-0',marks:{'I-0':0},index:3,line:'I',name:'Malmi',sv:'Malm',track:'3',stop:0,side:1,calls:[{key:'I-0',index:3,line:'I',to:['Lentoasema','Flygplatsen']}],
  at:s=>({x:0,y:0,z:-s,tx:0,tz:-1})}
const deck=(x:number,z:number)=>x>=1.8&&x<=10.8&&Math.abs(z)<100?{y:.55,blocked:false,kind:'platform'}:null
function box(root:Group,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new Mesh(new BoxGeometry(w,h,d),new MeshBasicMaterial())
  mesh.position.set(x,y,z)
  root.add(mesh)
}
const middle=6.3
const lit=(root:Group)=>finish(furnish([berth],root,deck,[]))
const blocked=(f:ReturnType<typeof lit>,x:number,z:number)=>f.batch.solid.meets(x,z,.55)
const filled=(f:ReturnType<typeof lit>)=>{
  let n=0
  for(let z=-100;z<100;z+=.1)if(blocked(f,middle,z))n++
  return n
}

test('an open platform gets furniture and lamp posts along its middle, clear of the edges',()=>{
  const f=lit(new Group())
  assert(f.batch.lamps.length>=6)
  assert(filled(f)>50)
  for(let z=-100;z<100;z+=.25)for(const x of [2.2,3.4,9.2,10.4])assert(!blocked(f,x,z))
  f.dispose()
})

test('a passenger goes round everything on the platform instead of stopping at it',()=>{
  const f=lit(new Group())
  const ground={rata:{standing:()=>f.standing},move(p:{x:number;z:number},dx:number,dz:number){
    if(blocked(f,p.x+dx,p.z+dz))return false
    p.x+=dx;p.z+=dz
    return true
  }}
  assert(f.standing.length>10)
  for(const hz of [60,120])for(const x of [middle,middle+.2,middle-.15])for(const way of [1,-1]){
    const solids=new Solids(ground),velocity={x:0,z:0},p={x,y:f.standing[0].y,z:-99*way,bearing:way>0?Math.PI:0}
    for(let i=0;i<hz*160;i++){
      const from={x:p.x,y:p.y,z:p.z}
      stepWalker(p,velocity,{forward:1},1/hz,ground)
      solids.guide(p,from,1/hz)
      assert(!blocked(f,p.x,p.z))
    }
    assert(p.z*way>99,`Stopped at ${p.z} from ${x}`)
  }
  f.dispose()
})

test('furniture keeps clear of columns, and a roof replaces the posts',()=>{
  const root=new Group()
  for(let z=-90;z<=90;z+=9)box(root,middle,2,z,.4,3,.4)
  box(root,middle,4.2,0,8,.2,200)
  const f=lit(root)
  assert.equal(f.batch.lamps.length,0)
  for(let z=-90;z<=90;z+=9)assert(!blocked(f,middle,z),`Blocked at the column at ${z}`)
  assert(filled(f)>50)
  f.dispose()
})

test('a board hangs where no column hides it from either side, and stays in the middle of an open platform',()=>{
  /** The middle of every face of a board. */
  const hung=(root:Group)=>{
    const f=lit(root),found:Vector3[]=[]
    f.details.traverse((o:Object3D)=>{
      if(!(o instanceof Mesh)||o.name!=='Näytöt ja kellot')return
      const p=o.geometry.getAttribute('position'),at=(i:number)=>new Vector3().fromBufferAttribute(p,i)
      for(let i=0;i<p.count;i+=4)if(at(i).distanceTo(at(i+1))>1.5)found.push(at(i).add(at(i+2)).multiplyScalar(.5))
    })
    f.dispose()
    return found
  }
  const under=(gap:number)=>{
    const root=new Group()
    box(root,middle,4.2,0,8,.2,200)
    if(gap)for(let z=-90;z<=90;z+=gap)box(root,middle,2,z,.4,3,.4)
    return root
  }
  const open=hung(under(0))
  assert.equal(open.length,8)
  for(const p of open)assert(Math.abs(p.x-middle)<.5,`A board at ${p.x} without a column`)
  // Between columns 16 m apart there is room in the middle. Those 6 m apart always stand before a reader.
  for(const [gap,aside] of [[16,false],[6,true]] as const){
    const faces=hung(under(gap))
    assert.equal(faces.length,8,`${gap} m`)
    for(const p of faces){
      assert.equal(Math.abs(p.x-middle)>.9,aside,`A board at ${p.x} with columns ${gap} m apart`)
      for(let z=-90;z<=90;z+=gap)assert(aside||Math.abs(p.z-z)>5,`The board at ${p.z} hangs behind the column at ${z}`)
    }
  }
})

test('nothing stands in the way to the stairs',()=>{
  const stairs=(x:number,z:number)=>Math.abs(x-middle)<1.5&&Math.abs(z)<4?{y:.55,blocked:false,kind:'path'}:deck(x,z)
  const f=finish(furnish([berth],new Group(),stairs,[]))
  for(let z=-8;z<=8;z+=.1)assert(!blocked(f,middle,z),`Blocked at ${z}`)
  assert(filled(f)>40)
  f.dispose()
})

test('a platform with its own seats gets no more',()=>{
  const root=new Group()
  for(let z=-90;z<=90;z+=10)box(root,middle,.55+.47-.03,z,.5,.06,1.8)
  box(root,middle,4.2,0,8,.2,200)
  const f=lit(root)
  assert.equal(filled(f),0)
  f.dispose()
})

test('a station that names its own seats keeps the bins and gets no shared benches',()=>{
  const wide=(own:[number,number,number][])=>{
    const f=finish(furnish([berth],new Group(),deck,[],own)),n=f.standing.length
    let most=0
    for(let z=-100;z<100;z+=.1)if(blocked(f,middle,z))most++
    f.dispose()
    return [n,most]
  }
  const [all,full]=wide([]),[some,few]=wide([[middle,.55,20]])
  assert(some>=5&&some<all)
  assert(few<full-60,`${few} ${full}`)
  // Seats on another level, or on the next platform, change nothing.
  assert.deepEqual(wide([[middle,8,20]]),[all,full])
  assert.deepEqual(wide([[middle+20,.55,20]]),[all,full])
})

test('the hands follow the clock',()=>{
  const f=lit(new Group()),hands=f.details.children.find(o=>o.name==='Viisarit')
  assert(hands instanceof Mesh)
  const p=hands.geometry.attributes.position,centre=(i:number)=>(p.getY(i)+p.getY(i+1))/2
  f.update(12*3600)
  assert(centre(2)-centre(0)>.1&&centre(6)-centre(4)>.15)
  f.update(18*3600)
  assert(centre(2)-centre(0)<-.1&&centre(6)-centre(4)>.15)
  f.dispose()
})

test('boards show the timetable, a delay and a cancelled train',()=>{
  const asked:unknown[]=[],row={scheduled:45240,departure:45250,run:{trip:{}}}
  const next=(...at:unknown[])=>{asked.push(at);return [row]}
  const source=timetabled({next} as unknown as Parameters<typeof timetabled>[0]),[train]=source(berth,45000)
  assert.deepEqual(asked,[['I-0',3,45000,1,undefined]])
  assert.deepEqual(train,{line:'I',to:berth.calls[0].to,scheduled:45240,expected:45250,track:'3',cancelled:false})
  assert.deepEqual(status(train),{time:'12:34',struck:false,notes:[]})
  assert.deepEqual(status({...train,expected:45600}),{time:'12:34',struck:true,notes:['12:40']})
  assert.deepEqual(status({...train,cancelled:true}).notes,['Peruttu','Inställt'])
  assert.equal(timeOf(86400+300),'0:05')
})

/** Repeatable numbers from 0 to 1. */
function dice(seed:number){
  return ()=>(seed=(seed*48271)%2147483647)/2147483647
}

test('the floor lookup gives what going through every triangle gives',()=>{
  const roll=dice(7)
  for(const [w,l] of [[12,260],[300,9],[40,40]]){
    // A bumpy strip in overlapping triangles, where the first one counts.
    const points=Array.from({length:90},():[number,number,number]=>[5000+roll()*w,roll(),-900+roll()*l])
    const faces=Array.from({length:400},()=>[0,1,2].map(()=>Math.floor(roll()*90)))
    const quick=heightOn(points,faces)
    const plain=(x:number,z:number)=>{
      for(const face of faces){
        const [a,b,c]=face.map(i=>points[i]),u=b[0]-a[0],v=b[2]-a[2],r=c[0]-a[0],s=c[2]-a[2],det=u*s-r*v
        if(Math.abs(det)<1e-8)continue
        const t=((x-a[0])*s-(z-a[2])*r)/det,q=((z-a[2])*u-(x-a[0])*v)/det
        if(t>=0&&q>=0&&t+q<=1)return a[1]+t*(b[1]-a[1])+q*(c[1]-a[1])
      }
    }
    let hits=0
    for(let i=0;i<4000;i++){
      const x=5000+w*(roll()*1.1-.05),z=-900+l*(roll()*1.1-.05),y=plain(x,z)
      assert.equal(quick(x,z),y)
      if(y!==undefined)hits++
    }
    assert(hits>1000)
    for(const [x,y,z] of points)assert.equal(quick(x,z),plain(x,z),`corner at height ${y}`)
  }
})

test('a sign sees a pillar across the next square and hangs from the roof directly above',()=>{
  const root=new Group(),x=3.9,z=3.9,y=.55
  const board:Spot={berth,r:0,s:0,at:[x,y,z],box:new Box3(new Vector3(x-.3,y+.14,z-.3),new Vector3(x+.3,y+2.3,z+.3)),
    hanging:new Box3(new Vector3(x-1,y+2.36,z-1),new Vector3(x+1,y+2.94,z+1)),blocked:false,crowded:false,roof:Infinity,
    board:{tx:0,tz:1,supports:[Infinity,Infinity]}}
  const post=new Mesh(new BoxGeometry(.1,3,.1)),roof=new Mesh(new BoxGeometry(3,.2,2))
  post.position.set(x+.8,y+1.5,z+4.9)
  roof.position.set(x,y+5,z)
  root.add(post,roof)
  finish(survey(root,[board]))
  assert.ok(board.hidden&&!board.blocked&&!board.crowded)
  for(const height of board.board!.supports)assert.ok(Math.abs(height-y-4.9)<1e-5)
})

test('the search for free spots finds what looking at every triangle finds',()=>{
  const roll=dice(11),root=new Group()
  for(let n=0;n<6;n++){
    const p=new Float32Array(9*700)
    for(let i=0;i<p.length;i+=9){
      const at=[roll()*140-70,roll()*7,roll()*240-120],size=i%90?1.5:60,flat=i%4===0
      for(let j=0;j<9;j++)p[i+j]=at[j%3]+(j%3===1&&flat?0:(roll()-.5)*size)
    }
    const shape=new BufferGeometry().setAttribute('position',new BufferAttribute(p,3))
    if(n%2)shape.setIndex(Array.from({length:p.length/3},(_,i)=>p.length/3-1-i))
    const mesh=new Mesh(shape,new MeshBasicMaterial())
    mesh.position.set(n,.1*n,3*n);mesh.rotation.y=n
    root.add(mesh)
  }
  const spots=()=>Array.from({length:120},(_,i):Spot=>{
    const x=(i%3-1)*17,y=.55,z=i*1.9-115
    return {berth,r:0,s:0,at:[x,y,z],box:new Box3(new Vector3(x-.4,y+.14,z-.4),new Vector3(x+.4,y+2.3,z+.4)),
      hanging:new Box3(new Vector3(x-1,y+2.36,z-1),new Vector3(x+1,y+2.94,z+1)),blocked:false,crowded:false,roof:Infinity}
  })
  const quick=spots(),plain=spots(),found=finish(survey(root,quick))
  const all=new Box3(),benches:Vector3[]=[],t=new Triangle()
  for(const {box} of plain)all.union(box)
  all.expandByVector(new Vector3(10,0,10));all.max.y+=9
  root.traverse(o=>{
    if(!(o instanceof Mesh)||!(o.geometry instanceof BufferGeometry))return
    const shape=o.geometry,position=shape.getAttribute('position')
    for(let i=0;i<position.count;i+=3){
      for(const [j,v] of [t.a,t.b,t.c].entries())v.fromBufferAttribute(position,shape.index?.getX(i+j)??i+j).applyMatrix4(o.matrixWorld)
      const b=new Box3().setFromPoints([t.a,t.b,t.c])
      if(!b.intersectsBox(all))continue
      for(const spot of plain){
        const [x,y,z]=spot.at
        if(b.min.x>x+10||b.max.x<x-10||b.min.z>z+10||b.max.z<z-10)continue
        const above=b.min.y-y
        if(b.max.y-b.min.y<.02&&above>.38&&above<.58&&b.max.x-b.min.x+b.max.z-b.min.z<6){
          const m=t.getMidpoint(new Vector3())
          if(!benches.some(v=>Math.hypot(v.x-m.x,v.z-m.z)<1))benches.push(m)
        }
        spot.blocked||=spot.box.intersectsTriangle(t)
        spot.crowded||=spot.hanging.intersectsTriangle(t)
        const u=t.b.x-t.a.x,v=t.b.z-t.a.z,r=t.c.x-t.a.x,s=t.c.z-t.a.z,det=u*s-r*v
        if(Math.abs(det)<1e-6)continue
        const p=((x-t.a.x)*s-(z-t.a.z)*r)/det,q=((z-t.a.z)*u-(x-t.a.x)*v)/det,h=t.a.y+p*(t.b.y-t.a.y)+q*(t.c.y-t.a.y)
        if(p>=0&&q>=0&&p+q<=1&&h>y+2.4)spot.roof=Math.min(spot.roof,h)
      }
    }
  })
  const state=({blocked,crowded,roof}:Spot)=>[blocked,crowded,roof]
  assert.deepEqual(quick.map(state),plain.map(state))
  assert.deepEqual(found,benches.map(v=>v.toArray()))
  assert(found.length>5)
  for(const is of [(s:Spot)=>s.blocked,(s:Spot)=>s.crowded,(s:Spot)=>s.roof<Infinity])
    assert(quick.some(is)&&!quick.every(is))
})

test('places are looked for a strip of platform at a time, so that no picture waits',()=>{
  let asked=0,most=0
  const work=furnish([berth],new Group(),(x,z)=>{asked++;return deck(x,z)},[])
  for(let done=false;!done;){
    asked=0
    done=!!work.next().done
    most=Math.max(most,asked)
  }
  // A whole board used to take 1,323.
  assert(most>0&&most<600,most+' looks in one step')
})

test('both hangers of each display touch the sloping roof and the shared rail above the clock',()=>{
  const root=new Group(),roof=new Mesh(new BoxGeometry(10,.2,200))
  roof.position.set(middle,4.4,0)
  roof.rotation.z=.14
  root.add(roof)
  const f=lit(root),vertices=f.batch.p
  let rods=0
  for(let i=0;i<vertices.length;i+=12){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
    if(Math.abs(Math.abs(vertices[i+3]-x)-.045)>1e-5||Math.abs(Math.abs(vertices[i+8]-z)-.045)>1e-5)continue
    const centre=(x+vertices[i+6])/2
    if(y>3.5){
      const underside=4.4-.1/Math.cos(.14)+(centre-middle)*Math.tan(.14)
      assert.ok(Math.abs(y-underside)<.001)
      rods++
    }else assert.ok(Math.abs(y-(.55+2.93))<.001)
  }
  assert.equal(rods,8)
  f.dispose()
})
