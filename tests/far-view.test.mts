import {hills} from '../web/town/ground/hills.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {BoxGeometry,Frustum,Group,Matrix4,Mesh,PerspectiveCamera,Scene,Vector3} from 'three'
import {freezeStaticSubtree,markStaticLayer,staticBoundsOf,staticLayerOf,syncStaticLayer} from '../web/render/gpu/still.js'
import {colour,number,pair} from '../web/render/gpu/nodes.js'
import {FarGround,SQUARE,readLand,type Land} from '../web/town/ground/far-ground.js'
import {SkylineSquares,readSkyline} from '../web/town/ground/skyline-squares.js'
import {createScreen} from '../web/render/screen.js'
import {farView} from '../web/scene/far-view.js'
import {skirtDrop,terrainKit} from '../web/town/ground/terrain.js'
import {makeHorizon} from '../web/town/buildings/index.js'
import {calm} from './calm-sky.mjs'
import {landOf,squaresOf} from './far-land.mjs'

const base64=(data:Uint8Array)=>Buffer.from(data).toString('base64')
const house=(id:string,x=0)=>[1,8,'office',[x,0,x+10,0,x+10,10,x,10],id,1]
const trees=[500,310,400,687,2]
type Tiles=Readonly<Record<string,{houses?:unknown;trees?:readonly number[]}>>

/** A square as compiler/far_view.py writes it. */
function skyline(tiles:Tiles){
  const parts=Object.entries(tiles).map(([key,{houses,trees=[]}])=>({key,trees:Int16Array.from(trees),
    houses:Buffer.from(houses===undefined?'':JSON.stringify(houses))}))
  let head=JSON.stringify(parts.map(({key,trees,houses})=>[key,houses.length,trees.length]))
  if(head.length%2)head+=' '
  const size=Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  return Uint8Array.from(gzipSync(Buffer.concat([Buffer.from('RCS1'),size,Buffer.from(head),
    ...parts.map(p=>Buffer.from(p.trees.buffer)),...parts.map(p=>p.houses)]))).buffer
}
const unzipped=async(bytes:ArrayBuffer)=>new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
const distant=(squares:SkylineSquares,planted:unknown[]=[],mobile=false)=>makeHorizon({squares},{u:{skyMid:colour(),horizon:colour(),unaided:number(),night:number(),snow:number(),awake:pair(1,1),shutter:number(1)}},
  {makeTile(items){planted.push(items);return new Group()}},true,new Set(),mobile)
async function quietly(run:()=>Promise<void>){
  const {warn}=console
  console.warn=()=>{}
  try{await run()}finally{console.warn=warn}
}
const soon=()=>new Promise(resolve=>setTimeout(resolve,5))

// The bit planes that compiler/far_view.py writes.
function fold(grid:Int16Array,side:number){
  const stride=Math.ceil(grid.length/8),out=new Uint8Array(16*stride)
  const at=(i:number,k:number)=>i<0||k<0?0:grid[i*side+k]
  for(let n=0;n<grid.length;n++){
    const i=Math.floor(n/side),k=n%side
    const delta=(at(i,k)-at(i,k-1)-at(i-1,k)+at(i-1,k-1))<<16>>16
    const folded=(delta<<1^delta>>15)&65535
    for(let bit=0;bit<16;bit++)if(folded>>bit&1)out[bit*stride+(n>>3)]|=1<<(n&7)
  }
  return out
}

test('a square of far ground reads its heights and kinds of ground',()=>{
  const steps=Int16Array.from({length:192*60},(_,i)=>i%700-90),ground=Uint8Array.from(steps,(_,i)=>i%24)
  const square={version:1,side:192,unit:5,planes:base64(fold(steps,192)),ground:base64(ground)}
  const land=readLand(square)
  assert.deepEqual(land.h,steps.map(v=>v*5))
  assert.deepEqual(land.ground,ground)
  for(const wrong of [{...square,version:2},{...square,ground:base64(ground.subarray(1))},{...square,unit:0},{...square,planes:undefined}])
    assert.throws(()=>readLand(wrong),/Invalid/)
})

// A map that begins and ends in the middle of squares, on both sides of zero.
const bounds=[-2112,-576,2304,1920] as const,wide=(bounds[2]-bounds[0])/8+1,deep=(bounds[3]-bounds[1])/8+1
const heights=Int16Array.from({length:wide*deep},(_,i)=>100+(i*37)%2900),kinds=Uint8Array.from(heights,(_,i)=>i%24)

test('far ground in squares has every height and kind of ground of the whole grid',async()=>{
  const far=await landOf(bounds,heights,kinds),[a,b]=far.shift
  for(let row=0;row<deep;row++)for(let column=0;column<wide;column++){
    const n=row*wide+column
    if(far.height(column,row)!==heights[n]||far.picture[(row+b)%far.wrap*far.wrap+(column+a)%far.wrap]!==kinds[n])
      assert.fail('Another value at '+column+', '+row)
  }
  assert.deepEqual(far.patch(180,60,72,72),Int16Array.from({length:73*73},(_,i)=>heights[(60+Math.floor(i/73))*wide+180+i%73]))
  const x=-1.5,z=1534,u=(x-bounds[0])/8,v=(z-bounds[1])/8,i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,at=(c:number,r:number)=>heights[r*wide+c]/100
  assert.ok(Math.abs(far.relief(x,z)!-((at(i,j)*(1-s)+at(i+1,j)*s)*(1-t)+(at(i,j+1)*(1-s)+at(i+1,j+1)*s)*t))<1e-9)
  for(const [x,z] of [[-2113,0],[0,-577],[2304,0],[0,1920]])assert.equal(far.relief(x,z),undefined)
})

test('squares load around the player, wait longer after a failure, and go when they are far behind',()=>quietly(async()=>{
  const asked:string[]=[],land:Land={side:192,h:new Int16Array(192*192),ground:new Uint8Array(192*192)}
  const ids=Array.from({length:12},(_,i)=>i+'_0')
  let fail=true
  const far=new FarGround([0,0,12*SQUARE,SQUARE],8,new Set(ids),async id=>{
    asked.push(id)
    if(id==='1_0'&&fail)throw Error('No connection')
    return land
  })
  far.want(100,700,1000)
  await far.ready()
  await soon()
  // Within reach, and one square more.
  assert.deepEqual(asked,['0_0','1_0'])
  assert.equal(far.relief(100,700),0)
  assert.equal(far.relief(SQUARE+100,700),undefined)
  assert.equal(far.patch(150,0,72,72),undefined,'a patch waits for all of its ground')
  far.want(200,700,1000)
  await soon()
  assert.equal(asked.length,2,'no storm of requests')
  fail=false
  far.want(9*SQUARE+700,700,1000)
  await far.ready()
  await soon()
  assert.deepEqual(asked.slice(2).sort(),['10_0','11_0','7_0','8_0','9_0'])
  assert.equal(far.relief(100,700),undefined)
}))

test('distant ground that arrives late is laid without a jump of the player',async()=>{
  const squares=squaresOf(bounds,heights,kinds)
  let open=()=>{}
  const line=new Promise<void>(resolve=>{open=resolve})
  const kit=terrainKit({bounds},new FarGround(bounds,8,new Set(squares.keys()),async id=>{await line;return squares.get(id)!}),calm())
  assert.equal(kit.cull(0,600,700),0)
  assert.equal(kit.distant.children.length,0)
  assert.equal(kit.arrived(),false)
  open()
  await kit.ready()
  await soon()
  for(let step=0;step<200;step++){
    if(kit.arrived())assert.equal(kit.cull(0,600,700,false),0,'nothing is laid in a hurry')
    kit.prepare(0)
  }
  const late=kit.distant.children.map(({userData})=>String(userData.origin)).sort()
  const whole=terrainKit({bounds},await landOf(bounds,heights,kinds),calm())
  whole.cull(0,600,700)
  assert.ok(late.length>5)
  assert.deepEqual(late,whole.distant.children.map(({userData})=>String(userData.origin)).sort())
})

test('distant ground below a near tile is not drawn, and comes back when the tile goes',async()=>{
  const all=[0,0,1152,1152] as const,kit=terrainKit({bounds:all},await landOf(all,Int16Array.from({length:145*145},()=>300)),calm())
  /** Square metres of ground over each square of 192 m, past the edge as one. */
  const areas=()=>{
    const found=new Map<string,number>()
    for(const mesh of kit.distant.children){
      assert.ok(mesh instanceof Mesh)
      const p=mesh.geometry.attributes.position.array,{index}=mesh.geometry
      for(let f=0;f<index.count;f+=3){
        const [a,b,c]=[0,1,2].map(k=>3*index.getX(f+k)),x=(p[a]+p[b]+p[c])/3,z=(p[a+2]+p[b+2]+p[c+2])/3
        const size=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]))/2,key=x<0||z<0||x>1152||z>1152?'past':Math.floor(x/192)+'_'+Math.floor(z/192)
        if(size)found.set(key,(found.get(key)??0)+size)
      }
    }
    return found
  }
  kit.mark({i:2,k:1},true)
  kit.cull(576,576,2000)
  const whole=192*192,first=areas()
  assert.equal(first.get('2_1'),undefined,'laid after the tile')
  assert.equal(first.size,36)
  assert.equal(first.get('1_1'),whole)
  kit.mark({i:3,k:4},true)
  kit.mark({i:5,k:5},true)
  const second=areas()
  assert.deepEqual(['2_1','3_4','5_5'].map(key=>second.get(key)),[undefined,undefined,undefined])
  assert.equal(second.size,34)
  assert.equal(second.get('past'),first.get('past'),'what is pulled outwards stays')
  for(const tile of [{i:2,k:1},{i:3,k:4},{i:5,k:5}])kit.mark(tile,false)
  const last=areas()
  assert.equal(last.size,37)
  assert.ok([...last].every(([key,size])=>key==='past'||size===whole))
})

test('an opening beyond the last survey is cut out of the ground that is pulled outwards',async()=>{
  // The outermost ground reaches 288 metres past the map. This hole lies out there.
  const h=Int16Array.from({length:193*193},(_,i)=>i%193<74&&Math.floor(i/193)<74?-10:i%500),all=[0,0,1536,1536] as const
  const kit=terrainKit({bounds:all},await landOf(all,h),calm(),undefined,'if(worldPos.x>1700.&&worldPos.x<1720.&&worldPos.z>1000.&&worldPos.z<1030.)discard;')
  kit.cull(1536,1015,2000)
  // One slab is all under water.
  assert.equal(kit.distant.children.length,8)
  let covers=0,near=0
  for(const mesh of kit.distant.children){
    assert.ok(mesh instanceof Mesh)
    const p=mesh.geometry.attributes.position.array,{index}=mesh.geometry
    for(let f=0;f<index.count;f+=3){
      const [a,b,c]=[0,1,2].map(k=>3*index.getX(f+k))
      const over=(x:number,z:number)=>[[a,b],[b,c],[c,a]].every(([u,v])=>(p[v]-p[u])*(z-p[u+2])-(p[v+2]-p[u+2])*(x-p[u])<=0)
      if(over(1710.3,1015.7))covers++
      if(over(1725.3,1015.7))near++
    }
  }
  assert.deepEqual({covers,near},{covers:0,near:1})
})

test('houses and trees of a square share its bytes, whatever the letters in their names',async()=>{
  for(const id of ['Töölö','Töölöx']){
    const data=await unzipped(skyline({'0_0':{houses:[house(id)],trees},'1_0':{houses:[]},'2_0':{trees}}))
    const [both,sky,forest]=readSkyline(data)
    assert.deepEqual(both.items?.rows(),[house(id)])
    assert.deepEqual(both.payload,Int16Array.from(trees))
    assert.deepEqual(sky.items?.rows(),[])
    assert.equal(sky.payload,undefined)
    assert.equal(forest.items,undefined)
    assert.equal(forest.payload?.buffer,data)
    assert.throws(()=>readSkyline(data.slice(0,-2)),/Invalid/)
  }
  assert.throws(()=>readSkyline(new ArrayBuffer(12)),/Invalid/)
  const [wrong]=readSkyline(await unzipped(skyline({'0_0':{houses:[[1,8,'office',{},'id']]}})))
  assert.throws(()=>wrong.items?.rows(),/Invalid/)
})

for(const mobile of [false,true])test(`far houses and trees return after a cancelled visit (mobile=${mobile})`,async()=>{
  const files=new Map([['0_0',skyline({'0_0':{houses:[house('a')],trees}})],['-4_-4',skyline({'-32_-32':{houses:[house('b',-6100)]}})]])
  const planted:unknown[]=[],h=distant(new SkylineSquares(new Set(files.keys()),async id=>files.get(id)!),planted,mobile)
  const visit=(at:number)=>h.update(at,at,new Set(),400,mobile)
  visit(-6000)
  visit(0)
  await h.ready()
  h.pump(Infinity)
  assert.deepEqual([...h.byKey.keys()],['0_0'])
  assert.equal(planted.length,1)
  assert.equal(h.root.children.length,1)
  visit(-6000)
  await h.ready()
  assert.deepEqual([...h.byKey.keys()],['-32_-32'])
  visit(0)
  await h.ready()
  h.pump(Infinity)
  assert.deepEqual([...h.byKey.keys()],['0_0'])
  assert.equal(planted.length,2)
  assert.deepEqual(planted[1],planted[0])
})

test('a slow skyline leaves the first view usable and appears where the player is',async()=>{
  let send=(_:ArrayBuffer)=>{}
  const h=distant(new SkylineSquares(new Set(['0_0']),()=>new Promise<ArrayBuffer>(resolve=>{send=resolve})))
  h.update(0,0,new Set(),1450)
  await h.ready(0)
  await h.ready(5)
  assert.equal(h.root.children.length,0)
  send(skyline({'0_0':{houses:[house('a')]}}))
  await h.ready()
  h.pump(Infinity)
  assert.equal(h.root.children.length,1)
})

test('the skyline knows how far it stands without a gap',async()=>{
  const h=distant(new SkylineSquares(new Set(['0_0','1_0']),async id=>id==='0_0'?
    skyline({'1_0':{houses:[house('a',200)]},'4_0':{houses:[house('b',780)]}}):skyline({'8_0':{houses:[house('c',1540)]}})))
  h.update(0,96,new Set(),1700)
  assert.equal(h.reach,0,'nothing has loaded')
  await h.ready()
  const reached=[h.reach]
  while(h.pump(Infinity,1))reached.push(h.reach)
  assert.deepEqual(reached,[...reached].sort((a,b)=>a-b))
  assert.equal(reached.length,4)
  assert.ok(reached[0]<200&&reached[1]>300&&reached[1]<780&&reached[3]===1700,String(reached))
})

test('a damaged square leaves a gap without stopping the game or the lights',()=>quietly(async()=>{
  let asked=0
  const files=new Map([['0_0',new TextEncoder().encode('lost').buffer],['1_0',skyline({'8_0':{houses:[house('b',1540)]}})]])
  const h=distant(new SkylineSquares(new Set(files.keys()),async id=>{asked++;return files.get(id)!}))
  h.update(600,0,new Set(),1450)
  await h.ready()
  h.pump(Infinity)
  h.update(660,0,new Set(),1450)
  assert.equal(h.root.children.length,1)
  assert.equal(asked,2)
  // City of lights goes through all houses.
  const names:string[]=[]
  for await(const rows of h.shells())names.push(...rows.map(([,,,,id])=>id))
  assert.deepEqual(names,['b'])
}))

test('a city lists its squares, and one of an older form says what to do',async()=>{
  const asked:string[]=[],index={version:2,step:8,square:SQUARE,raised:{'12-0':[[3,9]]}}
  const {land,raised,squares}=farView({bounds:[-1536,0,1536,1536],extras:['lamps.rc','land--1-0.rc','skyline-0-0.rc','map--1-0.rc']},index,async name=>{
    asked.push(name)
    return name.startsWith('land')?Uint8Array.from(gzipSync(JSON.stringify({version:1,side:192,unit:1,
      planes:base64(fold(new Int16Array(192*192).fill(250),192)),ground:base64(new Uint8Array(192*192))}))).buffer:skyline({})
  })
  land.want(0,700,700)
  squares.want(0,700,700)
  await Promise.all([land.ready(),squares.ready()])
  assert.deepEqual(asked,['land--1-0.rc','skyline-0-0.rc'])
  assert.equal(land.relief(-100,700),2.5)
  assert.deepEqual(raised,{'12-0':[[3,9]]})
  assert.throws(()=>farView({bounds:[0,0,1,1]},{version:1,step:8},async()=>new ArrayBuffer()),/compiler\.far_view/)
})

test('terrain skirts close every gap between detail steps without hanging into rooms below',()=>{
  const field=(height:(x:number,z:number)=>number)=>Int16Array.from({length:193*193},(_,i)=>Math.round(height(i%193,Math.floor(i/193))*100))
  const flat=field(()=>12),slope=field((x,z)=>12+x*.1+z*.05)
  const deepest=(h:Int16Array,edge:number)=>Math.max(...skirtDrop(h,edge))
  for(const edge of [0,1,2,3]){
    assert.ok(deepest(flat,edge)<.0501)
    assert.ok(deepest(slope,edge)<.1)
  }
  const rough=field(x=>12+(x%7)*.4),drop=skirtDrop(rough,0)
  const line=(step:number,x:number)=>{
    const a=x-x%step
    return x===a?rough[x]:rough[a]+(rough[a+step]-rough[a])*(x-a)/step
  }
  let widest=0
  for(let x=0;x<=192;x++){
    const levels=[1,2,4].map(step=>line(step,x)/100),gap=Math.max(...levels)-Math.min(...levels)
    widest=Math.max(widest,gap)
    // A coarse skirt has points only every 4 m, and is straight between them.
    const a=x-x%4,b=Math.min(192,a+4)
    assert.ok(drop[x]>=gap&&drop[a]+(drop[b]-drop[a])*(x-a)/4>=gap)
  }
  assert.ok(widest>.5)
  assert.ok(deepest(rough,1)<.0501)
  // The cutting at the end of an edge, and the hill over a tunnel beside it.
  const bank=field((_x,z)=>z<40?12:z<43?16+z*.1:24)
  for(const edge of [1,3]){
    const drop=skirtDrop(bank,edge)
    assert.ok(drop[41]>2)
    assert.ok(drop[60]<.0501)
  }
})

test('the shore keeps the signed map page and the optional regional grid replaces it',async()=>{
  const sea=new Uint8Array(9*9).fill(255),h=new Int16Array(9*9).fill(420)
  sea[0]=2
  const far=await landOf([-32,-32,32,32],h,sea)
  assert.deepEqual([...far.hills.slice(-4)],[24,255,127,127])
  assert.deepEqual([...far.hills.slice(0,4)],[0,0,128,128])
  const meta={bounds:[-32,-32,32,32]},index={version:2,step:8,square:1536,raised:{}}
  const grid=Uint8Array.from({length:18},(_,i)=>i)
  const load=()=>Promise.reject(Error('No file expected'))
  const {land}=farView(meta,{...index,relief:base64(grid)},load)
  assert.equal(land.regional,true)
  assert.deepEqual(land.hills,grid)
  assert.throws(()=>farView(meta,{...index,relief:base64(grid.slice(2))},load),/Invalid regional relief/)
})

test('the relief omits the centre, stays out of shadows and restores its inner ring on phone',async()=>{
  const land=await landOf(bounds,heights,kinds),sky=calm()
  const layer=hills(land,sky.u,terrainKit({bounds},land,sky))
  const pieces=layer.mesh.children.filter(o=>o instanceof Mesh),shore=pieces.filter(o=>o.name==='Kaukoranta')
  assert.ok(shore.length>1&&pieces.length>shore.length&&pieces.length===layer.mesh.children.length)
  assert.ok(pieces.every(o=>!o.castShadow))
  const triangles=[]
  for(const reach of [720,1850,720]){
    layer.update(reach,0,0)
    let all=0
    for(const {geometry:grid} of shore){
      const size=grid.drawRange.count,p=grid.attributes.position
      assert.ok(size>0&&size<grid.index!.count)
      all+=size/3
      for(let i=0;i<size;i+=6){
        const ids=[0,1,2,5].map(j=>grid.index!.getX(i+j))
        assert.ok(ids.some(id=>Math.hypot(p.getX(id),p.getZ(id))>=reach-96))
      }
    }
    triangles.push(all)
  }
  assert.equal(triangles[0],triangles[2])
  assert.ok(triangles[1]<triangles[0])
})

test('a piece of the far ground is left out only while none of it is in view',async()=>{
  const land=await landOf(bounds,heights,kinds),sky=calm(),layer=hills(land,sky.u,terrainKit({bounds},land,sky)),place=new Vector3()
  const eye=new PerspectiveCamera(60,.55,.1,8000),shore=layer.mesh.children.filter(o=>o instanceof Mesh&&o.name==='Kaukoranta') as Mesh[]
  layer.update(720,300,-200)
  let drawn=0,looks=0
  for(let turn=0;turn<24;turn++)for(const tilt of [-.5,0,.3]){
    eye.position.set(320,9,-215)
    eye.rotation.set(tilt,turn/24*2*Math.PI,0,'YXZ')
    eye.updateMatrixWorld(true)
    layer.follow(eye.position.x,eye.position.z)
    const view=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
    for(const piece of shore){
      looks++
      if(piece.intersectsFrustum(view)){
        drawn++
        continue
      }
      const {index,drawRange,attributes:{position:p}}=piece.geometry
      // The shader lays the grid on whole steps, and its height is anywhere up to a wooded hill.
      for(let i=0;i<drawRange.count;i+=7)for(const y of [-12,127])
        assert.ok(!view.containsPoint(place.set(eye.position.x-30+p.getX(index!.getX(i)),y,eye.position.z-30+p.getZ(index!.getX(i)))))
    }
  }
  assert.ok(drawn<looks*.5,`${drawn} of ${looks}`)
})

test('no piece of the far town takes numbers of another along when it grows',async()=>{
  const land=await landOf(bounds,heights,kinds),sky=calm(),layer=hills(land,sky.u,terrainKit({bounds},land,sky))
  layer.update(720,300,-200)
  const lists=(layer.mesh.children.filter(o=>o instanceof Mesh&&o.name==='Kaupunkikuva') as Mesh[])
    .flatMap(({geometry:{index,attributes}})=>[index,...Object.values(attributes)])
  assert.ok(lists.length>3)
  assert.equal(new Set(lists).size,lists.length)
})

test('the far ground is not left out as a group by the size of its shapes',async()=>{
  const land=await landOf(bounds,heights,kinds),sky=calm(),layer=hills(land,sky.u,terrainKit({bounds},land,sky)),city=new Group()
  city.add(layer.mesh)
  markStaticLayer(city)
  freezeStaticSubtree(layer.mesh)
  assert.ok(staticBoundsOf(layer.mesh)!.radius>=1e5)
  syncStaticLayer(city)
  const {cells,unbounded}=staticLayerOf(city)!
  assert.equal(cells.length,0)
  assert.equal(unbounded.length,layer.mesh.children.length)
})

test('a house in front of the middle of the map does not hide the far ground',async()=>{
  const land=await landOf(bounds,heights,kinds),sky=calm(),layer=hills(land,sky.u,terrainKit({bounds},land,sky))
  const scene=new Scene(),camera=new PerspectiveCamera(60,1,.1,8000),houses=new Group(),wall=new BoxGeometry(60,40,10).translate(0,10,20),house=new Mesh(wall)
  const screen=createScreen(scene,camera)
  screen.behind(houses)
  screen.keep(house,[Array.from(wall.toNonIndexed().attributes.position.array,v=>v*100)],0,0)
  houses.add(house)
  scene.add(houses,layer.mesh)
  // It looks north, and the middle of the map lies behind the house.
  camera.position.set(0,2,60)
  layer.update(720,0,60)
  layer.follow(0,60)
  // Drawing measures a shape that has no size yet.
  for(const piece of layer.mesh.children as Mesh[])if(!piece.geometry.boundingSphere)piece.geometry.computeBoundingSphere()
  for(let i=0;i<6;i++){
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.onBeforeRender({} as never,scene,camera,null as never,null as never,null as never)
    assert.equal(screen.hidden.length,0)
    screen.restore()
  }
})
