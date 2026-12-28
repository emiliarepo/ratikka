import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {Clearance,Corridor,Lane,posts,wires,type ClearGround,type ClearTile} from '../web/scene/clearance.js'
import {Points} from '../web/core/route.js'
import {Flight} from '../web/ui/photo/flight.js'
import {Lens,type CameraGame} from '../web/scene/lens.js'
import {Gait} from '../web/core/gait.js'
import {metroSight} from '../web/scene/metro-world.js'
import type {MetroJourney} from '../web/travel/metro/journey.js'

type Prop=NonNullable<ClearTile['props']>[number]
const block=(x0:number,z0:number,x1:number,z1:number,top:number):ClearTile['buildings'][number]=>({top,rings:[[[[x0,z0],[x1,z0],[x1,z1],[x0,z1]]]]})
const light=(x:number,z:number):Prop=>['light',x,0,z,0,1]
const city=(tile:ClearTile,surface:ClearGround['surface']=()=>({y:0,blocked:false}))=>({
  meta:{sea:-5,bounds:[-900,-900,900,900] as [number,number,number,number]},tiles:new Map([['0_0',tile]]),surface
} satisfies ClearGround&{meta:object})
const settings={fov:66,reduced:false,touch:false}

function follow(ground:ClearGround,hz:number,seconds:number,step:(p:{x:number;y:number;z:number;bearing:number;pitch:number},t:number)=>void){
  Object.assign(globalThis,{innerWidth:1440,innerHeight:900})
  const eye=new PerspectiveCamera(),lens=new Lens(eye,ground),p={x:50,y:0,z:50,bearing:0,pitch:0}
  const game={mode:'walk',walking:true,view:'follow',walker:p,velocity:{x:0,z:0}} as unknown as CameraGame
  const seen=[]
  for(let i=0;i<=hz*seconds;i++){
    step(p,i/hz)
    lens.update(game,{player:null},1/hz,settings,{})
    seen.push({arm:Math.hypot(eye.position.x-p.x,eye.position.z-p.z),eye:eye.position.clone(),
      feet:new Vector3(p.x,p.y,p.z).project(eye).y,shown:game.showAvatar!==false})
  }
  return seen
}
const jump=(values:readonly number[],hz:number)=>Math.max(...values.slice(2).map((v,i)=>Math.abs(v-2*values[i+1]+values[i])*hz))

for(const hz of [15,60]){
  test(`${hz} Hz: a row of thin poles never moves the camera in and out`,()=>{
    const props=Array.from({length:12},(_,i)=>light(50.6,30+i*4))
    const seen=follow(city({buildings:[],props}),hz,16,(p,t)=>{p.z=80-t*2.5})
    const arms=seen.map(s=>s.arm)
    assert.ok(Math.min(...arms)>3.5,`arm ${Math.min(...arms)}`)
    assert.ok(jump(arms,hz)<1)
  })
  test(`${hz} Hz: turning with the back to a wall eases the arm in and keeps the feet`,()=>{
    const ground=city({buildings:[block(30,52,70,60,20)]}),clear=new Clearance(ground)
    const seen=follow(ground,hz,8,(p,t)=>{p.bearing=-2+t*.5})
    const arms=seen.map(s=>s.arm)
    assert.ok(Math.min(...arms)<2.1&&Math.max(...arms)>3.5)
    assert.ok(jump(arms,hz)<3,`jump ${jump(arms,hz)}`)
    for(const {eye,feet,shown} of seen){
      assert.ok(eye.z<52)
      if(shown)assert.ok(feet>-1,`feet ${feet}`)
    }
    assert.ok(clear.reach({x:50,y:1.6,z:50},{x:50,y:1.6,z:56})-2<1e-9)
  })
  test(`${hz} Hz: an orbit past a roof keeps its centre and never jumps`,()=>{
    const ground=city({buildings:[block(60,80,90,110,18)]}),clear=new Clearance(ground)
    const b=new Flight({x:75,y:0,z:50,tx:0,tz:-1},ground,66,clear)
    b.orbit={x:75,y:1.8,z:50};b.radius=45;b.armPitch=b.pitch=b.tilt=-.25;b.armYaw=b.yaw=b.heading=-1.5
    const seen:Vector3[]=[]
    for(let i=0;i<hz*28;i++){
      b.step(1/hz,{})
      const at=new Vector3(b.x,b.y,b.z)
      seen.push(at)
      assert.ok(!(b.x>60&&b.x<90&&b.z>80&&b.z<110&&b.y<18))
      // The gaze still meets the centre.
      const flat=Math.hypot(75-b.x,50-b.z)
      assert.ok(Math.abs(b.y+flat*Math.tan(b.pitch)-1.8)<.05)
    }
    const arms=seen.map(p=>p.distanceTo(new Vector3(75,1.8,50)))
    assert.ok(Math.min(...arms)<40)
    for(let i=2;i<seen.length;i++){
      const bend=seen[i].clone().addScaledVector(seen[i-1],-2).add(seen[i-2]).length()*hz
      assert.ok(bend<12,`bend ${bend}`)
    }
  })
  test(`${hz} Hz: bird mode goes round poles, over wires and under a bridge`,()=>{
    const ground=city({buildings:[],props:[light(50,30)]},(_x,z,y=1/0)=>z<10&&z>0&&y>7?{y:8,blocked:false,object:{}}:{y:0,blocked:false})
    const clear=new Clearance(ground)
    clear.wires=()=>wires([{points:Points.of(Array.from({length:30},(_,i)=>[30+i*2,0,20]))}])
    const b=new Flight({x:50,y:0,z:60,tx:0,tz:-1},ground,66,clear)
    b.place(50.1,45,5.4);b.yaw=b.heading=0;b.pitch=b.tilt=0
    let pole=9,wire=9,last=b.x
    for(let i=0;i<hz*6;i++){
      b.step(1/hz,{forward:1})
      pole=Math.min(pole,Math.hypot(b.x-50,b.z-30))
      wire=Math.min(wire,Math.hypot(b.y-5.5,b.z-20))
      assert.ok(Math.abs(b.x-last)<.5)
      last=b.x
    }
    assert.ok(b.z<-5&&b.y<7,'passed under the deck')
    assert.ok(pole>.6&&wire>.4,`${pole} ${wire}`)
  })
  test(`${hz} Hz: changing between the eyes and the camera behind goes on with the walk`,()=>{
    Object.assign(globalThis,{innerWidth:1440,innerHeight:900})
    const eye=new PerspectiveCamera(),lens=new Lens(eye,city({buildings:[]})),p={x:50,y:0,z:80,bearing:.4,pitch:-.1}
    const velocity={x:Math.sin(.4)*2.2,z:-Math.cos(.4)*2.2}
    const game={mode:'walk',walking:true,view:'walk',walker:p,velocity} as unknown as CameraGame
    let last:Vector3|undefined
    for(let i=0;i<hz*4;i++){
      if(i===hz||i===hz*3)lens.next(game)
      p.x+=velocity.x/hz;p.z+=velocity.z/hz
      lens.update(game,{player:null},1/hz,settings,{})
      assert.equal(eye.rotation.y,-.4)
      assert.equal(velocity.x,Math.sin(.4)*2.2)
      if(last)assert.ok(eye.position.distanceTo(last)*hz<20,`${eye.position.distanceTo(last)*hz} m/s`)
      last=eye.position.clone()
      if(i===hz*2)assert.ok(game.showAvatar&&Math.hypot(eye.position.x-p.x,eye.position.z-p.z)>3)
    }
    assert.equal(game.showAvatar,false)
    assert.ok(Math.hypot(eye.position.x-p.x,eye.position.z-p.z)<.05)
  })
  test(`${hz} Hz: shoes and body take a kerb without a jump`,()=>{
    const gait=new Gait(),floor=(_x:number,z:number)=>z<0?.17:0,p={x:0,y:0,z:1,bearing:0}
    const heights:number[][]=[]
    for(let i=0;i<hz*2;i++){
      p.z-=1.4/hz;p.y=p.z<0?.17:0
      gait.advance(p,1/hz,{floor})
      heights.push([gait.floor,...gait.feet.map(f=>f.y)])
    }
    for(let i=1;i<heights.length;i++)for(let k=0;k<3;k++)assert.ok(Math.abs(heights[i][k]-heights[i-1][k])<=(k?2.4:.8)/hz+.01)
    assert.ok(Math.abs(gait.floor-.17)<.001)
    for(const f of gait.feet)if(!f.swinging)assert.ok(f.y>.169)
  })
}
for(const hz of [15,60])test(`${hz} Hz: the eye climbs a Metro stair evenly`,()=>{
  const person={x:0,y:0,z:0,bearing:0,pitch:0},eye=new PerspectiveCamera()
  const rig=metroSight({walking:true,person} as unknown as MetroJourney,eye,{} as ClearGround,{fov:66,reduced:true})
  const seen:number[]=[]
  for(let i=0;i<hz*4;i++){
    person.z-=1.2/hz
    person.y=Math.max(0,Math.floor(-person.z/.3))*.17
    rig.frame(undefined,1/hz,false)
    seen.push(eye.position.y-1.66)
    assert.ok(Math.abs(person.y-seen[i])<.25)
  }
  // A tread is 17 cm. No frame may pass on more of it than the ease allows.
  const most=.25*-Math.expm1(-15/hz)
  for(let i=1;i<seen.length;i++)assert.ok(seen[i]>=seen[i-1]&&seen[i]-seen[i-1]<most)
})
test('a lane change is smooth and waits for a clear gain',()=>{
  const lane=new Lane(),run=(busy:number)=>lane.step([6.7,5.7],at=>at===6.7?busy:.1,1/30,1.8,false)
  assert.equal(run(0),6.7)
  for(let i=0;i<30;i++)assert.equal(run(.4),6.7)
  let last=6.7
  for(let i=0;i<150;i++){
    const at=run(2)
    assert.ok(last-at>=0&&last-at<.03)
    last=at
  }
  assert.ok(last<5.75)
})
test('stop signs and masts stand where they are drawn',()=>{
  const [mast,sign]=posts([[4,1,5]],[{origin:{x:0,y:0,z:0,tx:1,tz:0},sign:{width:3.8,side:1}}])
  assert.deepEqual([mast.x,mast.z,mast.top],[4,5,9])
  assert.ok(sign.x>5&&sign.z>1.4&&sign.z<3.8)
})

test('the branches of a spruce begin near the ground, and people walk under a linden',()=>{
  const crossed=(kind:string)=>new Clearance(city({buildings:[],plants:[[50,0,50,12,kind]]}))
    .crossed({x:51.5,y:2,z:40},{x:51.5,y:2,z:60},.1)
  assert.ok(crossed('spruce')>0)
  assert.equal(crossed('linden'),0)
})

test('from a courtyard the house around it hides the street',()=>{
  const yard:[number,number][]=[[20,20],[40,20],[40,40],[20,40]],house=block(10,10,50,50,18)
  const clear=new Clearance(city({buildings:[{...house,rings:[[...house.rings[0],yard]]}]}))
  const eye={x:30,y:1.6,z:30},tram={x:30,y:2,z:70}
  assert.ok(Math.abs(clear.reach(eye,tram)-10)<.01)
  // Above the roof nothing is in the way, and a building around the eye itself still does not count.
  assert.ok(clear.reach({...eye,y:25},{...tram,y:25})>39.9)
  assert.ok(clear.reach({x:15,y:1.6,z:15},{x:15,y:1.6,z:-20})>34.9)
})

test('a turned camera measures the space beside the track again over a few frames, the near places first',()=>{
  const corridor=new Corridor()
  let free=5,seen:number[]=[]
  const look=(at:number,key:string,cut=false,track='a')=>{
    seen=[]
    corridor.look(at,track,key,cut,s=>{seen.push(s);return {free,roof:Infinity,posts:[]}})
    return seen.length
  }
  assert.equal(look(0,'east',true),25)
  assert.equal(look(0,'east'),0)
  free=2
  assert.equal(look(0,'north'),4)
  assert.ok(seen.every(s=>Math.abs(s)<=6))
  assert.equal(corridor.views.filter(([,f])=>f===2).length,4)
  let frames=1
  while(look(0,'north'))frames++
  assert.equal(frames,7)
  assert.ok(corridor.views.every(([,f])=>f===2))
  // New places are measured at once, and so is everything after a cut or on another track.
  assert.equal(look(3,'north'),1)
  assert.equal(look(3,'west',true),25)
  assert.equal(look(3,'west',false,'b'),25)
})
