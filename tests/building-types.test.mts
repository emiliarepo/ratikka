import test from 'node:test'
import assert from 'node:assert/strict'
import {pitch,readCap} from '../web/town/buildings/solid/pitched.js'
import {dress,neighbours,outlines,skylineRows} from '../web/town/buildings/residential/dress.js'
import {skylineRow} from '../web/town/ground/skyline-squares.js'
import {BLOCKS,HOUSES,PRIOR_GRID} from '../web/town/buildings/residential/priors.js'
import {buildingKit,paintedWalls} from '../web/town/buildings/index.js'
import {openingData} from '../web/town/buildings/solid/openings.js'
import {outline,simplify,wings} from '../web/town/buildings/solid/outline.js'
import {shareVertices} from '../web/render/packed.js'
import {BufferAttribute,BufferGeometry,ShapeUtils,Vector2} from 'three'

type Ring=[number,number][]
// Tile-local centimetres with the compiler's vertex order.
function prism(ring:Ring,low:number,top:number){
  const out:number[]=[]
  for(const face of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[]))
    for(const v of face)out.push(ring[v][0],top,ring[v][1])
  ring.forEach(([x,z],i)=>{
    const [a,c]=ring[(i+1)%ring.length]
    out.push(x,low,z,x,top,z,a,top,c,x,low,z,a,top,c,a,low,c)
  })
  return new Int16Array(out)
}
const box:Ring=[[-600,-400],[600,-400],[600,400],[-600,400]]
const porch:Ring=[[-700,-450],[700,-450],[700,450],[100,450],[100,250],[-700,250]]
const range=(a:ArrayLike<number>,axis:number)=>{
  const v=Array.from(a).filter((_,i)=>i%3===axis)
  return [Math.min(...v),Math.max(...v)]
}
const area=(a:ArrayLike<number>)=>{
  let sum=0
  for(let i=0;i<a.length;i+=9)sum+=Math.abs((a[i+3]-a[i])*(a[i+8]-a[i+2])-(a[i+5]-a[i+2])*(a[i+6]-a[i]))/2
  return sum
}
const house=(tri:Int16Array,seed:number,extra={})=>({id:'bw'+seed,kind:'timber',seed,floors:2,base:0,top:7.81,tri,...extra})

test('a pitched roof keeps the footprint and overall height, and covers every wall',()=>{
  for(const ring of [box,porch])for(const hip of [false,true]){
    const tri=prism(ring,-120,781),cap=readCap(tri)
    assert.ok(cap)
    const {walls,roof,fascia}=pitch(tri,cap,{rise:200,hip,overhang:50})
    assert.deepEqual([range(walls,0),range(walls,2)],[range(tri,0),range(tri,2)])
    assert.equal(range(roof,1)[1],781)
    assert.equal(range(walls,1)[0],-120)
    assert.ok(range(walls,1)[1]<=781)
    assert.ok(range(roof,0)[1]===range(tri,0)[1]+50)
    assert.ok(area(roof)>cap.area)
    // Eave boards hang from the rim and never rise above the ridge.
    assert.ok(fascia.length>0&&range(fascia,1)[1]<=781)
    // The highest wall point at each position lies on a roof plane. Lower
    // points occur where a wall diagonal crosses below the ridge.
    const tops=new Map<string,number[]>(),slope=200/(cap.width/2)
    for(let i=0;i<walls.length;i+=3){
      const [x,y,z]=walls.subarray(i,i+3),key=x+','+z
      if(y>(tops.get(key)?.[1]??-Infinity))tops.set(key,[x,y,z])
    }
    for(const [x,top,z] of tops.values()){
      const v=Math.abs(z*cap.dx-x*cap.dz-cap.v),u=Math.abs(x*cap.dx+z*cap.dz-cap.u)
      const y=781-slope*Math.max(v,hip?u-(cap.length-cap.width)/2:0)
      assert.ok(Math.abs(top-y)<2,`${top} is off the roof at ${y}`)
    }
  }
})

const metres=(ring:Ring):Ring=>ring.map(([x,z])=>[x/100,z/100])
const turn=(ring:Ring,angle:number):Ring=>ring.map(([x,z])=>
  [Math.round(x*Math.cos(angle)-z*Math.sin(angle)),Math.round(x*Math.sin(angle)+z*Math.cos(angle))])
const ell:Ring=[[-800,-400],[800,-400],[800,400],[-100,400],[-100,900],[-800,900]]

test('an L-shaped house gets two crossing ridges at any bearing',()=>{
  for(const angle of [0,.4,1.3,2.9]){
    const ring=turn(ell,angle),tri=prism(ring,0,781),cap=readCap(tri)
    const plan=wings(outline(metres(ring),0,0,()=>false))
    assert.ok(cap&&plan)
    const {frame}=plan
    assert.equal(plan.wings.length,1)
    assert.ok(Math.abs(frame.width-800)<12&&Math.abs(frame.length-1600)<12)
    const {walls,roof}=pitch(tri,cap,{rise:200,hip:false,overhang:50,wings:plan.wings},frame)
    const height=(at:[number,number])=>{
      const [[x,z]]=turn([at],angle)
      let best=-Infinity
      for(let i=0;i<walls.length;i+=3)if(Math.hypot(walls[i]-x,walls[i+2]-z)<3)best=Math.max(best,walls[i+1])
      return best
    }
    // The main gable, the lower gable of the 7 m wing, and corners at the eaves.
    assert.ok(Math.abs(height([800,0])-781)<3)
    assert.ok(Math.abs(height([-450,900])-756)<3)
    for(const corner of [[800,400],[-800,900],[-100,900]] as Ring)assert.ok(Math.abs(height(corner)-581)<5)
    assert.equal(range(roof,1)[1],781)
    assert.ok(range(roof,1)[0]>=581-30)
  }
  assert.equal(wings(outline(metres(box),0,0,()=>false)),undefined)
})

test('near tiles choose the same roof as the simplified skyline',()=>{
  // The compiler drops steps under 1.35 m from the skyline outline.
  const stepped:Ring=[[-600,-400],[600,-400],[600,400],[300,400],[300,520],[-200,520],[-200,400],[-600,400]]
  const ring=simplify(metres(stepped))
  assert.ok(ring.length<stepped.length)
  let pitched=0
  for(const shape of [stepped,ell])for(let seed=0;seed<40;seed++){
    const b=house(prism(shape,0,781),seed*7919),x=-16600,z=3000
    const world=metres(shape).map(([a,c]):[number,number]=>[a+x,c+z])
    const rows=skylineRows([{id:b.id,base:0,top:7.81,rings:[[world]]}])
    assert.equal(rows.length,1)
    const near=dress(b,x,z,outlines(rows,x,z)(b.id))
    const far=rows[0].ring.map(([a,c]):[number,number]=>[Math.round((a-x)*100),Math.round((c-z)*100)])
    const sky=dress({...b,base:0,top:7.8,tri:prism(far,-180,780)},x,z,outlines(rows,x,z)(b.id))
    assert.equal(!!near?.roof,!!sky?.roof)
    assert.equal(near?.finish.tint?.wall,sky?.finish.tint?.wall)
    assert.ok(Math.abs(Number(near?.finish.top)-Number(sky?.finish.top))<.06)
    if(near?.roof)pitched++
  }
  assert.ok(pitched>40)
  assert.deepEqual(skylineRows([{id:'shed',base:0,top:3,rings:[[metres(box)]]}]),[])
})

test('shared vertices expand to exactly the same triangles',()=>{
  const geometry=new BufferGeometry(),tri=Float32Array.from(prism(box,0,781)),n=tri.length/3
  const id=Float32Array.from({length:n},(_,i)=>i<6?0:-0)
  geometry.setAttribute('position',new BufferAttribute(tri.slice(),3))
  geometry.setAttribute('id',new BufferAttribute(id.slice(),1))
  shareVertices(geometry)
  const {index,attributes:{position,id:shared}}=geometry
  assert.ok(index&&index.count===n&&position.count<n)
  for(let i=0;i<n;i++){
    const v:number=index.getX(i)
    assert.deepEqual([position.getX(v),position.getY(v),position.getZ(v)],[...tri.subarray(i*3,i*3+3)])
    assert.ok(Object.is(shared.getX(v),id[i]))
  }
})

test('shared walls stay flush and carry the ridge through a terrace',()=>{
  // Three deep, narrow units. On its own each ridge would follow the depth.
  const units=[-600,0,600].map((x):Ring=>[[x,-450],[x+600,-450],[x+600,450],[x,450]])
  const near=neighbours(units.map((ring,i)=>({id:'u'+i,ring:ring.map(([x,z]):[number,number]=>[x/100,z/100])})),0,0)
  const caps=units.map((ring,i)=>readCap(prism(ring,0,781),near('u'+i)))
  for(const cap of caps)assert.ok(cap&&Math.abs(cap.dx)>.99)
  const middle=caps[1]
  assert.ok(middle)
  const {roof}=pitch(prism(units[1],0,781),middle,{rise:180,hip:false,overhang:50})
  assert.deepEqual(range(roof,0),[0,600])
  assert.deepEqual(range(roof,2),[-500,500])
  const looks=units.map((ring,i)=>dress(house(prism(ring,0,781),10+i,{id:'u'+i}),0,0,undefined,near('u'+i)))
  assert.deepEqual(looks[1]?.finish.tint,looks[0]?.finish.tint)
  assert.deepEqual(looks.map(l=>!!l?.roof),looks.map(()=>!!looks[0]?.roof))
})

test('types follow use, storeys and size, and repeat for the same building',()=>{
  const type=(ring:Ring,b:object)=>dress({...house(prism(ring,0,473),7),...b},-16600,3000)?.finish
  const wide:Ring=[[-1500,-500],[1500,-500],[1500,500],[-1500,500]]
  const slab:Ring=[[-3000,-600],[3000,-600],[3000,600],[-3000,600]]
  const shed:Ring=[[-250,-300],[250,-300],[250,300],[-250,300]]
  assert.equal(type(shed,{kind:'small',floors:null,top:3.8})?.kind,'small')
  // The packed city files single-storey homes as small, which has no windows.
  assert.equal(type(box,{kind:'small',floors:1,top:4.73})?.kind,'timber')
  assert.equal(type(slab,{kind:'apartment',floors:2})?.type,'row')
  assert.equal(type(wide,{kind:'modern',floors:8,top:26.3})?.type,'block')
  assert.equal(type(box,{kind:'office',floors:5}),undefined)
  assert.deepEqual(type(box,{kind:'timber'}),type(box,{kind:'timber'}))
  const colours=new Set(Array.from({length:60},(_,i)=>dress(house(prism(box,0,781),i*7919),-16600,3000)?.finish.tint?.wall))
  assert.ok(colours.size>5)
})

test('large buildings become shops, schools or halls, and none reads its height',()=>{
  const big:Ring=[[-4000,-2500],[4000,-2500],[4000,2500],[-4000,2500]]
  const at=(ring:Ring,b:object)=>dress({...house(prism(ring,0,1100),7),floors:null,top:11,...b},-16600,3000)
  assert.equal(at(big,{kind:'works'})?.finish.type,'hall')
  assert.equal(at(big,{kind:'office',floors:2})?.finish.type,'shop')
  assert.equal(at(big,{kind:'office',floors:5}),undefined)
  assert.equal(at(big,{kind:'campus'})?.finish.type,'pavilion')
  assert.ok(at(big,{kind:'works'})?.plant?.length)
  const unknown=new Set(Array.from({length:40},(_,i)=>at(big,{kind:'apartment',seed:i*7919})?.finish.type))
  assert.deepEqual([...unknown].sort(),['hall','pavilion','shop'])
  // The skyline foot can lie far below the floor.
  for(const kind of ['campus','modern','apartment'])
    assert.equal(at(big,{kind,base:-9})?.finish.type,at(big,{kind})?.finish.type)
})

test('ground-floor openings follow the soil outside each wall',()=>{
  const ring:Ring=[[-900,-450],[900,-450],[900,450],[-900,450]]
  // The ground climbs 1.8 m from the south wall to the north wall.
  const h=Int16Array.from({length:193*193},(_,i)=>Math.round(Math.max(0,Math.min(1,(100.5-Math.floor(i/193))/9))*180))
  for(let seed=1;seed<30;seed++){
    const b={...house(prism(ring,-120,781),seed),mesh:false,rings:[[metres(ring)]]}
    const mesh=buildingKit({}).build({x:-96,z:-96,h,buildings:[b]},new Set())
    assert.ok(mesh)
    const {houseInfo:t,fieldInfo:f,position}=mesh.geometry.attributes,data=openingData(mesh.geometry)
    assert.ok(data)
    let doors=0
    const seen=new Set<number>()
    for(let v=0;v<t.count;v++){
      const start=Math.floor(Math.abs(t.getW(v))/4),spans=f.getW(v),levels=f.getZ(v)
      if(t.getX(v)<0||!start||seen.has(start))continue
      seen.add(start)
      assert.ok(t.getY(v)%1024>=256,'the wall carries its ground line')
      const step=position.getY(v)/f.getY(v)
      for(let i=0;i<spans;i++){
        const [half,sill]=data.subarray((start+i*levels)*4),line=data.subarray((start+spans*levels+i)*4,(start+spans*levels+i)*4+4)
        if(!half)continue
        const soil=(Math.min(...line)/255-.5)*2.5
        // A door starts at the soil and a window well above it.
        const gap=(sill/255-soil)*step
        if(sill/255<.2&&gap<.32)doors++
        else assert.ok(gap>.38,`a sill stands ${gap} m above the soil`)
      }
    }
    assert.ok(doors>0&&doors<3,`${doors} doors`)
    mesh.userData.dispose()
  }
})

test('register facts replace the area average for one building',()=>{
  const walls=(register?:readonly [number|null,'brick'|'wood'|null])=>new Set(Array.from({length:80},(_,i)=>{
    const look=dress({...house(prism(box,0,781),i*7919),register,facade:null as string|null},-16600,3000)?.finish
    return `${look?.facade} ${look?.tint?.wall}`
  }))
  assert.ok([...walls([1985,'brick'])].every(w=>w.startsWith('brick')))
  assert.ok([...walls([1985,'wood'])].every(w=>!w.startsWith('brick')))
  // The two periods have separate timber colours.
  const old=walls([1932,'wood']),recent=walls([2018,'wood'])
  assert.ok([...old].every(w=>!recent.has(w)))
  assert.deepEqual(walls([null,null]),walls())
  const row=[0,7,'timber',[0,0,1,0,1,1],'bw1',3,null,2,null,null]
  assert.ok(skylineRow([...row,false,null,[1974,'brick']]))
  assert.ok(!skylineRow([...row,false,null,['1974','brick']]))
})

test('sheds get a pitched roof with eave boards more often than not',()=>{
  let sheds=0
  for(let seed=0;seed<40;seed++){
    const shed={...house(prism([[-300,-200],[300,-200],[300,200],[-300,200]],0,380),seed),kind:'small',floors:null,top:3.8}
    const roof=dress(shed,0,0)?.roof
    if(!roof)continue
    sheds++
    assert.ok(roof.fascia.length)
  }
  assert.ok(sheds>20)
})

test('an uneven or already shaped mesh is left alone',()=>{
  const tri=prism(box,0,781)
  tri[1]=700
  assert.equal(readCap(prism(box,700,781)),undefined)
  assert.equal(dress({...house(tri,3),kind:'civic'},0,0),undefined)
})

test('the register grid is complete',()=>{
  for(const rows of [HOUSES,BLOCKS]){
    assert.equal(rows.length,PRIOR_GRID.rows)
    for(const row of rows)assert.match(row,/^[A-Za-z0-3]{84}$/)
  }
})

test('surveyed shells without a mapped use draw windows by the size of their roof',()=>{
  const styles=(metresWide:number)=>{
    const w=metresWide*50,ring:Ring=[[-w,-400],[w,-400],[w,400],[-w,400]]
    // A prism lists its roof with the other winding, so turn it to face up.
    const tri=prism(ring,0,400)
    for(let i=0;i<18;i+=9)for(let k=0;k<3;k++)[tri[i+3+k],tri[i+6+k]]=[tri[i+6+k],tri[i+3+k]]
    const b={...house(tri,7),kind:'small',floors:1,top:4,mesh:true,rings:[[metres(ring)]]}
    const mesh=buildingKit({}).build({x:-96,z:-96,buildings:[b]},new Set())
    assert.ok(mesh)
    const {houseInfo:t,fieldInfo:f}=mesh.geometry.attributes,found=new Set<number>()
    // The style is what the wall shader reads. Zero draws no windows.
    for(let v=0;v<t.count;v++)if(f.getW(v)>0&&f.getZ(v)>0&&t.getW(v))found.add(t.getX(v))
    mesh.userData.dispose()
    return [...found]
  }
  assert.ok(styles(14).includes(4))
  assert.ok(styles(50).includes(15))
  assert.ok(styles(6).every(style=>style<=0))
})

test('a low house with many wings has windows under its low eaves too',()=>{
  const ring:Ring=[[-600,-530],[-500,-530],[-500,-760],[-130,-760],[-130,-530],[460,-530],[460,-730],[860,-730],[860,-530],[920,-530],
    [920,-370],[1040,-370],[1040,-490],[2010,-490],[2010,-40],[2110,440],[1810,440],[1810,670],[1060,670],[1060,120],[920,120],
    [920,360],[540,360],[540,520],[-250,520],[-250,360],[-590,360]]
  const h=new Int16Array(193*193)
  let walls=0,blank=0,pitched=0
  for(let seed=1;seed<40;seed++){
    const b={...house(prism(ring,-160,635),seed),kind:'apartment',floors:null,top:6.35,mesh:false,rings:[[metres(ring)]]}
    if(!dress(b,0,0)?.roof)continue
    pitched++
    const mesh=buildingKit({}).build({x:-96,z:-96,h,buildings:[b]},new Set())
    assert.ok(mesh)
    const {houseInfo:t,fieldInfo:f}=mesh.geometry.attributes,data=openingData(mesh.geometry),seen=new Set<number>()
    assert.ok(data)
    for(let v=0;v<t.count;v++){
      const start=Math.floor(Math.abs(t.getW(v))/4),cells=f.getW(v)*f.getZ(v)
      if(t.getX(v)<0||!start||seen.has(start))continue
      seen.add(start);walls++
      if(!Array.from({length:cells},(_,i)=>data[(start+i)*4]).some(Boolean))blank++
    }
    mesh.userData.dispose()
  }
  assert.ok(pitched>5)
  assert.ok(blank<walls*.2,`${blank} of ${walls} walls are blank`)
})

test('a shed of glass gets the wide panes of an office',()=>{
  const share=(facade:string|null)=>{
    const read=paintedWalls({id:'w1',kind:'small',base:0,top:4,seed:7,tri:prism(box,0,400),facade},0,0)
    assert.ok(read)
    let glass=0,whole=1e-9
    for(const w of read.walls){
      whole+=w.hi-w.lo
      for(const o of w.openings)if(!o.cellar)glass+=o.right-o.left
    }
    return glass/whole
  }
  assert.ok(share('glass')>.75)
  assert.equal(share('wood'),0)
  assert.equal(share(null),0)
})
