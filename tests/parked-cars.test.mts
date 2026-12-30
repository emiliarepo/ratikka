import {Parking,touchesBay} from '../web/life/traffic/flow/parking.js'
import {Solids,updateParking} from '../web/town/ground/solids.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,DoubleSide,InstancedMesh,Mesh,MeshBasicMaterial,Raycaster,Vector3,Matrix4,SRGBColorSpace} from 'three'
import {streetScene} from '../web/scene/street.js'
import {carLights,chrome,coachGlass,coachwork,coachworks,glazing,lens,parkedLook,Press,tailLamp} from '../web/vehicles/cars/coachwork.js'
import {lightCar} from '../web/vehicles/cars/hull.js'
import {register} from '../web/vehicles/cars/plates.js'
import {parkedCars} from '../web/town/streets/parked.js'
import {hydrate,type Tile} from '../web/town/ground/spatial.js'

test('every body stands on its wheels and stays inside its length and width',()=>{
  for(const car of coachworks){
    const g=coachwork(car)
    g.computeBoundingBox()
    const {min,max}=g.boundingBox!
    assert(Math.abs(min.y)<.05&&max.y<car.roof+.08&&max.y>car.roof-.05)
    assert(-min.z<car.l+.08&&max.z<car.l+.08)
    assert(max.x<car.w+.22&&-min.x<car.w+.22)
    assert((g.index!.count+coachGlass(car).index!.count)/3<3000,'body and glazing stay cheap')
    // The body is closed from outside: its paint looks away from the middle of the car.
    const {position:p,normal:n,color:c}=g.attributes
    let out=0,all=0
    for(let i=0;i<p.count;i++)if(c.getX(i)>.99&&Math.abs(p.getX(i))>car.w-.02&&p.getY(i)<car.belt-.1){all++;if(p.getX(i)*n.getX(i)>0)out++}
    assert(all>50&&out/all>.9,`${out} of ${all}`)
  }
})

test('the panel turns in above the tyre on both sides of every wheel opening',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  const ray=new Raycaster()
  for(const car of coachworks){
    const body=new Mesh(coachwork(car),material)
    for(const z of car.axles)for(const side of [-1,1])for(let i=0;i<11;i++){
      const a=Math.PI*(i+.5)/11,up=Math.sin(a),along=Math.cos(a)
      // Look out from the tread, five centimetres behind the wheel face.
      ray.set(new Vector3(side*(car.w-.065),car.r+(car.r+.01)*up,z+(car.r+.01)*along),new Vector3(0,up,along))
      const [hit]=ray.intersectObject(body)
      assert.ok(hit&&hit.distance<.07,'open wheel well above the tyre')
    }
    body.geometry.dispose()
  }
  material.dispose()
})

test('the tyre and rim meet in a single edge and the hub covers the spoke roots',()=>{
  const wheel=new Press(),r=.34
  wheel.wheel(0,0,r,1)
  const mesh=new Mesh(wheel.geometry(),new MeshBasicMaterial({side:DoubleSide}))
  const depth=(a:number,q:number)=>{
    // Stop before the recessed disc behind the hub.
    const ray=new Raycaster(new Vector3(.3,r+q*r*Math.sin(a),-q*r*Math.cos(a)),new Vector3(-1,0,0),0,.325)
    const hits=ray.intersectObject(mesh)
    assert.equal(hits.length,1)
    return hits[0].distance
  }
  for(let i=0;i<5;i++){
    const a=i*Math.PI*.4
    for(let n=0;n<12;n++)depth(a+.43,.69+.01*n)
    assert.ok(Math.abs(depth(a+.03,.18)-depth(a+.03,.1))<.0001)
  }
  mesh.geometry.dispose()
  mesh.material.dispose()
})

test('the brake disc sits behind the spokes on each side',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  for(const car of coachworks){
    const body=new Mesh(coachwork(car),material)
    for(const z of car.axles)for(const side of [-1,1]){
      const depth=(a:number)=>{
        const origin=new Vector3(side*(car.w+.3),car.r*(1+.4*Math.sin(a)),z-side*car.r*.4*Math.cos(a))
        const ray=new Raycaster(origin,new Vector3(-side,0,0))
        const [hit]=ray.intersectObject(body)
        assert.ok(hit&&hit.distance<.4)
        return hit.distance
      }
      assert.ok(depth(Math.PI/5)-depth(0)>.03)
    }
    body.geometry.dispose()
  }
  material.dispose()
})

test('a parked car points along the yaw of the city data and lies on the slope',()=>{
  // The ground rises by a tenth to the east.
  const dim=194,h=new Float32Array(193*193).map((_,i)=>i%193*10)
  const tile={key:'0_0',x:0,z:0,h,dim,factor:1,ground:new Uint8Array(dim*dim),blocked:new Uint8Array(8000),
    props:[['parked_car',50,5,50,0,1,'bay:1:0'],['bin',20,2,20,0,1,'b']]} as unknown as Tile
  const group=parkedCars(tile)
  assert(group)
  const drawn=()=>group.children.filter(c=>c.visible)
  // Far away it is a light shape, and close by a round body in the same place.
  assert.deepEqual(drawn().map(c=>c.name),['parked cars far'])
  group.approach(50+58,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars'])
  group.approach(50+64,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars'],'it does not change to and fro')
  group.approach(50+70,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars far'])
  const [mesh]=drawn()
  assert(mesh instanceof InstancedMesh&&mesh.count===1&&mesh.geometry.attributes.position.count<600)
  const m=new Matrix4()
  mesh.getMatrixAt(0,m)
  const nose=new Vector3(0,0,-1).transformDirection(m)
  assert(nose.x>.99&&Math.abs(nose.z)<.036)
  assert(Math.abs(nose.y/nose.x-.1)<.01,`the slope is ${nose.y/nose.x}`)
  assert.equal(parkedCars({...tile,props:[]}),null)
})

test('the street is visible between parked tyres and supports both sides on a crossfall',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  for(const car of coachworks){
    const g=coachwork(car)
    const ray=new Raycaster(new Vector3(0,.1,0),new Vector3(0,-1,0))
    assert.equal(ray.intersectObject(new Mesh(g,material)).length,0)
    g.dispose()
  }
  material.dispose()
  const dim=194,h=new Int16Array(193**2).map((_,i)=>Math.floor(i/193)*6)
  const tile={x:0,z:0,h,dim,factor:1,ground:new Uint8Array(dim*dim),blocked:new Uint8Array(8000),
    props:[['parked_car',50,3,50,0,1,'bay:1:0']]} as unknown as Tile
  const group=parkedCars(tile)!
  const m=new Matrix4()
  for(const mesh of group.children)if(mesh instanceof InstancedMesh){
    mesh.getMatrixAt(0,m)
    for(const side of [-.77,.77])for(const end of [-1.4,1.4]){
      const p=new Vector3(side,0,end).applyMatrix4(m)
      assert.ok(Math.abs(p.y-p.z*.06)<.01)
    }
  }
  group.dispose()
})

test('uneven parking keeps the body inside its bay and the glass on the body',()=>{
  const yaw=.73,c=Math.cos(yaw),s=Math.sin(yaw)
  const tile={x:0,z:0,h:new Float32Array(193**2),dim:194,factor:1,ground:new Uint8Array(194**2),blocked:new Uint8Array(8000),
    props:Array.from({length:96},(_,i)=>['parked_car',50,0,50,yaw,1,'bay:'+i])} as unknown as Tile
  const group=parkedCars(tile)!
  group.approach(50,50)
  const matrix=new Matrix4(),newGlass=new Matrix4(),point=new Vector3()
  let along=0,turn=0,count=0
  for(const body of group.children){
    if(!(body instanceof InstancedMesh)||!body.visible)continue
    const panes=body.getObjectByName('parked windows')
    assert.ok(panes instanceof InstancedMesh&&panes.material.transparent&&panes.count===body.count)
    const p=body.geometry.attributes.position
    for(let i=0;i<body.count;i++){
      body.getMatrixAt(i,matrix)
      panes.getMatrixAt(i,newGlass)
      assert.ok(matrix.equals(newGlass))
      point.setFromMatrixPosition(matrix).subScalar(50)
      along=Math.max(along,Math.abs(point.x*c+point.z*s))
      assert.ok(Math.abs(point.x*s-point.z*c)<1e-5)
      point.setFromMatrixColumn(matrix,2)
      turn=Math.max(turn,Math.abs(point.x*s-point.z*c))
      for(let j=0;j<p.count;j++){
        point.fromBufferAttribute(p,j).applyMatrix4(matrix).subScalar(50)
        assert.ok(Math.abs(point.x*c+point.z*s)<2.431)
        assert.ok(Math.abs(point.x*s-point.z*c)<.951)
      }
      count++
    }
  }
  assert.equal(count,96)
  assert.ok(along>.12&&turn>.015)
  group.dispose()
})

test('a street with parked cars gives all of its shapes back when it is left',()=>{
  const zeros=(bytes:number)=>Buffer.alloc(bytes).toString('base64')
  const tile=hydrate({version:1,i:0,k:0,factor:1,h:zeros(193**2*2),ground:zeros(194**2),blocked:zeros(4657),plants:[],buildings:[],rails:[],
    props:[['parked_car',50,0,50,0,1,'bay:1:0'],['bin',20,0,20,0,1,'b'],['light',30,0,30,0,1,'l']]})
  const street=streetScene(tile,0),kept=new Set<unknown>(),left=new Set<unknown>()
  const shade=street?.getObjectByName('contact shade')
  assert.ok(shade instanceof Mesh)
  assert.equal(shade.geometry.attributes.position.count,4*(1+4+1),'one body, four tyres and the lamp share one draw')
  street?.traverse(o=>{
    if(!(o instanceof Mesh))return
    // Cars share their shape and own only their places.
    const part:{name?:string;addEventListener(type:'dispose',heard:()=>void):void}=o instanceof InstancedMesh?o:o.geometry
    kept.add(part)
    part.addEventListener('dispose',()=>{left.add(part)})
  })
  assert(kept.size>=4)
  assert(typeof street?.userData.dispose==='function')
  street.userData.dispose()
  assert.equal(left.size,kept.size)
})

test('the taxi keeps its roof sign when its wheels and windows simplify',()=>{
  const taxi=coachworks.find(car=>car.taxi)
  assert.ok(taxi)
  for(const g of [coachwork(taxi),coachwork(taxi,true),lightCar(taxi,true),lightCar(taxi,false)]){
    g.computeBoundingBox()
    assert.ok(Math.abs(g.boundingBox!.max.y-taxi.roof-.077)<.001)
    g.dispose()
  }
})

test('paint wraps behind the centre of both bumpers at the corners',()=>{
  for(const car of coachworks){
    const g=coachwork(car),{position:p,color:c}=g.attributes
    for(const side of [-1,1]){
      let centre=0,corner=0
      for(let i=0;i<p.count;i++){
        if(c.getX(i)<.999||p.getY(i)>car.belt)continue
        const reach=side*p.getZ(i),x=Math.abs(p.getX(i))
        if(x<.01)centre=Math.max(centre,reach)
        if(x>car.w*.7)corner=Math.max(corner,reach)
      }
      assert.ok(centre>=car.l-.005&&centre-corner>.035)
    }
    g.dispose()
  }
})

test('door seams run from sill to window without a dent below the shoulder',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide})
  for(const car of coachworks){
    const geometry=coachwork(car),mesh=new Mesh(geometry,material)
    for(const side of [-1,1]){
      const gap=(z:number,y:number)=>{
        const ray=new Raycaster(new Vector3(side*2,y,z),new Vector3(-side,0,0))
        const hit=ray.intersectObject(mesh)[0]
        assert.ok(hit?.face)
        // The strip of paint that carries a gap has a mark of its own, and the sill is dark.
        return geometry.attributes.uv.getX(hit.face.a)===3||geometry.attributes.color.getX(hit.face.a)<.1?hit.distance:undefined
      }
      // Scan between the arches below the handles, then follow each gap vertically.
      const seams:number[]=[]
      for(let z=car.axles[0]+car.r+.1;z<car.axles[1]-car.r-.1;z+=.01){
        if(gap(z,car.belt-.29)){
          seams.push(z+.01)
          z+=.04
        }
      }
      assert.equal(seams.length,3)
      for(const z of seams){
        // A 10 cm straightedge over the crease should sit within 4 mm of the seam.
        const depth=(below:number)=>{
          const d=gap(z,car.belt-below)
          assert.ok(d!==undefined,`missing seam at ${z}, ${below} below the window`)
          return d
        }
        assert.ok(Math.abs(depth(.19)-(depth(.24)+depth(.14))/2)<.004,'dented door')
        assert.ok(gap(z,car.clear+.08)&&gap(z,car.belt-.03))
      }
      assert.equal(gap(seams[1]-.08,car.belt-.29),undefined)
      assert.ok(gap(0,car.clear+.015))
    }
    geometry.dispose()
  }
  material.dispose()
})

test('the glow of every lamp lies on its lens and the paint does not cut through it',()=>{
  const material=new MeshBasicMaterial({side:DoubleSide}),lamps=[glazing,lens,tailLamp,chrome,0xeb4c32,0xbf3526].map(c=>new Color(c))
  for(const car of coachworks){
    const g=coachwork(car),mesh=new Mesh(g,material),lights=carLights(car)
    for(const [end,[y,x,z,turn,wide,high]] of [[-1,lights.front],[1,lights.back]] as const)for(const side of [-1,1])for(const u of [-1,0,1])for(const v of [-1,0,1]){
      const along=u*.15*wide,at=side*(x+along*Math.cos(turn))
      const [hit]=new Raycaster(new Vector3(at,y+v*.085*high,end*4),new Vector3(0,0,-end)).intersectObject(mesh)
      assert.ok(hit?.face)
      const c=new Color().fromBufferAttribute(g.attributes.color,hit.face.a)
      assert.ok(lamps.some(l=>Math.abs(l.r-c.r)+Math.abs(l.g-c.g)+Math.abs(l.b-c.b)<.001),`${end} ${side} ${u} ${v} of body ${coachworks.indexOf(car)} is ${c.getHexString()}`)
      assert.ok(Math.abs(hit.point.z*end-z)<.12)
    }
    g.dispose()
  }
  material.dispose()
})

test('the panel van has two small rear windows, solid cargo sides and clear front doors',()=>{
  const van=coachworks.find(car=>car.van)
  assert.ok(van)
  const material=new MeshBasicMaterial({side:DoubleSide})
  const glass=new Mesh(coachGlass(van),material),body=new Mesh(coachwork(van),material)
  const hits=(origin:Vector3,direction:Vector3)=>{
    const ray=new Raycaster(origin,direction)
    return (ray.intersectObject(glass)[0]?.distance??Infinity)<(ray.intersectObject(body)[0]?.distance??Infinity)
  }
  for(const s of [-1,1]){
    const rear=(x:number,y:number)=>hits(new Vector3(x,y,4),new Vector3(0,0,-1))
    assert.ok(rear(s*.32,1.43))
    assert.ok(!rear(s*.32,1.12)&&!rear(s*.32,1.82)&&!rear(0,1.43))
    const side=(z:number)=>hits(new Vector3(s*3,1.42,z),new Vector3(-s,0,0))
    assert.ok(side(-.62)&&!side(.94))
  }
  body.geometry.dispose()
  glass.geometry.dispose()
  material.dispose()
})

test('a plate and its dirt travel with the colour and belong to nobody',()=>{
  const dye=new Color(0x235786),plates=new Set<string>()
  for(let i=0;i<400;i++){
    const ink=register(dye.clone(),Math.imul(i+1,0x9e3779b1)>>>0,[-1.46,1.42]),code=[ink.r,ink.g,ink.b].map(v=>Math.floor(v/2))
    assert.ok(code[0]>=1&&code[0]<=12**3&&code[1]%100<100&&code[2]%8>=1&&code[2]%8<=7)
    // The axles come back to the nearest 12 cm.
    assert.deepEqual([Math.floor(code[1]/100)/8-10,Math.floor(code[2]/8)/8-10],[-1.5,1.375])
    // What the buffer keeps of the colour is as good as eight bits.
    ;[dye.r,dye.g,dye.b].forEach((v,k)=>assert.ok(Math.abs(Math.fround([ink.r,ink.g,ink.b][k])-2*code[k]-v)<1/512))
    plates.add([code[0],code[1]%100].join())
  }
  assert.ok(plates.size>390)
})

test('a parked car keeps its light shape until its body and its glass can be drawn, and all streets share the shaders',()=>{
  const tile=(cars:number)=>({x:0,z:0,h:new Float32Array(193**2),dim:194,factor:1,ground:new Uint8Array(194**2),blocked:new Uint8Array(8000),
    props:Array.from({length:cars},(_,i)=>['parked_car',50,0,50,0,1,'bay:'+i])}) as unknown as Tile
  const names=(group:NonNullable<ReturnType<typeof parkedCars>>)=>[...new Set(group.children.filter(c=>c.visible).map(c=>c.name))]
  const group=parkedCars(tile(9))!
  for(const missing of ['parked cars','parked windows']){
    group.approach(50,50,parts=>!parts.some(part=>part.name===missing))
    assert.deepEqual(names(group),['parked cars far'],'without '+missing)
  }
  // The viewer stands still, and the shader is there.
  group.approach(50,50,()=>true)
  assert.deepEqual(names(group),['parked cars'])
  group.approach(200,50,parts=>!parts.some(part=>part.name==='parked cars far'))
  assert.deepEqual(names(group),['parked cars'])
  group.approach(200,50)
  assert.deepEqual(names(group),['parked cars far'])
  const full=parkedCars(tile(300))!,places=new Set<number>()
  let cars=0
  for(const g of [group,full])g.traverse(o=>{if(o instanceof InstancedMesh)places.add(o.instanceMatrix.count)})
  for(const mesh of full.children)if(mesh instanceof InstancedMesh&&mesh.visible)cars+=mesh.count
  assert.equal(places.size,1)
  assert.equal(cars,300)
  group.dispose()
  full.dispose()
})

test('a lane can brush a bay corner or run straight through its middle',()=>{
  assert.equal(touchesBay(-10,0,10,0,.95),true)
  assert.equal(touchesBay(0,-10,0,10,.95),true)
  assert.equal(touchesBay(-6,2.1,6,2.1,1.02),false)
  assert.equal(touchesBay(-6,2.1,6,2.1,1.25),true)
  assert.equal(touchesBay(3.43,1.95,6,3,1.28),false,'a square margin would cut the corner')
  assert.equal(touchesBay(3.03,1.55,6,3,.95),true)
})

test('a lane arriving across a tile edge clears only its own level, including shadows and walking obstacles',()=>{
  const zeros=(bytes:number)=>Buffer.alloc(bytes).toString('base64')
  const tile=hydrate({version:1,i:0,k:0,factor:1,h:zeros(193**2*2),ground:zeros(194**2),blocked:zeros(4657),plants:[],buildings:[],rails:[],
    props:[['parked_car',191,0,50,Math.PI/2,1,'bay:1:0'],['parked_car',191,5,50,Math.PI/2,1,'bay:2:0']]})
  const links={first:Int32Array.of(0),count:Int32Array.of(1),length:Float32Array.of(20),x:Float32Array.of(193.2,193.2),
    z:Float32Array.of(40,60),y:new Float32Array(2),v:new Float32Array(2)}
  const parking=new Parking(links),street=streetScene(tile,0)!
  const solids=new Solids({tiles:new Map([[tile.key,tile]]),move:()=>true})
  function check(cars:number){
    updateParking(tile,parking.empty(tile))
    street.userData.approach(190,50)
    assert.equal(street.userData.parked.length,cars)
    const shade=street.getObjectByName('contact shade')
    assert(shade instanceof Mesh)
    assert.equal(shade.geometry.attributes.position.count,20*cars)
    assert.equal(solids.ahead({x:191,y:0,z:49},0,1).length,cars-1)
    assert.equal(tile.props.length,2,'the lane survey still sees both bays')
  }
  check(2)
  parking.set(0,1.02);check(2)
  parking.set(0,1.28);check(1)
  links.x.fill(194)
  parking.set(0,1.28);check(2)
  links.x.fill(193.2)
  parking.set(0,1.28);check(1)
  parking.remove(0);check(2)
  street.userData.dispose()
})

/** What one tells apart from across a street: an estate with a taxi light is still that estate, and three whites are one. */
const looksLike=(x:number,z:number,chance:number)=>{
  const {sculpt,paint}=parkedLook(x,z,chance),{h,s,l}=new Color(paint).getHSL({h:0,s:0,l:0},SRGBColorSpace)
  return `${sculpt===7?1:sculpt===5?3:sculpt} ${s>.25?h>.4&&h<.8?'blue':'red':l>.8?'white':l>.5?'silver':l>.33?'grey':l>.2?'dark':'black'}`
}
const chances=(n:number,seed=5)=>Array.from({length:n},()=>seed=Math.imul(seed^seed>>>13,0x5bd1e995)+0x6b43a9b5>>>0)

test('no two cars next to each other look the same, along a kerb, side by side or across a street',()=>{
  for(let turn=0;turn<Math.PI;turn+=.13)for(const pitch of [2.44,2.5,4.9,5.6,6.4,7]){
    const from=[-19090+turn*311,8123-turn*97],c=Math.cos(turn),s=Math.sin(turn),row=chances(50,1+turn*100|0).map((h,i)=>looksLike(from[0]+c*pitch*i,from[1]+s*pitch*i,h))
    for(let i=1;i<row.length;i++)assert.notEqual(row[i],row[i-1],`${turn} ${pitch} ${i}`)
    assert.ok(new Set(row).size>10,'a street has many kinds of cars')
    // The other side of a narrow street, seven metres over.
    const over=chances(50,900+turn*100|0).map((h,i)=>looksLike(from[0]+c*pitch*i-s*7,from[1]+s*pitch*i+c*7,h))
    over.forEach((look,i)=>assert.notEqual(look,row[i]))
  }
})

test('a row across the edge of two tiles is the same whichever of them comes first',()=>{
  const dim=194,tile=(west:boolean)=>({key:west?'0_0':'1_0',x:west?0:192,z:0,h:new Float32Array(193*193),dim,factor:1,ground:new Uint8Array(dim*dim),blocked:new Uint8Array(8000),
    props:Array.from({length:20},(_,i)=>192-5.6*9.5+5.6*i).flatMap((x,i)=>x<192===west?[['parked_car',x,0,50,0,1,`bay:9.${i}:0`]]:[])}) as unknown as Tile
  const drawn=(...order:boolean[])=>order.flatMap(west=>{
    const at=new Matrix4(),ink=new Color()
    return parkedCars(tile(west))!.children.flatMap(mesh=>mesh instanceof InstancedMesh&&mesh.name==='parked cars far'?Array.from({length:mesh.count},(_,i)=>{
      mesh.geometry.computeBoundingBox()
      const body=mesh.geometry.boundingBox!.max,size=`${body.x.toFixed(3)} ${body.y.toFixed(3)} ${body.z.toFixed(3)}`
      mesh.getMatrixAt(i,at);mesh.getColorAt(i,ink)
      return {x:at.elements[12],look:`${size} ${[ink.r,ink.g,ink.b].map(v=>(v%2).toFixed(3))}`}
    }):[])
  }).sort((a,b)=>a.x-b.x)
  const row=drawn(true,false)
  assert.equal(row.length,20)
  assert.deepEqual(drawn(false,true),row)
  for(let i=1;i<20;i++)assert.notEqual(row[i].look,row[i-1].look)
})

test('the colours of parked cars keep their ordinary shares',()=>{
  const count=new Map<string,number>(),n=40000
  chances(n).forEach((h,i)=>{
    const look=looksLike(i%200*5.6,Math.floor(i/200)*7.3,h).split(' ')[1]
    count.set(look,(count.get(look)??0)+1/n)
  })
  // How often each paint comes up among sixteen.
  for(const [look,share] of Object.entries({white:3,silver:3,grey:2,dark:2,black:3,blue:2,red:1}))
    assert.ok(Math.abs((count.get(look)??0)-share/16)<.035,`${look}: ${count.get(look)} for ${share/16}`)
})
