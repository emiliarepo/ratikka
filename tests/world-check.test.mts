import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Fences,type Fence} from '../qa/world/ground.mjs'
import {existsSync} from 'node:fs'
import type {MetroData} from '../web/travel/metro/data.js'
import {decks,easternModels,reach} from '../qa/world/clear.mjs'
import {Streets,escape} from '../qa/world/reach.mjs'
import {joint,stride,walk} from '../qa/world/walk.mjs'
import {World} from '../qa/world/ground.mjs'

const rail=(x:number,z0:number,z1:number,y=4):Fence=>({kind:'railing',id:'r',a:[x,z0],b:[x,z1],low:[y,y],high:[y+1,y+1]})

/** Flat ground at 4 m with a railing that the movement code of the game does not know. */
function plain(rows:readonly Fence[],height=(_x:number,_z:number)=>4){
  const fences=new Fences()
  rows.forEach(r=>fences.add(r))
  const surface=(x:number,z:number)=>({x,z,y:height(x,z),kind:'pavement',blocked:false})
  return {ground:{surface,move(p:{x:number;y:number;z:number},dx:number,dz:number){
    const y=height(p.x+dx,p.z+dz)
    if(Math.abs(y-p.y)>.41)return false
    p.x+=dx;p.y=y;p.z+=dz
    return true
  }},fences:()=>fences,tile:()=>({}),bare:height,outline:()=>undefined} as unknown as World
}

test('a railing stops a walker at its height, not one below it or beside it',()=>{
  const world=plain([rail(1,-5,5)])
  assert.equal((stride(world,[.9,4,0],1.1,0) as {why:string}).why,'railing')
  assert.ok(Array.isArray(stride(world,[.9,4,6],1.1,6)))
  assert.ok(Array.isArray(stride(plain([rail(1,-5,5,7)]),[.9,4,0],1.1,0)))
})

test('a path is closed only when nobody can pass beside the obstacle',()=>{
  const closed=(rows:readonly Fence[],height?:(x:number,z:number)=>number)=>{
    const out:object[]=[]
    walk(plain(rows,height),['w1','footway',0,1,[-10,0,10,0]],row=>out.push(row))
    return out as {why:string;at:number[]}[]
  }
  assert.equal(closed([]).length,0)
  assert.equal(closed([rail(1,-1,1)]).length,0)
  const found=closed([rail(1,-6,6)])
  assert.equal(found.length,1)
  assert.ok(Math.abs(found[0].at[0]-1)<.5)
  assert.deepEqual(closed([],x=>x<2?4:6).map(r=>r.why),['step'])
})

test('the end of a bridge is walked both ways, and a step aside of a metre is enough',()=>{
  const closed=(height:(x:number,z:number)=>number,rows:readonly Fence[]=[])=>{
    const out:object[]=[]
    joint(plain(rows,height),['end',[-5,0,0,0,8,0],0],row=>out.push(row))
    return out as {why:string;back:boolean;at:number[]}[]
  }
  assert.deepEqual(closed(()=>4),[])
  const step=closed(x=>x<2?4:3.5)
  assert.deepEqual(step.map(r=>[r.why,r.back]),[['step',false],['step',true]])
  assert.ok(step.every(r=>Math.abs(r.at[0]-2)<.5))
  assert.deepEqual(closed((x,z)=>x<2||x>4||z>.6?4:3.5),[])
  assert.equal(closed((x,z)=>x<2||x>4||z>1.6?4:3.5).length,2)
  assert.deepEqual(closed(()=>4,[rail(1,-3,3)]).map(r=>r.why),['railing','railing'])
})

test('a wall beside the track is clear until it leans into the train',()=>{
  const wall=(x:number)=>[x,0,-9,x,6,-9,x,0,9],outline=[1.5,.3,4.3] as const
  assert.equal(reach(wall(1.6),0,[0,0,0],0,1,outline),1.5)
  assert.ok(Math.abs(reach(wall(1),0,[0,0,0],0,1,outline)-1)<1e-9)
  // A deck above the wire and a platform below the floor stay out.
  for(const y of [.2,5])assert.equal(reach([-9,y,-9,9,y,-9,0,y,9],0,[0,0,0],0,1,outline),1.5)
  assert.equal(reach([-9,2,-9,9,2,-9,0,2,9],0,[0,0,0],0,1,outline),0)
})

test('the side of a bridge ends at the height of its foot, above or below the deck',()=>{
  const mass=decks({crossings:[{way:'w1',faces:[],walls:[[[0,5,-9],[0,5,9],4.5],[[30,5,-9],[30,5,9],-.4]]}]})
  const low=(x:number)=>Math.min(...[...mass.near(x,0,1)].flatMap(([,q])=>Array.from(q).filter((_,i)=>i%3===1)))
  assert.equal(low(0),4.5)
  assert.equal(low(30),-.4)
})

test('a platform behind railings has no way out, one with a gap has',()=>{
  const across=(z:number):Fence=>({kind:'railing',id:'r',a:[-3,z],b:[3,z],low:[4,4],high:[5,5]})
  const street=new Streets([[-20,12,20,12]]),box=[rail(-3,-3,3),rail(3,-3,3),across(-3),across(3)]
  assert.equal(escape(plain(box),street,[0,4,0],new Set()).out,false)
  assert.equal(escape(plain(box.slice(0,3)),street,[0,4,0],new Set()).out,true)
})

test('a short link to a door in a wall is open, a longer path into the wall is closed',()=>{
  const world=plain([]),surface=world.ground.surface.bind(world.ground)
  Object.assign(world,{outline:(x:number)=>x>1?'rw0_0_1':undefined})
  Object.assign(world.ground,{surface:(x:number,z:number)=>({...surface(x,z),blocked:x>1}),move:(p:{x:number;z:number},dx:number,dz:number)=>p.x+dx<=1&&(p.x+=dx,p.z+=dz,true)})
  const count=(from:number)=>{let n=0;walk(world,['w','footway',0,1,[from,0,1.2,0]],()=>n++);return n}
  assert.equal(count(0),0)
  assert.equal(count(-10),1)
})

test('a path on the ragged edge of a bank is open, one across the bank is closed',()=>{
  const count=(height:(x:number,z:number)=>number)=>{let n=0;walk(plain([],height),['w','footway',0,1,[-10,0,10,0]],()=>n++);return n}
  assert.equal(count((x,z)=>z>.2?5:Math.abs(x)<1?1:4.4),0)
  assert.equal(count(x=>x>0?5:4),1)
})

test('a path below a deck is open though the walk climbs onto the deck, one that ends at a drop is closed',()=>{
  // The deck starts level with the path at x 0 and rises over it. It ends at x 20, 3 m up.
  const count=(ground:(x:number)=>number,deck=true)=>{
    const world=plain([],ground),bare=world.ground.surface.bind(world.ground)
    const top=(x:number)=>deck&&x>0&&x<20?4+x*.15:NaN
    Object.assign(world.ground,{surface(x:number,z:number,y=NaN){
      const low=bare(x,z),up=top(x)
      return up>low.y&&!(Math.abs(y-low.y)<Math.abs(y-up))?{x,z,y:up,object:true,kind:'pavement',blocked:false}:low
    },move(p:{x:number;y:number;z:number},dx:number,dz:number){
      const {y}=world.ground.surface(p.x+dx,p.z+dz,p.y+.2)
      return Math.abs(y-p.y)<=.41&&(p.x+=dx,p.y=y,p.z+=dz,true)
    }})
    let n=0;walk(world,['w','footway',0,1,[-10,0,30,0]],()=>n++);return n
  }
  assert.equal(count(()=>4),0)
  assert.equal(count(x=>x<21?4:1),1)
  assert.equal(count(x=>x<21?4:1,false),1)
})

test('nobody climbs a bank by a heap beside the path that is as high as a table',()=>{
  const count=(heap:number)=>{let n=0;walk(plain([],(x,z)=>z>.2&&x>-1?4+heap+Math.min(heap,Math.max(0,x)):x>0?4+2*heap:4),['w','footway',0,1,[-10,0,10,0]],()=>n++);return n}
  assert.equal(count(1.1),1)
  assert.equal(count(.2),0)
})

test('uneven ground below the floor of a station is no path',()=>{
  const count=(floor:boolean)=>{
    const world=plain([],x=>x>0?6:4),surface=world.ground.surface.bind(world.ground)
    Object.assign(world.ground,{surface:(x:number,z:number,y=NaN)=>floor&&Math.abs(y-6.5)<1.1?{x,z,y:6.6,kind:'platform',blocked:false}:surface(x,z),
      move(p:{x:number;y:number;z:number},dx:number,dz:number){
        const {y}=world.ground.surface(p.x+dx,p.z+dz,p.y)
        return Math.abs(y-p.y)<=.41&&(p.x+=dx,p.y=y,p.z+=dz,true)
      }})
    let n=0;walk(world,['w','footway',0,1,[-10,0,10,0]],()=>n++);return n
  }
  assert.equal(count(false),1)
  assert.equal(count(true),0)
})

test('a path that ends at the shore is open, one that runs into the sea is not',()=>{
  const world=plain([]),surface=world.ground.surface.bind(world.ground)
  Object.assign(world.ground,{surface:(x:number,z:number)=>({...surface(x,z),kind:x>8?'water':'pavement'}),move:(p:{x:number;z:number},dx:number,dz:number)=>p.x+dx<=8&&(p.x+=dx,p.z+=dz,true)})
  const count=(end:number,open:number)=>{let n=0;walk(world,['w','footway',0,1,[-10,0,end,0],open],()=>n++);return n}
  assert.equal(count(10,2),0)
  assert.ok(count(10,0)>0)
  assert.ok(count(30,2)>0)
})

test('a wall at the mouth of an underpass is found, one before it belongs to the way outside',()=>{
  const found=(x:number,height?:(x:number)=>number)=>{
    const out:{mouth?:boolean}[]=[]
    walk(plain(x?[rail(x,-9,9)]:[],height),['w','footway',0,1,[-8,0,6,0],0,8],row=>out.push(row))
    return out
  }
  assert.equal(found(0).length,0)
  assert.equal(found(.2).length,1)
  assert.equal(found(.2)[0].mouth,true)
  assert.equal(found(-5).length,0)
  assert.equal(found(0,x=>x>1?9:4).length,1)
})

const city=process.env.RATIKKA_CITY??'web/city'
const branches=['mellunmaki','vuosaari'] as const
test('the Vuosaari tunnel leaves the westbound Mellunmäki cab clear at the fork',{
  skip:!branches.every(name=>existsSync(city+'/'+name+'.json'))&&'needs both eastern branches'
},()=>{
  const world=new World(city)
  const models=branches.map(name=>({name,data:world.read(name+'.json') as MetroData}))
  let gap=1.5,nearby=0
  easternModels(models,(_,q)=>{
    for(let i=0;i<q.length;i+=9){
      if(Math.hypot(q[i]-7443.6,q[i+2]+4569.4)>20)continue
      nearby++
      gap=Math.min(gap,reach(q,i,[7443.6,5.163,-4569.4],-.8415,.5403,[1.5,.5,3.6]))
    }
  })
  assert.ok(nearby>0)
  assert.equal(gap,1.5)
})

test('the world check places roadside posts clear of the line 13 tracks',{
  skip:!existsSync(city+'/signals.rc')&&'needs the packed city'
},()=>{
  const world=new World(city)
  assert.ok(world.routes['13-0'])
  for(const [x,z] of [[-950.6,-3076.1],[-947.3,-3069.3],[-509.6,-3171.5]]){
    const tile=world.tile(x,z)
    assert.ok(tile)
    const posts=tile.props.filter(([kind])=>kind==='signal'||kind==='sign')
    assert.ok(posts.length)
    assert.ok(posts.every(([,px,,pz])=>Math.hypot(px-x,pz-z)>1.25))
  }
})
