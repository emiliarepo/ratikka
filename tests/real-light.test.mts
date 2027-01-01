import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,MeshLambertMaterial,Object3D,PerspectiveCamera,Ray,Scene,Vector3} from 'three'
import {vec3} from 'three/tsl'
import {MeshStandardNodeMaterial} from 'three/webgpu'
import {meanWith} from '../web/render/optics/cells.js'
import {GROUND,growLump} from '../web/render/optics/lumps.js'
import {pieceOf} from '../web/render/optics/shapes.js'
import {BRANCH,NAMES,SHAPE,growTree,leafOf} from '../web/render/optics/tree.js'
import {contactShade} from '../web/render/dress.js'
import {Undershade} from '../web/vehicles/undershade.js'
import {createPeople} from '../web/life/people/crowd.js'
import {batches} from '../web/life/people/kit.js'
import {allAround,bodiesOf,hidden,joinTrees} from '../web/render/real/near.js'
import {cityGlass} from '../web/town/buildings/glass.js'
import {opened} from '../web/render/real/meter.js'
import {STEPS} from '../web/render/real/wgsl.js'
import {Still} from '../web/scene/still.js'
import {parcels,type RealLight} from '../web/render/real/index.js'

const stone=new MeshLambertMaterial({color:0x998877})
function town(){
  const scene=new Group()
  for(let i=0;i<30;i++){
    const house=new Mesh(new BoxGeometry(12,20,12),stone)
    house.position.set(i%6*30-75,10,Math.floor(i/6)*30-60)
    scene.add(house)
  }
  const posts=new InstancedMesh(new BoxGeometry(.4,5,.4),stone,20)
  for(let i=0;i<20;i++)posts.setMatrixAt(i,new Matrix4().makeTranslation(i*3-30,2.5,14))
  scene.add(posts)
  scene.updateMatrixWorld(true)
  return scene
}

test('every triangle around the eye hangs in the joined tree once, inside its boxes',()=>{
  const lumps=allAround(town(),[],new Vector3(0,2,0)),{rows,shapes,count}=joinTrees(lumps.map(l=>growLump(l))),seen=new Set<number>()
  assert.equal(count,30*12+20*12)
  const walk=(at:number,low:number[],high:number[])=>{
    if(at<0){
      const {first,many}=leafOf(at)
      for(let i=first;i<first+many;i++){
        assert.ok(!seen.has(i),'met twice')
        seen.add(i)
        for(let k=0;k<3;k++){
          const p=shapes[i*SHAPE*4+k]
          assert.ok(p>=low[k]-1e-3&&p<=high[k]+1e-3)
        }
      }
      return
    }
    for(const side of [0,1]){
      const o=at*BRANCH*4+side*8
      // A tree of a single leaf has a second side that no ray can reach.
      if(rows[o]>1e8)continue
      walk(rows[at*BRANCH*4+3+side*4],[...rows.slice(o,o+3)],[...rows.slice(o+4,o+7)])
    }
  }
  walk(0,[-1e9,-1e9,-1e9],[1e9,1e9,1e9])
  assert.equal(seen.size,count)
})

/** The walk of a ray as the card takes it: how many steps, and metres to the first shape. */
function walked({rows,shapes}:ReturnType<typeof joinTrees>,from:readonly number[],way:readonly number[],reach:number){
  const enter=(o:number)=>{
    let near=0,far=best
    for(let k=0;k<3;k++){
      const a=(rows[o+k]-from[k])/way[k],b=(rows[o+4+k]-from[k])/way[k]
      near=Math.max(near,Math.min(a,b))
      far=Math.min(far,Math.max(a,b))
    }
    return near<=far?near:1e9
  }
  const stack:number[]=[],ray=new Ray(new Vector3(...from),new Vector3(...way)),[p,q,r,hit]=[0,0,0,0].map(()=>new Vector3())
  let best=reach,at=0,steps=0,deep=0
  for(;;){
    steps++
    let back=at<0
    if(back){
      const {first,many}=leafOf(at)
      for(let i=first;i<first+many;i++){
        p.fromArray(shapes,i*12);q.fromArray(shapes,i*12+4).add(p);r.fromArray(shapes,i*12+8).add(p)
        if(ray.intersectTriangle(p,q,r,false,hit))best=Math.min(best,hit.distanceTo(ray.origin))
      }
    }else{
      const o=at*BRANCH*4,one=enter(o),two=enter(o+8),names=[rows[o+3],rows[o+7]]
      if(Math.min(one,two)>=1e8)back=true
      else{
        if(one>two)names.reverse()
        if(Math.max(one,two)<1e8)deep=Math.max(deep,stack.push(names[1]))
        at=names[0]
      }
    }
    if(back){
      if(!stack.length)return {steps,best,deep}
      at=stack.pop()!
    }
  }
}

test('the name of a leaf is exact in a float for every triangle there is room for',()=>{
  const last=4e6
  for(const first of [0,1,last-1,last])for(let many=1;many<=NAMES;many++)assert.deepEqual(leafOf(Math.fround(-(first*NAMES+many))),{first,many})
  const corners=Float32Array.from({length:9*50},(_,i)=>Math.sin(i*12.9898)*9),{rows}=growTree(corners,50)
  for(let o=3;o<rows.length;o+=4)if(o%16<8&&rows[o]<0)assert.ok(leafOf(rows[o]).many<=NAMES)
})

test('a ray from below a shoe reaches whoever stands there, though the squares of the city lie over one another',()=>{
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  const heap=(name:string,boxes:readonly (readonly number[])[])=>growLump({name,pieces:boxes.map(([x,y,z,w,h,d])=>{
    const {attributes:{position},index}=new BoxGeometry(w,h,d),at={array:position.array as Float32Array,stride:3,offset:0,scale:1}
    return {at,index:index!.array as Uint16Array,first:0,end:36,both:true,places:new Float32Array(new Matrix4().makeTranslation(x,y,z).elements),tints:new Float32Array([1,1,1])}
  })})
  // Each square reaches from the tunnel to the roofs.
  const squares=Array.from({length:300},(_,n)=>heap('square '+n,Array.from({length:60},(_,i)=>[(random()-.5)*300,i%3?random()*30:-5-random()*3,(random()-.5)*300,1+random()*3,1+random()*2,1+random()*3])))
  const body=heap('person',[[0,-14,0,.5,1.8,.4]]),tree=joinTrees([body,...squares])
  let most=0,sum=0
  for(let i=0;i<300;i++){
    const turn=random()*6.283,lean=.1+random()*.15,{steps,best,deep}=walked(tree,[.01,-15,.01],[Math.cos(turn)*lean,Math.sqrt(1-lean*lean),Math.sin(turn)*lean],200)
    assert.ok(best<.2,'went past the person')
    assert.ok(deep<64)
    most=Math.max(most,steps)
    sum+=walked(tree,[3,-15,3],[Math.cos(turn)*.6,.8,Math.sin(turn)*.6],200).steps
  }
  assert.ok(most<STEPS/4&&sum/300<STEPS/8,`${most} steps at most to the person, ${sum/300} on average to the roof`)
})

test('the same shapes can be joined again, as the first light starts with some of them',()=>{
  const grown=allAround(town(),[],new Vector3(0,2,0)).map(l=>growLump(l))
  joinTrees(grown.slice(0,5))
  const once=joinTrees(grown),again=joinTrees(grown)
  assert.deepEqual(once.rows,again.rows)
  assert.deepEqual(once.shapes,again.shapes)
})

test('what is far, small, hidden or bent by the card stays out, and the nearest comes first',()=>{
  const scene=town(),count=()=>allAround(scene,[],new Vector3(0,2,0)).flatMap(l=>'pieces' in l?l.pieces:[]).length,before=count()
  const add=(o:Object3D)=>{scene.add(o);scene.updateMatrixWorld(true);return count()-before}
  const far=new Mesh(new BoxGeometry(20,20,20),stone);far.position.x=2000
  const tiny=new Mesh(new BoxGeometry(.05,.05,.05),stone);tiny.position.x=100
  const hidden=new Mesh(new BoxGeometry(9,9,9),stone);hidden.visible=false
  const bent=new Mesh(new BoxGeometry(9,9,9),Object.assign(new MeshBasicMaterial(),{positionNode:{}}))
  for(const o of [far,tiny,hidden,bent])assert.equal(add(o),0)
  assert.equal(add(new Mesh(new BoxGeometry(9,9,9),stone)),1)
  const eye=new Vector3(75,2,60),[first]=allAround(town(),[],eye)
  assert.ok('pieces' in first)
  assert.ok(Math.hypot(first.pieces[0].places[12]-eye.x,first.pieces[0].places[14]-eye.z)<30)
})

test('an eye far below the street follows nothing of the town above, or the sun there would shine into its station',()=>{
  const scene=town(),eye=new Vector3(0,-13,0),hall=new Mesh(new BoxGeometry(60,5,200),stone),shaft=new Mesh(new BoxGeometry(4,16,4),stone)
  hall.position.y=-12
  shaft.position.y=-6
  scene.add(hall,shaft)
  scene.updateMatrixWorld(true)
  const pieces=(lid?:number)=>allAround(scene,[{key:'0',x:-96,z:-96,h:new Int16Array(193*193)}],eye,lid)
  const all=pieces(),deep=pieces(-1),count=(lumps:typeof all)=>lumps.reduce((n,l)=>n+('pieces' in l?l.pieces.length:0),0)
  assert.ok(all.some(l=>'ground' in l)&&count(all)>30)
  // The stairs begin in the hall and lead through the street.
  assert.ok(deep.every(l=>'pieces' in l))
  assert.equal(count(deep),2)
})

test('an empty place has a tree that no ray can hit',()=>{
  const {rows,count}=joinTrees([])
  assert.equal(count,0)
  assert.ok(rows[0]>1e8&&rows[8]>1e8)
})

test('light is followed once all is still, and let go when the eye or the sky moves',()=>{
  const camera=new PerspectiveCamera(),light={frame:()=>true,dispose:()=>{gone++},start:()=>Promise.resolve()}
  let gone=0,made=0,sky='noon'
  const make=()=>new Still(camera,()=>{made++;return light as unknown as RealLight},()=>sky,()=>assert.fail())
  const rest=(s:Still)=>{for(let i=0;i<9;i++)s.rest(false)}
  const busy=make()
  for(let i=0;i<9;i++)busy.rest(true)
  assert.ok(!busy.on,'not while the street still fills')
  for(let i=0;i<9;i++){camera.position.x+=.1;busy.rest(false)}
  assert.ok(!busy.on,'not on the way')
  for(const move of [()=>{camera.position.z+=.01},()=>{camera.rotateY(.01)},()=>{camera.fov+=1},()=>{sky+='!'}]){
    const s=make()
    rest(s)
    assert.ok(s.on)
    assert.equal(s.frame(),'drawn')
    move()
    assert.equal(s.frame(),'moved')
    s.dispose()
    assert.ok(!s.on)
  }
  assert.equal(made,4)
  assert.equal(gone,4)
})

test('a camera leaves a night dark and closes for bright snow',()=>{
  const place=(light:number)=>Float32Array.from({length:4096},(_,i)=>[light,1,.3,20][i%4]),sky=Float32Array.from({length:4096},(_,i)=>[9,0,0,-1][i%4])
  assert.ok(opened(place(.02)).gain<opened(place(.2)).gain)
  assert.ok(opened(place(.2)).gain>opened(place(2)).gain)
  assert.ok(opened(place(.02)).gain*.02<opened(place(.2)).gain*.2,'a night stays darker')
  const lit=place(.04)
  for(let i=0;i<lit.length;i+=40)lit[i]=3
  assert.ok(opened(lit).gain<opened(place(.04)).gain,'a lit tram does not burn out')
  // The white tunnel below the tracks gave .32 on average and was opened to 1.65.
  assert.ok(opened(place(.32)).gain*.32<.31,'white walls keep their tiles')
  assert.equal(opened(sky).gain,1)
  assert.equal(opened(new Float32Array(0)).gain,1)
})

test('the card gets the work in small parcels that leave no row out',()=>{
  for(const [row,rows,high] of [[0,2000,1080],[64,8,1080],[1040,64,1080],[0,40,40]] as const){
    const all=[...parcels(row,rows,high)]
    assert.ok(all.every(([,many])=>many>0&&many<=32))
    assert.equal(all[0][0],row)
    for(let i=1;i<all.length;i++)assert.equal(all[i][0],all[i-1][0]+all[i-1][1])
    assert.equal(all.at(-1)![0]+all.at(-1)![1],Math.min(high,row+rows))
  }
})

test('the dome of the sky and what writes no colour keep no sun from the city',()=>{
  const dome=Object.assign(new MeshBasicMaterial(),{vertexNode:{}}),scene=town(),before=allAround(scene,[],new Vector3(0,2,0)).length
  assert.ok(hidden(dome)&&hidden(new MeshBasicMaterial({colorWrite:false}))&&hidden(new MeshLambertMaterial({polygonOffset:true})))
  assert.ok(!hidden(stone)&&!hidden(Object.assign(new MeshBasicMaterial(),{vertexNode:null})))
  scene.add(new Mesh(new BoxGeometry(900,900,900),dome))
  scene.updateMatrixWorld(true)
  assert.equal(allAround(scene,[],new Vector3(0,2,0)).length,before)
})

test('in a lit room the photograph opens as the game does',()=>{
  const dim=Float32Array.from({length:4000},(_,i)=>[.06,.2,.4,5][i%4])
  assert.ok(opened(dim).gain>1.35)
  assert.equal(Math.round(opened(dim,1).gain*100),110)
})

test('a shape that no camera sees darkens nothing',()=>{
  const scene=town(),{length}=allAround(scene,[],new Vector3(0,2,0)),off=new Mesh(new BoxGeometry(200,2,200),stone)
  scene.add(off)
  scene.updateMatrixWorld(true)
  assert.equal(allAround(scene,[],new Vector3(0,2,0)).length,length+1)
  off.layers.mask=0
  assert.equal(allAround(scene,[],new Vector3(0,2,0)).length,length)
})

test('what only its shader paints does not count as white',()=>{
  const inks=(material:Mesh['material'],housed=false)=>{
    const piece=pieceOf(new Mesh(new BoxGeometry(9,.1,9),material),housed)
    assert.ok(piece)
    const {shapes,count}=growLump({name:'paving',pieces:[piece]})
    return Array.from({length:count},(_,i)=>shapes[i*SHAPE*4+3])
  }
  const paving=new MeshStandardNodeMaterial()
  paving.colorNode=vec3(.1)
  assert.ok(inks(paving).every(ink=>ink===GROUND))
  assert.ok(inks(paving,true).every(ink=>ink>=0),'a room is not in the picture from above')
  assert.ok(inks(stone).every(ink=>ink>=0))
})

test('a pane of a building tells the rays that it is a mirror',()=>{
  const pane=cityGlass(new MeshLambertMaterial()) as MeshLambertMaterial&{glazed?:unknown}
  assert.ok(pane.glazed)
})

test('light that never changes stays as bright as it is, however long one looks',()=>{
  class Sum {
    constructor(readonly v:number){}
    mul(o:Sum){return new Sum(this.v*o.v)}
    add(o:Sum){return new Sum(this.v+o.v)}
    div(o:Sum){return new Sum(this.v/o.v)}
  }
  const mean=meanWith as unknown as (mean:Sum,had:Sum,sum:Sum,came:Sum)=>Sum
  let light=new Sum(1),rays=1
  for(let i=0;i<4000;i++){
    const came=i%3?1:4
    light=mean(light,new Sum(rays),new Sum(came),new Sum(came))
    rays=Math.min(rays+came,1024)
  }
  assert.ok(Math.abs(light.v-1)<1e-9)
})

test('people throw shade just as they are drawn: in shoes, seated, with a bent neck, in a hall as on the street',()=>{
  const group=new Group(),pool=batches(group),people=createPeople(group,pool.part),eye=new Vector3(0,1.7,0),scene=new Scene().add(group)
  const draw=(...cast:Partial<Parameters<typeof people.draw>[0]>[])=>{
    // One body is made in a picture, so give everybody time.
    for(let n=0;n<12;n++){
      people.begin()
      cast.forEach((one,i)=>people.draw({id:i+1,x:0,y:0,z:0,yaw:0,pose:'stand',speed:0,tall:1,...one},100,'summer',0,eye))
      people.finish()
    }
    scene.updateMatrixWorld(true)
    return bodiesOf(scene,eye).map(lump=>growLump(lump))
  }
  // In a car that drove 3 m on.
  group.position.x=3
  const all=draw({x:1,y:3,z:2,yaw:1},{x:90},{x:-2,z:1,pose:'sit'}).sort((a,b)=>a.low[0]-b.low[0])
  assert.equal(all.length,2)
  const [sits,stands]=all,tall=({low,high}:typeof sits)=>high[1]-low[1]
  assert.ok(stands.low[0]>3.4&&stands.high[0]<4.6&&stands.low[2]>1.4&&stands.high[2]<2.6,String([stands.low,stands.high]))
  // The soles stand on the floor.
  assert.ok(Math.abs(stands.low[1]-3)<.03&&Math.abs(tall(stands)-1.76)<.15,String([stands.low,stands.high]))
  assert.ok(tall(sits)<tall(stands)-.2)
  assert.ok(stands.count>1000)
  // Shapes are seen from outside only, so their volume has to come out above zero.
  let volume=0
  for(let i=0;i<stands.count;i++){
    const [p,u,v]=[0,4,8].map(k=>new Vector3().fromArray(stands.shapes,i*12+k))
    volume+=p.sub(new Vector3(4,3.9,2)).dot(u.cross(v))/6
  }
  assert.ok(volume>.03&&volume<.2,String(volume))
  // Who has left is gone, and so is a hall that nobody sees.
  assert.equal(draw({x:1}).length,1)
  group.visible=false
  assert.equal(draw({x:1}).length,0)
  people.dispose();pool.dispose()
})

test('painted shade is no surface and no light where the light is followed',()=>{
  assert.ok('shades' in contactShade()&&'shades' in new Undershade(1).mesh.material)
})
