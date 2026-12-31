import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,InstancedMesh,Mesh,MeshLambertMaterial,PerspectiveCamera,OrthographicCamera,Vector3,type BufferGeometry} from 'three'

import {startGraphics} from '../web/render/levels.js'

// The rule holds on High and Ultra only.
startGraphics(5)
const {Slim,THICK,slimBlock}=await import('../web/render/slim.js'),{HALF,leastOf}=await import('../web/render/gpu/slender.js')
const {Batch,linePose,paint}=await import('../web/render/mesh.js')
const {vertexOf}=await import('./fixtures/shader-uniforms.mjs')
const {shape}=await import('../web/life/people/kit.js')
const {carMotion}=await import('../web/render/optics/velocity.js')

const thinOf=(g:BufferGeometry)=>g.getAttribute('thin')
const drawn=(draw:(b:InstanceType<typeof Batch>)=>void)=>{
  const b=new Batch()
  draw(b)
  return b.mesh(paint(),'test')!.geometry
}

test('long thin parts know the way from their middle to each corner, and walls and blocks stay out',()=>{
  const p=linePose(100,5,200,.7)
  for(const draw of [(b:InstanceType<typeof Batch>)=>{b.axis(p,1,2,3,.04,.06,3,0xffffff)},(b:InstanceType<typeof Batch>)=>{b.beam([0,0,0],[3,1,2],.04,.06,0xffffff)}]){
    const g=drawn(draw),thin=thinOf(g),run=g.getAttribute('run')
    assert.equal(thin.count,g.attributes.position.count)
    for(let i=0;i<thin.count;i++){
      const o=[thin.getX(i),thin.getY(i),thin.getZ(i)].map(v=>v*THICK),w=[run.getX(i),run.getY(i),run.getZ(i)]
      assert.ok(Math.abs(Math.hypot(...o)-Math.hypot(.02,.03))<.002)
      assert.ok(Math.abs(o[0]*w[0]+o[1]*w[1]+o[2]*w[2])<.002)
    }
  }
  assert.ok(thinOf(drawn(b=>{b.post([1,2,3],.05,4,0xffffff)})))
  assert.ok(thinOf(drawn(b=>{b.wire([1,2,3],[5,2,3],.01,0xffffff)})))
  assert.equal(thinOf(drawn(b=>{b.axis(p,0,0,0,4,3,.2,0xffffff);b.axis(p,0,0,9,.2,.2,.2,0xffffff);b.post([0,0,0],.4,9,0xffffff)})),undefined)
})

test('only the bars of a row draw lots, and the lots are spread evenly along it',()=>{
  const g=drawn(b=>{
    for(let i=0;i<40;i++)b.beam([i*.12,0,0],[i*.12,1,0],.02,.02,0xffffff)
    for(const h of [0,1])b.beam([0,h,0],[4.8,h,0],.05,.05,0xffffff)
    // The pieces of one cable are no row.
    for(let i=0;i<9;i++)b.beam([i,3,0],[i+1,3,0],.03,.03,0xffffff)
  }),thin=thinOf(g),x=g.attributes.position,lots:number[]=[]
  for(let i=0;i<thin.count;i++){
    if(i<40*24){if(i%24===0)lots.push(thin.getW(i));else assert.equal(thin.getW(i),lots.at(-1))}
    else assert.equal(thin.getW(i),0,`${x.getX(i)}`)
  }
  assert.ok(lots.every(l=>l>0&&l<=1))
  // Wherever half of them have gone, no gap is wider than three bars.
  const left=lots.flatMap((l,i)=>l<.5?[i]:[])
  assert.ok(left.length>15&&left.length<25)
  assert.ok(left.every((n,i)=>!i||n-left[i-1]<=3))
})

test('the spokes of a bicycle hold a line too, and its tyres stay as they are',()=>{
  const slim=new Slim(),wheel=shape(({rod,tube})=>{
    tube(0x242729,0,0,0,.323,.021,32)
    for(let i=0;i<20;i++)rod(0x858988,new Vector3(),new Vector3(0,.3*Math.sin(i*Math.PI/10),.3*Math.cos(i*Math.PI/10)),.002,.002,3)
  },slim),{thin,run,position}=wheel.attributes,tyre=33*6
  for(let i=0;i<tyre;i++)assert.equal(Math.hypot(thin.getX(i),thin.getY(i),thin.getZ(i)),0)
  let held=0
  for(let i=tyre;i<position.count;i++)if(Math.hypot(thin.getX(i),thin.getY(i),thin.getZ(i))>0){
    held++
    assert.ok(Math.hypot(run.getX(i),run.getY(i),run.getZ(i))>.97)
  }
  assert.ok(held>=20*6)
})

test('the four samples of a point cannot miss a line of the least width',()=>{
  // Where the card looks inside a point, for two and more directions of a line.
  const spots=[[-.125,-.375],[.375,-.125],[-.375,.125],[.125,.375]]
  const hits=(width:number,at:number)=>{let n=0;for(let i=-2;i<3;i++)for(const [x] of spots)if(Math.abs(i+x-at)<width/2)n++;return n}
  const counts=(width:number)=>new Set(Array.from({length:97},(_,i)=>hits(width,i/97+.001)))
  assert.ok(Math.min(...counts(2*HALF))>=2)
  assert.ok(counts(.2).has(0))
  const eye=new PerspectiveCamera(60,1.6,.1,100)
  // A line at 50 m that is so wide covers as much of a picture of 1080 rows.
  assert.ok(Math.abs(2*50*leastOf(eye,1080)-2*HALF*(2*50*Math.tan(Math.PI/6)/1080))<1e-9)
  assert.equal(leastOf(new OrthographicCamera(),1080),0)
})

test('the shader widens what is thin, alone or as instances, and leaves the rest alone',()=>{
  const material=paint(),shapes=[drawn(b=>{b.beam([0,0,0],[3,1,2],.04,.06,0xffffff)}),slimBlock(new BoxGeometry(.16,1,.16),.03)]
  for(const [i,g] of shapes.entries()){
    g.deleteAttribute('uv')
    const mesh=i?new InstancedMesh(g,new MeshLambertMaterial(),2):new Mesh(g,material),code=vertexOf(mesh)
    assert.match(code,/thin/)
    assert.match(code,/cross/)
  }
  assert.doesNotMatch(vertexOf(new Mesh(new BoxGeometry(),new MeshLambertMaterial())),/cross/)
})

test('a cable that is a filtered line from afar gives up its tube there, and no other line does',()=>{
  const slim=new Slim(),p=[0,.05,0,0,-.05,0,9,.05,0,9,-.05,0]
  slim.note([...p,...p],0,4,[0,0,0],[9,0,0],true)
  slim.note([...p,...p],4,8,[0,0,0],[9,0,0])
  const corners=slim.corners(8)!
  for(let i=0;i<8;i++)assert.equal(corners[i*8+3],i<4?-127:0)
})

test('the wheels of a bicycle roll: where they meet the road they rest, and the hub goes with the rider',()=>{
  const motion=carMotion(),eye=new PerspectiveCamera(60,1.6,.1,100),rider={id:7,x:0,y:-1,z:-5,pose:'cycle'}
  eye.updateMatrixWorld()
  motion.update(eye,undefined,1/60,undefined,undefined,[{...rider}])
  motion.update(eye,undefined,1/60,undefined,undefined,[{...rider,x:.08}])
  assert.equal(motion.count.value,1)
  const {x,w}=motion.rows[3]
  assert.ok(Math.abs(x+.08)<1e-6)
  // The angle takes the foot of a wheel as far forwards as the rider takes it back.
  assert.ok(Math.abs(w*.344-.08)<1e-6)
  motion.update(eye,undefined,1/60,undefined,undefined,[{...rider,id:8,pose:'walk'}])
  motion.update(eye,undefined,1/60,undefined,undefined,[{...rider,id:8,x:.02,pose:'walk'}])
  assert.equal(motion.rows[3].w,0)
})
