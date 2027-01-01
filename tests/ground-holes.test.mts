import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh,type BufferGeometry,type Material} from 'three'
import {complete,type Work} from '../web/core/works.js'
import {carve,type Sheet} from '../web/town/ground/carve.js'
import {readHoles} from '../web/town/ground/holes.js'
import {root} from './fixtures/baseline.mjs'
import {startGame} from './fixtures/game.mjs'
import {compareGround,goneBy,spots} from './fixtures/ground-holes.mjs'

const never=()=>false
const grid=(wide:number,deep:number)=>{
  const index=new Uint16Array(6*(wide-1)*(deep-1))
  let p=0
  for(let k=0;k<deep-1;k++)for(let i=0;i<wide-1;i++){
    const a=i+k*wide
    index.set([a,a+wide,a+1,a+1,a+wide,a+wide+1],p)
    p+=6
  }
  return index
}
/** Rolling ground 40 metres wide, from `x`,`z`. */
function field(x:number,z:number):Sheet{
  const position=new Float32Array(3*41*41),normal=new Float32Array(position.length)
  for(let k=0;k<41;k++)for(let i=0;i<41;i++){
    position.set([x+i,5+Math.sin(i*.3)*2+Math.cos(k*.4),z+k],3*(i+41*k))
    normal[3*(i+41*k)+1]=1
  }
  return {position,normal,index:grid(41,41)}
}
const outline=[[4,4],[20,6],[22,18],[12,12],[5,21]]
const turns=outline.map(([x,z],i)=>{
  const [u,v]=outline[(i+1)%outline.length]
  return `if((p.y>${z}.)!=(p.y>${v}.)&&p.x<(${u}.-${x}.)*(p.y-${z}.)/(${v}.-${z}.)+${x}.)inside=!inside;`
}).join('')
const cases:Record<string,string>={
  'a box':'if(worldPos.x>8.&&worldPos.x<14.25&&worldPos.z>8.&&worldPos.z<9.5)discard;',
  'corners exactly on the grid':'{vec2 p=worldPos.xz;if(p.x>8.&&p.x<16.&&p.y>8.&&p.y<16.)discard;}',
  'a turned box between two heights':'{vec2 p=worldPos.xz-vec2(20.,20.);float s=dot(p,vec2(.8,.6)),v=dot(p,vec2(-.6,.8));if(abs(s)<6.&&abs(v)<2.5&&worldPos.y>4.&&worldPos.y<6.2)discard;}',
  'a flared entrance with two ramps':'{float s=worldPos.x,u=worldPos.z-20.;float a=clamp((s-4.)/3.,0.,1.),b=clamp((s-15.)/2.,0.,1.);if(s>1.&&s<32.&&u>-(2.+3.*a-b)&&u<2.+2.*a+2.*b+.25*max(0.,s-23.))discard;}',
  'a passage that widens':'{vec2 p=worldPos.xz-vec2(20.,3.);float s=dot(p,vec2(-.0635,.998)),w=dot(p,vec2(.998,.0635)),lo=mix(-1.4,-3.4,clamp(s/24.,0.,1.)),hi=mix(2.6,4.7,clamp(s/24.,0.,1.));if(s>.13&&s<29.&&w>lo+.037&&w<hi-.025&&worldPos.y<8.)discard;}',
  'a stair under a sloping roof':'{vec2 p=worldPos.xz;float s=(p.x-5.)/20.;if(min(s,1.-s)>0.&&abs(p.y-20.)<3.&&worldPos.y>mix4)discard;}'.replace('mix4','3.*(1.-s)+7.*s'),
  'an outline with a bay':`{vec2 p=worldPos.xz;bool inside=false;${turns}if(inside&&worldPos.y>1.)discard;}`,
  'two that overlap':'if(worldPos.x>8.&&worldPos.x<14.&&worldPos.z>8.&&worldPos.z<12.)discard;{vec2 q=worldPos.xz-vec2(12.,11.);if(max(abs(q.x+q.y),abs(q.x-q.y))<4.)discard;}',
  'a table of cells':'{const uint gone[2]=uint[2](1009254u,24u);vec2 q=worldPos.xz-vec2(10.,10.);if(q.x>=0.&&q.y>=0.&&q.x<12.&&q.y<12.){int cell=int(q.x*.5)*6+int(q.y*.5);if((gone[cell>>5]>>uint(cell&31)&1u)==1u)discard;}}',
  'a slit of two millimetres':'if(abs(worldPos.x-worldPos.z*.5-7.)<.001&&worldPos.z>5.)discard;',
}
test('the cut ground is the ground that the shader showed',()=>{

  for(const [name,text] of Object.entries(cases))for(const flip of [1,-1]){
    const before=field(0,0),{solids,rest}=complete(readHoles(text,[0,0,40,40]))
    assert.equal(rest,'',name)
    if(flip<0)solids.reverse()
    const after=complete(carve(before,solids)),{faults,compared,inHole}=compareGround(before,after,goneBy(text),never,4000,spots([0,0,40,40],solids))
    assert.deepEqual(faults,[],name)
    assert.ok(compared>1500&&(inHole>50||name.includes('slit')),`${name}: ${compared} ${inHole}`)
  }
})
test('ground without a hole stays the very same',()=>{
  const sheet=field(0,0)
  assert.equal(complete(carve(sheet,[])),sheet)
  assert.equal(complete(carve(sheet,complete(readHoles('if(worldPos.x>8.&&worldPos.x<9.&&worldPos.y>50.)discard;',[0,0,40,40])).solids)),sheet)
})
test('an opening in the skirt of a tile leaves the ground beside it alone',()=>{
  const text=`{vec3 n=cross(dFdx(worldPos),dFdy(worldPos));if(abs(worldPos.z-(40.))<.008&&abs(n.x)+abs(n.y)<.01*abs(n.z)){
    if(worldPos.x>=10.5&&worldPos.x<=20.25&&worldPos.y>-1.&&worldPos.y<1.+.1*(worldPos.x-10.5))discard;}}`
  const ground=field(0,0),corners=ground.position.length/3,position=[...ground.position],normal=[...ground.normal],index=[...ground.index]
  // An upright skirt below the last row, as at the edge of a tile.
  for(let i=0;i<41;i++){
    const at=3*(i+41*40)
    position.push(ground.position[at],ground.position[at+1]-8,40)
    normal.push(0,1,0)
    if(i)index.push(i-1+41*40,corners+i-1,i+41*40,i+41*40,corners+i-1,corners+i)
  }
  const before:Sheet={position:new Float32Array(position),normal:new Float32Array(normal),index:new Uint16Array(index)}
  const {solids,rest}=complete(readHoles(text,[-1,-1,41,41]))
  assert.equal(rest,'')
  assert.deepEqual(solids.map(s=>s.facing),['z'])
  const after=complete(carve(before,solids))
  /** Square metres of the ground, and of the skirt with those that lie in the opening. */
  const areas=({position:p,index}:Sheet)=>{
    const gone=goneBy(text,'z')
    let level=0,skirt=0,open=0
    for(let f=0;f<index.length;f+=3){
      const [a,b,c]=[0,1,2].map(k=>3*index[f+k]),d=[0,1,2].map(k=>p[b+k]-p[a+k]),e=[0,1,2].map(k=>p[c+k]-p[a+k])
      const size=Math.hypot(d[1]*e[2]-d[2]*e[1],d[2]*e[0]-d[0]*e[2],d[0]*e[1]-d[1]*e[0])/2
      const upright=[a,b,c].every(v=>p[v+2]===40)
      if(!upright)level+=size
      else{
        skirt+=size
        const mid=[0,1,2].map(k=>(p[a+k]+p[b+k]+p[c+k])/3)
        if(gone(mid[0],mid[1],mid[2]))open+=size
      }
    }
    return {level,skirt,open}
  }
  const was=areas(before),is=areas(after),hole=9.75*2+.1*9.75**2/2
  assert.ok(Math.abs(is.level-was.level)<.001,'the ground stays')
  assert.ok(Math.abs(was.skirt-is.skirt-hole)<.01,`${was.skirt-is.skirt} of ${hole} square metres`)
  assert.equal(is.open,0)
})
test('what has round sides or follows the eye stays with the shader',()=>{
  const round='{vec2 p=worldPos.xz-vec2(20.,20.);if(dot(p,p)<9.)discard;}',eye='{vec2 e=cameraPosition.xz;if(e.x>0.&&worldPos.x>30.)discard;}'
  const {solids,rest}=complete(readHoles(round+cases['a box']+eye,[0,0,40,40]))
  assert.equal(solids.length,1)
  assert.equal(goneBy(rest)(20,5,20),true)
  assert.equal(goneBy(rest)(10,5,9),false)
  assert.equal((rest.match(/discard/g)??[]).length,2)
})

test('all distant ground of the city opens where its stations say',{skip:root?false:'needs a compiled city'},async t=>{
  Reflect.set(globalThis,'surveyBatch',process.env.SURVEY_STEPS)
  const {stage:{city,camera,ctx},stop}=await startGame()
  t.after(stop)
  // Approach Aalto underground. Between street updates the bore can finish
  // the queued cuts, so the first open frame has none to do synchronously.
  city.terrain.cull(-7100,-1630,500,'ahead')
  await city.terrain.ready()
  city.terrain.cull(-7100,-1630,500,'ahead')
  for(let i=0;i<1000;i++)city.underground(camera,ctx,1)
  assert.equal(city.terrain.cull(-7100,-1630,500),0)
  // A ride through the city at 45 metres a second, 60 frames a second, with eight short steps of work in a frame.
  const steps:number[]=[],ride=async(z:number)=>{
    let late=0
    for(let x=-9000;x<9000;x+=34){
      const hurried=city.terrain.cull(x,z,1000)
      // The files come in long before the ground is near. Only the work on them counts here.
      await city.terrain.ready()
      // Right after the jump to the start the ground round about is still being laid.
      if(x>-8700)late+=hurried
      const begin=steps.length
      for(let step=0;step<45*8;step++){
        const start=performance.now()
        if(!city.terrain.prepare(0))break
        steps.push(performance.now()-start)
      }
      if(steps.length-begin===360)console.log('full quota',x,z)
    }
    return late
  }
  console.log('cold',await ride(-1200),await ride(-4800))
  // The stations work out their own texts ahead of this. The second time only the ground is left.
  steps.length=0
  console.log('warm',await ride(-1200),await ride(-4800))
  if(process.env.SURVEY_STEPS)return
  steps.sort((a,b)=>b-a)
  t.diagnostic(`${steps.length} steps on the way, the longest ${steps.slice(0,8).map(v=>v.toFixed(1)).join(' ')} ms, one in a hundred ${steps[Math.floor(steps.length/100)]?.toFixed(1)} ms`)
  t.diagnostic(`started after ${Math.round(performance.now()/1000)} s`)
  // Only the ground near one place is loaded at a time, so go round the whole city.
  const all=new Map<string,Mesh<BufferGeometry,Material>>(),[west,north,east,south]=city.meta.bounds
  for(let x=west+1400;x<east+1400;x+=2800)for(let z=north+1400;z<south+1400;z+=2800){
    city.terrain.cull(x,z,1600)
    await city.terrain.ready()
    city.terrain.cull(x,z,1600)
    for(const o of city.terrain.distant.children)if(o instanceof Mesh)all.set(String(o.userData.origin),o)
  }
  const patches=[...all.values()],cut=patches.filter(m=>String(m.userData.cuts).trim())
  assert.ok(cut.length,'no openings in the distant ground')
  let compared=0,inHole=0
  const wrong:string[]=[],longest:number[]=[]
  for(const mesh of cut){
    const {position,normal}=mesh.geometry.attributes,text=String(mesh.userData.cuts),rest=String(mesh.material.userData.cuts)
    const after={position:position.array,normal:normal.array,index:mesh.geometry.index!.array} as Sheet,p=after.position
    // The old corners keep their places, row by row, before all new ones.
    const wide=Array.from({length:100},(_,i)=>i).find(i=>i&&p[3*i+2]!==p[2])!
    let deep=1
    while(p[3*wide*deep]===p[0]&&p[3*wide*deep+2]>p[3*wide*(deep-1)+2])deep++
    const before:Sheet={position:p.slice(0,3*wide*deep),normal:after.normal.slice(0,3*wide*deep),index:grid(wide,deep)}
    const {min,max}=mesh.geometry.boundingBox!,area=[min.x,min.z,max.x,max.z] as const,{solids}=complete(readHoles(text,area))
    // Every step at its fastest of three times, so that a busy computer does not count. One that seems too long gets nine more.
    const fastest:number[]=[]
    for(let turn=0;turn<3||turn<12&&Math.max(...fastest)>=4;turn++){
      const work=(function*():Work<Sheet>{return yield* carve(before,(yield* readHoles(text,area)).solids)})()
      for(let n=0,done=false;!done;n++){
        const start=performance.now()
        done=!!work.next().done
        fastest[n]=Math.min(fastest[n]??Infinity,performance.now()-start)
      }
    }
    longest.push(Math.max(...fastest))
    const got=compareGround(before,after,goneBy(text),goneBy(rest),1500,spots(area,solids))
    compared+=got.compared
    inHole+=got.inHole
    if(got.faults.length)wrong.push(`${area.map(Math.round).join(' ')}: ${got.faults.length} faults, first ${got.faults.slice(0,3).join(', ')}`)
  }
  const shaders=new Set(patches.map(m=>m.material))
  t.diagnostic(`${patches.length} patches, ${cut.length} with openings, ${shaders.size} shaders, ${compared} points, ${inHole} in holes, after ${Math.round(performance.now()/1000)} s`)
  assert.deepEqual(wrong,[])
  t.diagnostic(`longest step ${Math.max(...longest).toFixed(1)} ms`)
  // A frame has two milliseconds for this. GitHub's machines are slower than a player's.
  assert.ok(Math.max(...longest)<4,'a step that would hold up a frame')
  // The stations inside `rest` are few. One shader for each patch again would make rides stutter.
  assert.ok(shaders.size*5<cut.length,`${shaders.size} shaders for ${cut.length} patches`)
})
