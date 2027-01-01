import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,InstancedMesh,Matrix4,Mesh,PerspectiveCamera,Vector3,type Material,type BufferAttribute,type DataTexture,type Group} from 'three'
import {playerId} from '../web/town/ground/solids.js'
import {shopping} from '../web/life/people/errands.js'
import {createLife,type StreetPerson} from '../web/life/people/index.js'
import {setCostumes} from '../web/life/people/costumes.js'
import {buildFigure,type Detail} from '../web/life/people/body/figure.js'
import {boneCount,bones,gazing,limb,stuffs,UNIT} from '../web/life/people/body/clay.js'
import {lookOf,type Role} from '../web/life/people/body/look.js'
import {suitOf} from '../web/life/people/body/suit.js'
import {umbrellaOf} from '../web/life/people/umbrella.js'
import {keepClear} from '../web/life/people/clear.js'
import {setSmallCrowd} from '../web/life/people/budget.js'
import {BONE,rooms} from '../web/life/people/skin.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {streetLight,usePhoneLamps} from '../web/render/lamplight.js'

const seasons=['spring','summer','autumn','winter']
const person=(id:number,more:Partial<StreetPerson>={}):StreetPerson=>({id,x:0,y:0,z:0,yaw:0,speed:0,pose:'stand',...more})

const bodies=(group:Group)=>group.children.filter((m):m is Mesh=>m instanceof Mesh&&!(m instanceof InstancedMesh)&&m.visible)
/** The points that a mesh really draws. */
function used({geometry}:Mesh){
  const index=geometry.index!,out=new Set<number>(),{start,count}=geometry.drawRange
  for(let i=start;i<Math.min(index.count,start+count);i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(a!==b&&b!==c&&a!==c)out.add(a).add(b).add(c)
  }
  return out
}
interface Point {row:number;bones:readonly [number,number];at:Vector3}
/** Every corner that the graphics card gets, in the world, as the shader places it. */
function corners(group:Group){
  const out:Point[]=[]
  for(const mesh of bodies(group)){
    const {position,skin}=mesh.geometry.attributes as Record<string,BufferAttribute>
    const {data,width}=(mesh.userData.pose as {value:DataTexture}).value.image as {data:Float32Array;width:number}
    for(const v of used(mesh)){
      const [a,b,t,row]=[skin.getX(v)%BONE,skin.getY(v)%BONE,skin.getZ(v)/65535,skin.getW(v)],from=row*width*4
      const p=[position.getX(v)/UNIT,position.getY(v)/UNIT,position.getZ(v)/UNIT,1]
      const [x,y,z]=[0,1,2].map(r=>p.reduce((n,q,k)=>{
        const at=(bone:number)=>data[from+8+bone*12+r*4+k]
        return n+q*(at(a)*(1-t)+at(b)*t)
      },0))
      const [px,py,pz,size,cos,sin]=data.subarray(from,from+6)
      if(size)out.push({row,bones:[a,b],at:new Vector3(px+cos*x+sin*z,py+y,pz+cos*z-sin*x)})
    }
  }
  return out
}
const bounds=(points:readonly Point[])=>{
  const low=new Vector3(Infinity,Infinity,Infinity),high=low.clone().negate()
  for(const {at} of points){low.min(at);high.max(at)}
  return {low,high}
}

test('an id is one person in every season and scene',()=>{
  for(let id=1;id<400;id+=7){
    const {face,skin,age,height,hair,iris,beard}=lookOf(id,'summer')
    for(const season of seasons){
      const other=lookOf(id,season)
      assert.deepEqual([other.face,other.skin,other.age,other.height,other.hair,other.iris,other.beard],[face,skin,age,height,hair,iris,beard])
    }
    assert.deepEqual(lookOf(id,'winter'),lookOf(id,'winter'))
  }
})

test('older men keep a light cut in every season and most have thin or open crowns',()=>{
  let men=0,thin=0
  const cuts=new Set<string>()
  for(let id=1;id<=400;id++){
    const role={stage:'old',proportions:true} as const
    const {hair,form}=lookOf(id,'summer',role)
    assert.equal(hair,lookOf(id,'winter',role).hair)
    if(form>.5)continue
    men++
    cuts.add(hair)
    if(hair==='bald'||hair==='thinning')thin++
  }
  assert.deepEqual(cuts,new Set(['buzz','receding','thinning','bald']))
  assert.ok(men>150&&thin>men/2)
})

test('the drawn walker exposes one count per half stride without advancing on a read',()=>{
  const life=createLife()
  try{
    assert.equal(life.footfalls(37),undefined)
    const counts=new Set<number>()
    for(let i=0;i<60;i++){
      const time=i/30
      life.update({time,people:[person(37,{z:-1.4*time,speed:1.4,pose:'walk'})],eye:null})
      const steps=life.footfalls(37)
      assert.ok(steps!==undefined&&Number.isInteger(steps))
      assert.equal(life.footfalls(37),steps)
      counts.add(steps)
    }
    assert.ok(counts.size>=4&&counts.size<=7)
  }finally{life.dispose()}
})

test('a crowd is varied in age, size, skin, hair and clothes',()=>{
  const crowd=Array.from({length:300},(_,i)=>lookOf(600000+i,'autumn')),kinds=<T,>(of:(l:typeof crowd[number])=>T)=>new Set(crowd.map(of)).size
  assert.equal(new Set(crowd.map(l=>JSON.stringify(l))).size,300)
  assert.ok(kinds(l=>l.skin)>=9)
  assert.ok(kinds(l=>l.hair)>=12)
  assert.ok(kinds(l=>l.top)>=7)
  assert.ok(crowd.some(l=>l.age<12)&&crowd.some(l=>l.age>75))
  const heights=crowd.map(l=>l.height*1.76)
  assert.ok(Math.min(...heights)<1.35&&Math.max(...heights)>1.85&&Math.max(...heights)<2.1)
  assert.ok(crowd.filter(l=>l.girth>1.12).length>20)
})

for(const level of [0,1,2] as const)test(`every body at level ${level} is whole and fits its room`,()=>{
  const roles:Role[]=[{},{officer:true},{robe:true},{cycling:true},{wears:'cap' as const},{suit:suitOf(5)}]
  for(let i=0;i<72;i++){
    const id=1000+i*37,role=roles[i%7]??{},form=buildFigure(lookOf(id,seasons[i%4],role.suit?{suit:suitOf(id)}:role),level as Detail)
    assert.ok(form.vertices<=rooms[level].vertices&&form.index.length<=rooms[level].faces*3)
    assert.ok(form.skin.every((v,i)=>i%4>1||v<boneCount))
    assert.ok(form.index.every(v=>v<form.vertices))
    let low=Infinity,high=-Infinity
    for(let v=1;v<form.position.length;v+=4){low=Math.min(low,form.position[v]);high=Math.max(high,form.position[v])}
    low/=UNIT;high/=UNIT
    assert.ok(low>-.005&&low<.01&&high>1.68&&high<2.35,`${low} to ${high}`)
  }
})

test('High and Ultra only change the closest body and the lids cover the top of each iris',()=>{
  const look=lookOf(285,'autumn')
  for(const level of [0,1] as const)assert.deepEqual(buildFigure(look,level,{},false,'portrait'),buildFigure(look,level))
  const form=buildFigure(look,2,{},false,'portrait')
  for(const side of [-1,1]){
    const heights=(bone:number)=>{
      const ys:number[]=[]
      for(let v=0;v<form.vertices*4;v+=4){
        if(form.skin[v]!==bone||side*form.position[v]<=0)continue
        if(bone!==bones.head||form.color[v+3]===stuffs.wet)ys.push(form.position[v+1]/UNIT)
      }
      assert.ok(ys.length)
      return ys
    }
    const lids=heights(gazing.lids),eyes=heights(gazing.eyes),white=heights(bones.head)
    assert.ok(Math.max(...white)<Math.max(...eyes)&&Math.min(...white)>Math.min(...eyes))
    assert.ok(Math.max(...lids)<Math.max(...eyes))
    assert.ok(Math.max(...lids)>(Math.max(...eyes)+Math.min(...eyes))/2)
  }
  const plain=buildFigure(look,2)
  assert.ok(form.vertices<=plain.vertices&&form.index.length<=plain.index.length)
})

test('bare hands keep four separate fingertips in both street views',()=>{
  const look={...lookOf(24,'summer'),gloves:undefined}
  for(const level of [1,2] as const){
    const {index,skin,color}=buildFigure(look,level)
    for(const side of [-1,1]){
      const last=limb(side,'tips'),parts=new Map<number,Set<number>>()
      for(let i=0;i<index.length;i+=3){
        const face=index.subarray(i,i+3)
        // The nails are parts of their own.
        if(!face.every(v=>color[4*v+3]===stuffs.skin&&skin[4*v+1]===last&&skin[4*v+2]===65535))continue
        const part=new Set<number>()
        for(const v of face)for(const point of parts.get(v)??[v])part.add(point)
        for(const point of part)parts.set(point,part)
      }
      assert.equal(new Set(parts.values()).size,4)
    }
  }
})

test('winter clothes, hair and accessories fit together in a crowd page',()=>{
  for(const level of [1,2] as const)for(const hat of ['none','pompom'] as const){
    const form=buildFigure({...lookOf(45,'winter'),hat,hair:'braids',glasses:'round',bag:'backpack',scarf:0xff9988,top:'parka',pattern:'plain'},level)
    assert.ok(form.vertices<=rooms[level].vertices&&form.index.length<=rooms[level].faces*3)
  }
})

test('a seated rider puts the bag across the thighs and takes it away on leaving',()=>{
  const life=createLife()
  try{
    for(const id of [3,4,5,11]){
      const seated=(windowSide?:number)=>{
        const rider=person(id,{pose:'sit',seat:.493,windowSide})
        for(let i=0;i<5;i++)life.update({time:10,season:'summer',people:[rider],eye:null})
        return corners(life.group).filter(p=>p.bones.every(b=>b===0)&&p.at.z<-.16)
      }
      const lap=seated(1),{low,high}=bounds(lap)
      assert.ok(lap.length>20)
      assert.ok(low.y>.57&&high.y<.96&&low.z>-.48)
      assert.ok(low.x<-.06&&high.x>.06)
      assert.equal(seated().length,0)
    }
  }finally{life.dispose()}
})

for(const hz of [15,60])test(`${hz} Hz: the same shoe crosses the sill into and out of the saloon`,()=>{
  const street=createLife(),saloon=createLife(),continuous=createLife()
  try{
    for(const direction of [1,-1]){
      const passage={},id=510001+direction
      for(let i=0;i<2*hz;i++){
        const t=i/hz,z=1.405+direction*1.3*(1-t),aboard=z<1.405
        const sill=z>.74&&z<1.86?{out:z,drop:0,dx:0,dz:direction}:undefined
        const p=person(id,{z,yaw:direction===1?0:Math.PI,speed:1.3,pose:'walk',aboard,sill,passage:sill?passage:undefined})
        const clock=56700+t
        street.update({time:clock,people:aboard?[]:[p],eye:null})
        saloon.update({time:22+t,clock,people:aboard?[p]:[],eye:null})
        continuous.update({time:clock,people:[{...p,passage:undefined}],eye:null})
        const active=aboard?saloon:street
        for(const foot of [0,1]){
          const a=active.feet(id)![foot],b=continuous.feet(id)![foot]
          assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.002,`shoe ${foot} changed at ${t}s going ${direction}`)
        }
      }
    }
  }finally{street.dispose();saloon.dispose();continuous.dispose()}
})

test('palms meet the pole and planted soles stand on the deck',()=>{
  const life=createLife()
  for(const side of [-1,1])for(let i=0;i<24;i+=3){
    const id=510000+i
    life.update({time:i,season:'summer',people:[person(id,{x:.3*side,y:.36,yaw:-side*Math.PI/2,hand:side,grip:1})],eye:null})
    const points=corners(life.group)
    assert.ok(Math.abs(bounds(points).low.y-.36)<.012,`${bounds(points).low.y}`)
    const hand=bounds(points.filter(p=>p.bones.includes(limb(side,'fingers'))))
    // The pole stands .303 m in front of the shoulder line and .21 m to the side.
    const near=(from:number,to:number,at:number)=>assert.ok(at>from-.045&&at<to+.045,`${at} in ${from} to ${to}`)
    near(hand.low.x,hand.high.x,side*.603)
    near(hand.low.z,hand.high.z,.21)
  }
  life.dispose()
})

test('a tall rider holds the straight part of the curved Artic rail below the bend',()=>{
  const level=levels.indexOf(initialLevel),life=createLife()
  try{
    if(startGraphics(5).passes!==3)return
    for(const id of [510100,510101,600001,67])for(const side of [-1,1]){
      life.update({time:100,season:'summer',people:[person(id,{x:.3*side,y:.36,yaw:-side*Math.PI/2,aboard:true,hand:side,grip:1})],eye:null})
      const fingers=corners(life.group).filter(p=>p.bones.includes(limb(side,'fingers')))
      const hand=bounds(fingers)
      assert.ok(hand.high.y<1.5,`hand above bend at ${hand.high.y}`)
      assert.ok(fingers.some(p=>Math.hypot(p.at.x-side*.62,p.at.z-.23)<.023),`missed the rail on side ${side}`)
    }
  }finally{life.dispose();startGraphics(level)}
})

test('a crowd takes a few draws, and nobody is drawn twice while the detail changes',()=>{
  const life=createLife(),people=Array.from({length:40},(_,i)=>person(700+i*3,{x:i*.8}))
  // The first updates give everybody a body.
  for(let i=0;i<2;i++)life.update({time:0,season:'winter',people,eye:{x:0,y:1.6,z:-1}})
  for(let step=0;step<=40;step+=2){
    life.update({time:step/30,season:'winter',people,eye:{x:step*.8,y:1.6,z:-1}})
    assert.ok(bodies(life.group).length<=6)
    const shelves=new Map<number,Set<unknown>>()
    for(const mesh of bodies(life.group)){
      const {skin}=mesh.geometry.attributes
      for(const v of used(mesh))shelves.set(skin.getW(v),(shelves.get(skin.getW(v))??new Set()).add(mesh))
    }
    assert.equal(shelves.size,40)
    assert.ok([...shelves.values()].every(s=>s.size===1),'two bodies for one person')
  }
  life.update({time:3,people:people.slice(0,5),eye:null})
  assert.equal(new Set(corners(life.group).map(p=>p.row)).size,5)
  const shade=life.group.getObjectByName('Foot shadows')?.children[0]
  assert.ok(shade instanceof InstancedMesh&&shade.visible)
  assert.equal(shade.count,15,'one soft shade for each body and one for each shoe')
  life.update({time:3.1})
  assert.equal(shade.count,0)
  assert.equal(shade.visible,false)
  assert.ok(life.group.children.every(mesh=>!mesh.visible))
  life.dispose()
  assert.equal(life.group.children.length,0)
})

test('street portraits follow the lens on Ultra and give each dot to just one body',()=>{
  const previous=levels.indexOf(initialLevel),camera=new PerspectiveCamera(47,1.6,.1,100)
  camera.position.set(0,1.57,6.48)
  camera.updateMatrixWorld()
  const people=Array.from({length:12},(_,i)=>person(i+140,{x:(i-5.5)*.57}))
  people.push(person(999,{z:8}),person(998,{x:10,z:1}))
  function scene(level:number,small:boolean){
    startGraphics(level)
    setSmallCrowd(small)
    const life=createLife()
    const draw=(fov:number,frames=32)=>{
      camera.fov=fov
      camera.updateProjectionMatrix()
      for(let i=0;i<frames;i++)life.update({time:10,eye:camera.position,camera,people})
      const rows=new Map<number,{close:boolean;fade:number;x:number;z:number}>()
      for(const mesh of bodies(life.group)){
        const {position,skin}=mesh.geometry.attributes
        const {data,width}=(mesh.userData.pose as {value:DataTexture}).value.image as {data:Float32Array;width:number}
        for(const v of used(mesh)){
          const row=skin.getW(v),i=row*width*4
          if(data[i+3]&&!rows.has(row))rows.set(row,{close:position.count%rooms[2].vertices===0,fade:data[i+7],x:data[i],z:data[i+2]})
        }
      }
      return [...rows.values()]
    }
    try{
      // High and compact crowds keep their distance rule, so only
      // the person just behind the camera gets a close body on them.
      const street=level===5&&!small
      const wide=draw(112)
      assert.deepEqual(wide.filter(p=>p.close).map(p=>p.z),street?[]:[8])
      if(street){
        const handover=draw(47,1).filter(p=>p.fade<1)
        assert.equal(handover.length,2)
        assert.equal(handover[0].x,handover[1].x)
        assert.equal(handover[0].fade,-handover[1].fade)
        assert.notEqual(handover[0].close,handover[1].close)
      }
      const narrow=draw(47)
      assert.equal(narrow.length,people.length)
      assert.equal(narrow.filter(p=>p.close).length,street?8:1)
      assert.ok(narrow.every(p=>!p.close||(street?p.z===0&&p.x<5:p.z===8)))
      assert.deepEqual(draw(112).filter(p=>p.close).map(p=>p.z),street?[]:[8])
    }finally{life.dispose()}
  }
  try{scene(5,false);scene(4,false);scene(5,true)}
  finally{setSmallCrowd(false);startGraphics(previous)}
})

test('the first rack drawn in follow view already carries the yellow panel',()=>{
  const life=createLife()
  try{
    life.update({time:0,season:'winter',people:[person(playerId,{pose:'cycle',cityBike:'follow'})],eye:null})
    // Draws can become ready on different frames. Find the rear rack by its red reflector.
    const rack=life.group.children.find((m):m is InstancedMesh=>{
      if(!(m instanceof InstancedMesh&&m.visible))return false
      const {position,color}=m.geometry.attributes
      for(const i of used(m))if(position.getZ(i)>.74&&position.getY(i)>.7&&color.getX(i)>.7&&color.getY(i)<.1)return true
      return false
    })
    assert.ok(rack)
    const {position,color}=rack.geometry.attributes
    assert.ok([...used(rack)].some(i=>position.getZ(i)>.7&&position.getY(i)<.5&&
      color.getX(i)>.95&&color.getY(i)>.5&&color.getZ(i)<.01))
  }finally{life.dispose()}
})

test('the basket rim and bell turn with the gloved hands',()=>{
  const life=createLife()
  try{
    const ride=(steer:number)=>{
      life.update({time:1,people:[person(playerId,{pose:'cycle',cityBike:'saddle',steer})],eye:null})
      const parts=life.group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.visible)
      const fork=parts.find(m=>{
        const {position:p,color:c}=m.geometry.attributes
        return [...used(m)].some(i=>p.getZ(i)<-.7&&p.getY(i)>.99&&c.getX(i)>.95&&c.getY(i)>.5)
      })
      assert.ok(fork)
      const {position:p,color:c}=fork.geometry.attributes
      assert.ok([...used(fork)].some(i=>p.getY(i)>1.16&&p.getX(i)<-.06&&c.getZ(i)>.5))
      const hands=parts.find(m=>m!==fork&&[...used(m)].some(i=>m.geometry.attributes.position.getY(i)>1.17))
      assert.ok(hands)
      assert.deepEqual(hands.instanceMatrix.array,fork.instanceMatrix.array)
      return fork.instanceMatrix.array.slice()
    }
    assert.notDeepEqual(ride(-.3),ride(.3))
  }finally{life.dispose()}
})

test('the rider keeps the same clothes and helmet when pushing, even after the body leaves the cache',()=>{
  const outfit=(season:string,pushing:boolean)=>{
    const life=createLife()
    try{
      const rider=person(playerId,pushing?{pose:'walk',cityBike:'pushing'}:{pose:'cycle',cityBike:'follow'})
      life.update({time:0,season,people:[rider],eye:null})
      const [mesh]=bodies(life.group)
      const {position,color}=mesh.geometry.attributes
      return [...used(mesh)].map(i=>[position.getX(i),position.getY(i),position.getZ(i),color.getX(i),color.getY(i),color.getZ(i)])
    }finally{life.dispose()}
  }
  for(const season of seasons){
    const riding=outfit(season,false)
    assert.ok(riding.length>100)
    assert.deepEqual(outfit(season,true),riding,season)
  }
})

test('the same frame gives the same people after others were there',()=>{
  setCostumes(true)
  const life=createLife(),people=[person(21,{x:4,pose:'walk',speed:1.5}),person(23,{x:5,pose:'sit'}),person(24,{x:7,pose:'cycle',speed:7}),
    person(25,{officer:true,checking:true}),person(26,{x:-2,robe:true,fined:true})]
  const seen=(all:readonly StreetPerson[],time:number)=>{
    for(let i=0;i<8;i++)life.update({time,season:'winter',people:all,eye:{x:4,y:3,z:-2}})
    return corners(life.group).map(p=>p.at.toArray().map(v=>v.toFixed(5)).join()).sort()
  }
  try{
    const first=seen(people,2.5)
    assert.ok(first.length>5000)
    assert.notDeepEqual(seen([person(21,{x:4,speed:.5}),person(90)],2.6),first)
    life.update({time:2.7})
    assert.deepEqual(seen(people,2.5),first)
  }finally{setCostumes(false);life.dispose()}
})

test('a crowd that comes into sight is made one body at a time, the closest first',()=>{
  const life=createLife(),here=[person(1)],arrivals=Array.from({length:12},(_,i)=>person(900+i,{x:3+i})),eye={x:0,y:1.6,z:0}
  const count=()=>new Set(corners(life.group).map(p=>p.row)).size
  life.update({time:0,people:here,eye})
  for(let i=1;i<=12;i++){
    life.update({time:i/30,people:[...here,...arrivals.toReversed()],eye})
    assert.equal(count(),1+i)
    assert.ok(Math.abs(bounds(corners(life.group)).high.x-(2+i))<.6)
  }
  // Another place has everybody at once, and their details in the next updates.
  const there=arrivals.map(p=>({...p,id:p.id+50,x:p.x+500})),points=()=>corners(life.group).length
  life.update({time:1,people:there,eye:{...eye,x:500}})
  assert.equal(count(),12)
  const plain=points()
  for(let i=1;i<=12;i++)life.update({time:1+i/30,people:there,eye:{...eye,x:500}})
  assert.equal(count(),12)
  assert.ok(points()>plain*1.3)
  life.dispose()
})

test('the last person in every crowd page fits a 16-bit index',()=>{
  for(const {vertices,pages,few} of rooms)for(const size of [...pages,...few])assert.ok(vertices*size<=65536)
})

test('phones and Light keep a full street of people within three and a half megabytes',()=>{
  setSmallCrowd(true)
  const life=createLife(),people=Array.from({length:45},(_,i)=>person(300+i*3,{x:i%9,z:Math.floor(i/9)}))
  try{
    for(let i=0;i<60;i++)life.update({time:i/30,season:'winter',people,eye:{x:4,y:1.6,z:2}})
    assert.equal(new Set(corners(life.group).map(p=>p.row)).size,45)
    const bytes=bodies(life.group).reduce((sum,{geometry:g})=>sum+[...Object.values(g.attributes),g.index!].reduce((n,a)=>n+a.array.byteLength,0),0)
    assert.ok(bytes<3.5e6,`${bytes} bytes`)
  }finally{setSmallCrowd(false);life.dispose()}
})

test('bystanders leave the room that a scene asks for, and come back after it',()=>{
  const life=createLife(),people=[0,1,2].map(i=>({id:900+i,x:i*3,y:0,z:0,yaw:0,speed:0,pose:'stand' as const}))
  const drawn=()=>{
    for(let k=0;k<6;k++)life.update({time:k/30,people,eye:{x:3,y:1.6,z:4}})
    let mesh:Mesh|undefined
    life.group.traverse(o=>{if(o instanceof Mesh&&o.userData.pose)mesh=o})
    const {data,width,height}=mesh!.userData.pose.value.image
    return Array.from({length:height},(_,i)=>data[i*width*4+3]).filter(Boolean).length
  }
  assert.equal(drawn(),3)
  keepClear([{x:3,y:0,z:0,radius:1.5}])
  assert.equal(drawn(),2)
  // Another floor is another place.
  keepClear([{x:3,y:-20,z:0,radius:1.5}])
  assert.equal(drawn(),3)
  keepClear([])
  life.dispose()
})
test('summer jersey dyes stay on T-shirts and leave prescribed colours alone',()=>{
  let dyed=0
  for(let id=1;id<=500;id++){
    const plain=lookOf(id,'summer'),close=lookOf(id,'summer',{proportions:true})
    if(plain.topInk===close.topInk)continue
    assert.equal(close.top,'tee')
    assert.equal(plain.top,'tee')
    assert.equal(close.pattern,plain.pattern)
    const prescribed=lookOf(id,'summer',{proportions:true,dress:{top:plain.topInk}})
    assert.equal(prescribed.topInk,plain.topInk)
    const wet=lookOf(id,'summer',{proportions:true,rain:true})
    if(wet.top==='raincoat')assert.equal(wet.topInk,plain.topInk)
    dyed++
  }
  assert.ok(dyed>70)
})

test('a scene decides height and colours, and never the person',()=>{
  for(let id=1;id<200;id++){
    const free=lookOf(id,'winter',{tall:1}),asked=lookOf(id,'winter',{tall:1,dress:{top:0x123456,bottom:0x654321,cap:0xffffff,kind:'work'}})
    assert.ok(asked.age>=18&&asked.height===1&&asked.topInk===0x123456&&asked.bottomInk===0x654321)
    assert.deepEqual([asked.face,asked.skin,asked.hair,asked.hairInk],[free.face,free.skin,free.hair,free.hairInk])
  }
})

test('street lamps light people on the street of a phone, and nobody in a tram or on a computer',()=>{
  const dressed=(...args:Parameters<typeof createLife>)=>{
    const life=createLife(...args)
    life.update({time:0,people:[person(1)],cars:[{id:5,x:3,y:0,z:0,yaw:0,speed:0}]})
    const keys=new Set<string>()
    life.group.traverse(m=>{
      if(m instanceof Mesh)keys.add((m.material as Material).customProgramCacheKey())
    })
    life.dispose()
    return keys
  }
  assert.equal(streetLight(),undefined,'a computer has its own lamps')
  usePhoneLamps()
  try{
    const aboard=dressed(),street=dressed(undefined,streetLight())
    assert.equal([...street].filter(key=>!aboard.has(key)).length,3,'bodies, cloth and paint')
  }finally{usePhoneLamps(false)}
})

test('riders behind the driver keep their place, and are posed in the first picture that looks at them',()=>{
  const all=createLife(),some=createLife()
  let back=false,time=100,z=0
  const riders=()=>Array.from({length:14},(_,i)=>person(4000+i,{x:i%4,y:1,z:z-9+i*2,yaw:i%2*Math.PI,pose:i%5?'sit':'stand',wears:i===8?'headphones':undefined}))
  let hidden=0
  const behind=(p:StreetPerson)=>(back?z-p.z:p.z-z)>2.5
  function frame(){
    time+=1/30;z-=.3
    const people=riders(),shared={time,eye:{x:1.5,y:2.4,z},people}
    all.update(shared)
    some.update({...shared,unseen:p=>{
      const out=behind(p)
      if(out)hidden++
      return out
    }})
    const full=corners(all.group),kept=corners(some.group)
    assert.equal(kept.length,full.length,'nobody loses a body')
    for(const [i,p] of kept.entries()){
      const deep=back?z-p.at.z:p.at.z-z
      // What differs is behind the picture.
      if(p.at.distanceTo(full[i].at)>1e-6)assert.ok(deep>0,`${deep} m behind`)
    }
  }
  for(let i=0;i<60;i++)frame()
  assert.ok(hidden>300)
  back=true
  frame()
  back=false
  frame()
  // Without a direction, as when water shows the tram, everybody is right at once.
  time+=1/30
  const shared={time,eye:{x:1.5,y:2.4,z},people:riders()}
  all.update(shared);some.update(shared)
  assert.deepEqual(corners(some.group),corners(all.group))
})

test('somebody who comes into view is drawn in part, and is whole afterwards',()=>{
  const life=createLife(),shares:number[]=[]
  for(const [i,fade] of [0,.5,undefined].entries()){
    life.update({time:10+i/30,people:[person(77,{fade})]})
    life.group.traverse(o=>{
      const pose:unknown=o.userData.pose
      if(o instanceof Mesh&&o.visible&&pose)shares.push((pose as {value:{image:{data:Float32Array}}}).value.image.data[7])
    })
  }
  assert.deepEqual(shares.map(v=>Math.min(v,1)),[0,.5,1])
})

test('rain changes outerwear without changing the person or replacing winter clothes',()=>{
  let coats=0
  for(let id=1;id<=64;id++){
    const dry=lookOf(id,'summer'),wet=lookOf(id,'summer',{rain:true})
    assert.deepEqual(wet.face,dry.face)
    assert.equal(wet.height,dry.height)
    assert.deepEqual(lookOf(id,'winter',{rain:true}),lookOf(id,'winter'))
    assert.equal(lookOf(id,'summer',{rain:true,officer:true}).top,'uniform')
    if(wet.top==='raincoat'){
      coats++
      assert.equal(wet.bare,false)
      for(const level of [0,1,2] as const){
        const form=buildFigure(wet,level)
        assert.ok(form.vertices<=rooms[level].vertices&&form.index.length<=rooms[level].faces*3)
      }
    }
  }
  assert.ok(coats>0&&coats<64)
})

test('a commuter lowers the umbrella beside the leg under a roof and keeps the tip off the ground',()=>{
  const previous=levels.indexOf(initialLevel)
  startGraphics(5)
  const life=createLife()
  try{
    const watch={x:1,y:2,z:5}
    for(const covered of [false,true]){
      life.update({time:11,season:'autumn',rain:true,people:[person(510002,{watch,covered})],eye:{x:0,y:1.6,z:2}})
      const props=new Box3()
      for(const m of life.group.children)if(m instanceof InstancedMesh&&m.visible&&m.count){
        m.computeBoundingBox()
        props.union(m.boundingBox!)
        if(!covered&&m.boundingBox!.max.x-m.boundingBox!.min.x>.95){
          const p=m.geometry.getAttribute('position')
          for(let i=0;i<p.count;i++)if(p.getY(i)>.16)
            assert.ok(Math.hypot(p.getX(i),p.getZ(i))<.00364,'daylight shows around the shaft')
        }
      }
      if(covered){
        assert.ok(props.min.y>0&&props.min.y<.2&&props.max.y<1.2)
        assert.ok(props.min.x>.12&&props.max.x<.34)
      }else assert.ok(props.max.y>1.8&&props.max.x-props.min.x>.95)
    }
  }finally{life.dispose();startGraphics(previous)}
})

test('a passenger who arrived in the rain lowers the hood and keeps the coat',()=>{
  const level=levels.indexOf(initialLevel)
  startGraphics(5)
  const life=createLife(),people=[person(3,{watch:{x:10,y:2,z:0}})]
  function shell(time:number,rain:boolean){
    life.update({time,rain,season:'summer',people,eye:{x:0,y:1.55,z:2}})
    let hood=0,coat=0
    for(const mesh of bodies(life.group)){
      const {position,color}=mesh.geometry.attributes
      for(const v of used(mesh))if(color.array[v*4+3]===stuffs.shell){
        if(position.getY(v)>1.58*UNIT)hood++
        else if(position.getY(v)<1.2*UNIT)coat++
      }
    }
    return {hood,coat}
  }
  try{
    const wet=shell(390,true)
    assert.ok(wet.hood&&wet.coat)
    assert.deepEqual(shell(400,false),wet)
    assert.deepEqual(shell(460,false),{hood:0,coat:wet.coat})
    assert.deepEqual(shell(461,false),{hood:0,coat:wet.coat})
    shell(500,true)
    assert.deepEqual(shell(510,true),wet)
  }finally{life.dispose();startGraphics(level)}
})

test('people open an umbrella when it starts to rain, in the hand that holds it, and keep their clothes',()=>{
  const id=Array.from({length:200},(_,i)=>i+1).find(id=>umbrellaOf(id,lookOf(id,'autumn')))!
  const life=createLife(),here=(rain:boolean,from:number,seconds:number)=>{
    for(let i=0;i<=seconds*30;i++)life.update({time:from+i/30,season:'autumn',rain,people:[person(id)],eye:{x:0,y:1.6,z:2}})
    let cloth:Vector3|undefined
    for(const m of life.group.children)if(m instanceof InstancedMesh&&m.visible&&m.count){
      const box=m.geometry.boundingBox??(m.geometry.computeBoundingBox(),m.geometry.boundingBox!)
      if(Math.abs(box.max.x-.5)<.02&&Math.abs(box.max.y-.17)<.02)cloth=new Vector3().setFromMatrixPosition(new Matrix4().fromArray(m.instanceMatrix.array))
    }
    const body=corners(life.group)
    return {cloth,points:body.length,hand:bounds(body.filter(p=>p.bones[1]===limb(1,'fingers')))}
  }
  const dry=here(false,0,2),wet=here(true,2,6),after=here(false,8,7)
  assert.equal(dry.cloth,undefined)
  assert.ok(wet.cloth&&wet.cloth.y>1.8&&wet.cloth.y<2.3,`${wet.cloth?.y}`)
  assert.equal(after.cloth,undefined)
  assert.equal(here(false,1,0).cloth,undefined,'rewinding a dry scene cannot reopen an umbrella')
  assert.ok(here(true,32,6).cloth)
  assert.ok(here(true,1,0).cloth,'the rain was already falling at the new starting time')
  assert.equal(wet.points,dry.points,'nobody changes clothes in sight')
  const hand=wet.hand.low.clone().add(wet.hand.high).multiplyScalar(.5)
  assert.ok(Math.hypot(hand.x-wet.cloth.x,hand.z-wet.cloth.z)<.16,'the shaft stands in the hand')
  life.dispose()
})

test('a winter passenger regains close detail after the previous neighbours leave',()=>{
  setSmallCrowd(true)
  const life=createLife(),neighbours=[1,2,3].map(id=>person(id,{x:id*.6})),rider=person(9,{x:8})
  const draw=(people:StreetPerson[],x:number)=>{
    for(let i=0;i<8;i++)life.update({time:i/30,season:'winter',people,eye:{x,y:1.6,z:0}})
  }
  try{
    draw([...neighbours,rider],0)
    draw([rider],7)
    assert.ok(corners(life.group).length>rooms[1].vertices)
  }finally{setSmallCrowd(false);life.dispose()}
})

test('a dog walks on planted paws, sits down when its owner stops, and holds the lead',async()=>{
  const {Pet}=await import('../web/life/people/dog.js')
  const {breeds,buildDog}=await import('../web/life/people/body/dog.js')
  const pose=new Float32Array(boneCount*12),point=new Vector3(),place=new Matrix4()
  const bone=(n:number)=>{
    const [a,b,c,d,e,f,g,h,i,j,k,l]=pose.subarray(n*12,n*12+12)
    return new Matrix4().set(a,b,c,d,e,f,g,h,i,j,k,l,0,0,0,1)
  }
  for(let id=0;id<breeds.length;id++){
    const forms=([0,1,2] as const).map(level=>buildDog(id,level))
    forms.forEach((form,level)=>{
      assert.ok(form.vertices<=rooms[level].vertices&&form.index.length/3<=rooms[level].faces)
      assert.ok(form.index.length/3<=[420,1450,5700][level],`breed ${id} takes ${form.index.length/3} triangles at level ${level}`)
    })
    const pet=new Pet(id),owner=person(id,{speed:1.3}),dog={side:.38,rise:.05,sniff:false}
    // The middle of the sole of each paw, and where it is now.
    const {position,skin}=forms[2],soles=[11,14,17,20].map(n=>{
      const points=Array.from({length:forms[2].vertices},(_,i)=>i).filter(i=>skin[i*4+1]===n&&skin[i*4+2]===65535&&position[i*4+1]<.004*UNIT)
      const middle=(k:number)=>points.reduce((sum,i)=>sum+position[i*4+k],0)/points.length/UNIT
      return {n,at:new Vector3(middle(0),0,middle(2))}
    })
    const paws=()=>{
      place.makeRotationY(pet.yaw).setPosition(pet.x,pet.y,pet.z)
      return soles.map(({n,at})=>at.clone().applyMatrix4(bone(n)).applyMatrix4(place))
    }
    let time=0,least=4
    const step=(speed:number)=>{
      time+=1/60
      owner.speed=speed
      owner.z-=speed/60
      pet.follow(owner,dog,time)
      pet.strike(pose,0)
    }
    for(let i=0;i<90;i++)step(1.3)
    const rests=[0,0,0,0]
    let before=paws()
    for(let i=0;i<240;i++){
      step(1.3)
      assert.ok(pose.every(Number.isFinite))
      const now=paws(),still=now.map((p,k)=>Math.hypot(p.x-before[k].x,p.z-before[k].z)<.004&&p.y<.05+.01)
      still.forEach((on,k)=>{if(on)rests[k]++})
      const down=still.filter(on=>on).length
      least=Math.min(least,down)
      before=now
    }
    assert.ok(least>=1,`breed ${id} flies`)
    for(const n of rests)assert.ok(n>90&&n<150,`breed ${id} rests its paws in ${rests} of 240 steps`)
    const rump=()=>new Vector3(0,.5,.3).applyMatrix4(bone(0)).y
    const high=rump()
    for(let i=0;i<180;i++)step(0)
    assert.ok(rump()<high*.6,'it sits')
    assert.ok(pet.held(point).distanceTo(new Vector3(owner.x,1,owner.z))<1.2)
  }
})

test('a dog shares the mesh of the people, and only its lead is drawn on its own',()=>{
  const life=createLife(),owner=person(2),eye={x:0,y:1.6,z:-2}
  const drawn=()=>{
    let meshes=0
    life.group.traverse(o=>{if(o instanceof Mesh&&o.visible&&!(o instanceof InstancedMesh&&!o.count))meshes++})
    return meshes
  }
  const draw=(people:StreetPerson[],from:number)=>{for(let i=0;i<8;i++)life.update({time:from+i/30,people,eye})}
  try{
    draw([owner],0)
    const alone=drawn(),faces=corners(life.group).length
    draw([{...owner,dog:{side:.38,rise:0,sniff:false}}],1)
    assert.equal(drawn(),alone+1)
    assert.ok(corners(life.group).length>faces+3000)
    draw([owner],2)
    assert.equal(drawn(),alone)
    assert.equal(corners(life.group).length,faces)
  }finally{life.dispose()}
})

test('shoppers carry their own load in zero, one or both hands',()=>{
  const counts=new Set<number>()
  for(let id=1;id<=64;id++){
    const a=person(id),b=person(id)
    shopping(a)
    shopping(b)
    assert.deepEqual(a.hands,b.hands)
    counts.add(Number(!!a.hands?.left)+Number(!!a.hands?.right))
  }
  assert.deepEqual(counts,new Set([0,1,2]))
})

test('near bodies stay light on a phone',()=>{
  // As many as version 3.8.0 drew. A phone has little memory for graphics, so details for computers must not reach it.
  const most={summer:9820,autumn:10100,winter:10170},looks=Array.from({length:60},(_,i)=>100+i*7)
  for(const season of ['summer','autumn','winter'] as const){
    const bodies=looks.map(id=>buildFigure(lookOf(id,season,{}),2,{},false,'spare')),mean=(of:(f:typeof bodies[number])=>number)=>bodies.reduce((sum,f)=>sum+of(f),0)/bodies.length
    const triangles=mean(f=>f.index.length/3),points=mean(f=>f.vertices)
    assert.ok(triangles<=most[season],`${triangles.toFixed(0)} triangles in ${season}`)
    assert.ok(points<=6070,`${points.toFixed(0)} points in ${season}`)
  }
})

test('the close street portrait reshapes the jaw without moving the eyes or adding triangles',()=>{
  const look=lookOf(184,'winter')
  const face=(chin:number)=>buildFigure({...look,face:{...look.face,chin}},2,{},false,'portrait')
  const short=face(0),long=face(1)
  assert.deepEqual(short.index,long.index)
  const bottom=(form:typeof short)=>{
    let chin=Infinity
    for(let i=0;i<4*form.vertices;i+=4){
      if(form.skin[i]===gazing.eyes)assert.deepEqual(short.position.subarray(i,i+3),long.position.subarray(i,i+3))
      if(form.skin[i]===bones.head&&form.color[i+3]===stuffs.skin&&form.position[i+2]/UNIT<-.07)chin=Math.min(chin,form.position[i+1]/UNIT)
    }
    return chin
  }
  assert.ok(bottom(short)>bottom(long)+.006)
})
