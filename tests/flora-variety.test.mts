import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Color,InstancedMesh,Matrix4,Vector3} from 'three'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {crown,geometry,model,species} from '../web/town/flora/trees.js'
import {growth,seasonal} from '../web/town/flora/seasons.js'
import {createFlora,understory,type Plant} from '../web/town/flora/index.js'

const seasons=['spring','summer','autumn','winter'] as const
const trees=['pine','spruce','birch','linden','maple','oak','rowan','willow','cherry',
  'street birch','street linden','street maple','street oak']
const undergrowth=['bush','grass','flower']

function stub(){
  const canvas:{getContext?:()=>object}={}
  const ctx=new Proxy({},{
    get(_t,name){return name==='createLinearGradient'?()=>({addColorStop(){}}):()=>undefined},
    set(){return true}
  })
  canvas.getContext=()=>ctx
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>canvas}})
  return ()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

function stand(kinds:readonly string[],copies=6):Plant[]{
  return kinds.flatMap((kind,i)=>Array.from({length:copies},(_,j):Plant=>[i*9,2,j*7,6+j,kind,i*101+j*17]))
}

test('every species has a valid profile and a mesh',()=>{
  for(const kind of [...trees,...undergrowth])assert.ok(species.includes(kind as typeof species[number]),kind)
  assert.equal(new Set(species).size,species.length)
  for(let id=0;id<species.length;id++){
    assert.ok(crown[id]>=0&&crown[id]<7)
    const g=geometry(model(id),id),p=g.attributes.position
    assert.ok(g.index&&p.count>0)
    for(const i of g.index.array)assert.ok(i<p.count)
    for(const v of p.array)assert.ok(Number.isFinite(v))
    g.dispose()
  }
})

test('new species differ in silhouette from their base crown',()=>{
  const size=(id:number)=>model(id).cards.length
  const widths=new Set(trees.map((_,i)=>model(i<4?i:i+3).width.toFixed(3)))
  assert.ok(widths.size>=7)
  assert.ok(size(7)>0)
})

test('compact maple crowns have a separate projection from linden and grass',()=>{
  const restore=stub()
  try{
    const flora=createFlora()
    const tile=flora.makeTile(stand(['maple','linden','grass','street maple'],1),2)
    const [mesh]=tile.children
    assert.ok(mesh instanceof InstancedMesh&&mesh.instanceColor)
    const cell=(i:number)=>Math.floor(mesh.instanceColor!.getX(i)/2)
    assert.equal(cell(0)+8,cell(3))
    assert.equal(new Set([cell(0),cell(1),cell(2)]).size,3)
    assert.ok(model(5).cards.every(card=>card.p.z===0),'the rear slice is free')
    flora.dispose()
  }finally{restore()}
})

test('both meshes of a bare tree switch together while pines and summer trees fade',()=>{
  const restore=stub()
  try{
    const flora=createFlora()
    const plants=stand(['linden','pine'],1)
    const near=flora.makeTile(plants,0,true),far=flora.makeTile(plants,2,true)
    const blue=(mesh:unknown,i:number)=>{
      assert.ok(mesh instanceof InstancedMesh&&mesh.instanceColor)
      return mesh.instanceColor.getZ(i)
    }
    for(const season of ['winter','summer'] as const){
      flora.update({season})
      for(let i=0;i<plants.length;i++){
        const a=blue(near.children[i],0),b=blue(far.children[0],i)
        assert.equal(a,b)
        assert.equal(a<0,season==='winter'&&i===0)
      }
    }
    flora.dispose()
  }finally{restore()}
})

test('pruned broadleaves use the higher crown projections at every season',()=>{
  const restore=stub()
  try{
    const flora=createFlora()
    const tile=flora.makeTile(stand(['birch','linden','maple','oak','street birch','street linden','street maple','street oak'],1),2,true)
    const [mesh]=tile.children
    assert.ok(mesh instanceof InstancedMesh&&mesh.instanceColor)
    const cell=(n:number):number=>Math.floor(mesh.instanceColor!.getX(n)/2)
    for(const season of seasons){
      flora.update({season})
      for(let i=0;i<4;i++){
        assert.ok(cell(i)<8)
        assert.equal(cell(i+4),cell(i)+8)
      }
    }
    flora.dispose()
  }finally{restore()}
})

test('seasonal colour is deterministic and distinct',()=>{
  const id=(k:string)=>species.indexOf(k as typeof species[number])
  assert.deepEqual(seasonal(id('maple'),'autumn',5),seasonal(id('maple'),'autumn',5))
  const maple=seasonal(id('maple'),'autumn',3),birch=seasonal(id('birch'),'autumn',3)
  assert.ok(maple[0]/maple[1]>2,'crimson maple')
  assert.ok(birch[0]/birch[2]>1.2&&birch[1]>birch[2],'golden birch')
  assert.ok(seasonal(id('cherry'),'spring',1)[2]>2,'blossom')
  // The tint also falls on the snow in the picture, which has to stay white.
  for(const k of ['pine','spruce'])for(const part of seasonal(id(k),'winter',1))assert.ok(part>=1&&part<=1.25,'snow on '+k)
  assert.notDeepEqual(seasonal(id('oak'),'autumn',1),seasonal(id('oak'),'summer',1))
  // Packed Safari-safe tiles never carry atlas cell overflow.
  for(const k of species)for(const s of seasons)assert.ok(seasonal(id(k),s,9).every(v=>v>0&&v<3))
})

test('seeded growth varies each tree but is reproducible',()=>{
  const sizes=new Set<string>()
  for(let seed=0;seed<40;seed++){
    const a=growth(2,seed),b=growth(2,seed)
    assert.deepEqual(a,b)
    assert.ok(a.every(v=>v>.75&&v<1.35))
    sizes.add(a[0].toFixed(2))
  }
  assert.ok(sizes.size>20)
})

test('all species and undergrowth build in every season and LOD without leaks',()=>{
  const restore=stub()
  try{
    const flora=createFlora()
    const plants=stand([...trees,...undergrowth])
    for(const season of seasons){
      flora.update({season,time:3,wind:.5})
      for(const level of [0,2] as const){
        const group=flora.makeTile(plants,level)
        const meshes=group.children
        assert.ok(meshes.length>0)
        // One draw per species at LOD 0 and one shared draw at distance.
        assert.ok(meshes.length<=(level?1:species.length))
        let total=0
        for(const mesh of meshes){
          assert.ok(mesh instanceof InstancedMesh)
          total+=mesh.count
          assert.ok(mesh.instanceColor)
          const c=new Color()
          for(let i=0;i<mesh.count;i++){
            c.fromArray(mesh.instanceColor.array,i*3)
            assert.ok(Number.isFinite(c.r+c.g+c.b))
            if(level)assert.ok(c.r-2*Math.floor(c.r*.5)<2)
          }
        }
        assert.equal(total,plants.length)
        group.userData.dispose()
        assert.equal(group.children.length,0)
      }
    }
    flora.dispose()
  }finally{restore()}
})

test('legacy four species tiles stay valid and change colour with the season',()=>{
  const restore=stub()
  try{
    const flora=createFlora()
    const legacy=stand(['pine','spruce','birch','linden'],5)
    const group=flora.makeTile(legacy,0)
    assert.equal(group.children.length,4)
    const mesh=group.children[3]
    assert.ok(mesh instanceof InstancedMesh&&mesh.instanceColor)
    const before=Array.from(mesh.instanceColor.array)
    flora.update({season:'autumn'})
    assert.notDeepEqual(Array.from(mesh.instanceColor.array),before)
    flora.update({season:'summer'})
    assert.deepEqual(Array.from(mesh.instanceColor.array),before)
    // Unknown and non-positive plants are skipped as before.
    const other=flora.makeTile([[0,0,0,2,'unknown',1],[0,0,0,-1,'pine',4]],0)
    assert.equal(other.children.length,0)
    flora.dispose()
    assert.equal(group.children.length,0)
  }finally{restore()}
})

test('the compiler knows how far every crown reaches',()=>{
  // scripts/track_trees.py keeps crowns out of passing trains with these numbers.
  const known=JSON.parse(readFileSync(new URL('../compiler/crowns.json',import.meta.url),'utf8')) as Record<string,number[]>
  assert.deepEqual(Object.keys(known).sort(),[...species].sort())
  species.forEach((name,id)=>{
    const m=model(id),p=geometry(m,id).attributes.position,far=Array<number>(20).fill(0),size=4
    // The cards of the leaves come last. A leaf fills an ellipse of its card and not the corners.
    for(let k=p.count-m.cards.length*size;k<p.count;k+=size)for(let i=0;i<24;i++)for(const r of [.25,.5]){
      const u=.5+r*Math.cos(i*Math.PI/12),v=.5+r*Math.sin(i*Math.PI/12),share=[(1-u)*(1-v),u*(1-v),(1-u)*v,u*v]
      const [x,y,z]=[p.getX,p.getY,p.getZ].map(get=>share.reduce((sum,w,j)=>sum+w*get.call(p,k+j),0))
      const row=Math.min(19,Math.max(0,Math.floor(y*20)))
      far[row]=Math.max(far[row],Math.hypot(x,z))
    }
    // A point of a leaf can fall into the row beside its own.
    for(const row of far.keys()){
      const most=Math.max(...known[name].slice(Math.max(0,row-1),row+2))
      assert.ok(far[row]<=most+.0005,`${name} reaches ${far[row].toFixed(3)} at ${row/20}, and the map keeps ${most} clear`)
    }
  })
})

test('neighbours in a row differ in size and lean, and come back the same',()=>{
  const restore=stub()
  try{
    const flora=createFlora(),row=Array.from({length:12},(_,i):Plant=>[i*8,2,3,14,'street linden',901+i*37])
    const place=(plants:readonly Plant[])=>{
      const [mesh]=flora.makeTile(plants).children
      assert.ok(mesh instanceof InstancedMesh)
      return Array.from({length:mesh.count},(_,i)=>{const m=new Matrix4();mesh.getMatrixAt(i,m);return m})
    }
    const matrices=place(row),shapes=matrices.map(m=>{
      const [x,y,z,X,Y,Z]=[0,1,2,4,5,6].map(i=>m.elements[i]),top=Math.hypot(X,Z)/14
      const width=new Vector3(x,y,z).length()
      assert.ok(top<=.0501)
      return {width,height:Y,top}
    })
    for(const [i,a] of shapes.entries())for(const b of shapes.slice(i+1))
      assert.ok(Math.abs(a.width-b.width)>.01||Math.abs(a.height-b.height)>.01||Math.abs(a.top-b.top)>.001)
    assert.ok(new Set(shapes.map(({top})=>top.toFixed(3))).size>6)
    // The same tree comes back the same wherever its tile is loaded again.
    assert.deepEqual(place(row).map(m=>m.elements),matrices.map(m=>m.elements))
    flora.dispose()
  }finally{restore()}
})

test('hedges break the uniform skyline without changing the order of the plants',()=>{
  const bush=species.indexOf('bush')
  const heights=Array.from({length:64},(_,i)=>growth(bush,i)[1])
  assert.ok(Math.max(...heights)-Math.min(...heights)>.45)
  assert.deepEqual(heights.slice().reverse(),heights.map((_,i)=>growth(bush,63-i)[1]))
})

test('shrubs have a spreading rootstock and every fork grows from a stem',()=>{
  const {limbs}=model(species.indexOf('bush'))
  const roots=limbs.filter(([a])=>a.y===0)
  assert.ok(new Set(roots.map(([a])=>a.x)).size>=6)
  for(const [a,b] of limbs){
    assert.ok(b.y>a.y)
    assert.ok(a.y===0||limbs.some(([,tip])=>tip.equals(a)))
  }
})

test('each bough grows from the rendered trunk or from another limb',()=>{
  for(const [id,name] of species.entries()){
    if(!trees.includes(name))continue
    const {limbs}=model(id)
    const trunk=limbs.filter(([,,,,sides])=>sides===8)
    for(const [root,,,,sides] of limbs){
      if(sides===8||limbs.some(([,tip])=>tip.equals(root)))continue
      const segment=trunk.find(([a,b])=>root.y>=a.y&&root.y<=b.y)
      assert.ok(segment,name)
      const [a,b]=segment
      assert.ok(a.clone().lerp(b,(root.y-a.y)/(b.y-a.y)).distanceTo(root)<1e-8,name)
    }
  }
})

test('sprays contract around their own twig without moving the supporting wood',()=>{
  for(const name of ['birch','linden','spruce','pine','maple'] as const){
    const id=species.indexOf(name),tree=model(id),g=geometry(tree,id),{position,sprig}=g.attributes
    assert.equal(sprig.count,position.count)
    assert.equal(sprig.getX(0),0)
    const size=4,start=position.count-tree.cards.length*size
    for(const [i,{p}] of tree.cards.entries()){
      for(let j=0;j<size;j++){
        const k=start+i*size+j
        assert.equal(sprig.getW(k),sprig.getW(start+i*size))
        assert.ok(Math.abs(position.getX(k)+sprig.getX(k)/3-p.x)<.002)
        assert.ok(Math.abs(position.getY(k)+sprig.getY(k)/3-p.y)<.002)
        assert.ok(Math.abs(position.getZ(k)+sprig.getZ(k)/3-p.z)<.002)
      }
    }
    g.dispose()
  }
})

test('deciduous crowns divide at secondary leaders above the trunk',()=>{
  for(const [id,name] of species.entries()){
    if(crown[id]>=2)continue
    const {limbs}=model(id)
    // Follow the wood from each terminal twig to the trunk. A side
    // shoot forks once. A leader supporting another branch forks again.
    const parent=new Map<object,object>(),children=new Map<object,number>()
    for(const [a,b,,,sides] of limbs){
      if(sides===8)continue
      parent.set(b,a)
      children.set(a,(children.get(a)??0)+1)
    }
    const forks=limbs.filter(([,b])=>!children.has(b)).map(([,tip])=>{
      let count=0
      for(let p=parent.get(tip);p;p=parent.get(p))if((children.get(p)??0)>1)count++
      return count
    })
    assert.ok(Math.max(...forks)>=3,name)
  }
})

test('wild banks keep their roots, planted beds and clearances as the canopy changes',()=>{
  const ground=new Uint8Array(194*194).fill(3),h=new Int16Array(193*193)
  const tile={ground,h,x:0,z:0,factor:1,dim:194}
  const roots=Array.from({length:384},(_,i):Plant=>[i%24*4,5,Math.floor(i/24)*6,1.3,'bush',i])
  const grow=(p:Plant)=>understory(p,tile)
  const bank=roots.map(grow)
  assert.deepEqual(bank,roots.slice().reverse().map(grow).reverse())
  assert.deepEqual(new Set(bank.map(p=>p[4])),new Set(['bush','grass']))
  for(const [i,p] of bank.entries()){
    const root=roots[i]
    assert.equal(p[0],root[0])
    assert.equal(p[2],root[2])
    assert.equal(p[5],root[5])
    assert.ok(p[1]<=root[1]&&p[1]>=root[1]-.23)
    assert.ok(p[3]>0&&p[3]<2.2)
  }
  ground.fill(2)
  for(let i=0;i<h.length;i++)h[i]=20*(i%193)-30*Math.floor(i/193)
  const bush=roots.map(grow).find(p=>p[4]==='bush')
  assert.ok(bush)
  assert.deepEqual(bush.slice(7),[.2,-.3])
  const bed:Plant=[12,5,6,1.3,'bush',53,'planted']
  assert.equal(grow(bed),bed)
  ground.fill(1)
  for(const p of roots)assert.equal(grow(p),p)
})

test('phone wood follows the eye without swapping tree colours or adding a material',()=>{
  const restore=stub(),previous=levels.indexOf(initialLevel)
  try{
    startGraphics(1)
    const flora=createFlora()
    const trees:Plant[]=[[70,0,0,10,'linden',8],[0,0,0,9,'linden',2],[17,0,0,12,'linden',4]]
    const group=flora.makeTile(trees,0,true),mesh=group.children[0]
    const card=flora.makeTile(trees,2,true).children[0]
    const far=flora.makeTile(trees,2).children[0]
    assert.ok(mesh instanceof InstancedMesh&&card instanceof InstancedMesh&&far instanceof InstancedMesh)
    assert.equal(mesh.material,far.material)
    assert.equal(card.material,far.material)
    assert.equal(mesh.count,2)
    assert.equal(mesh.instanceMatrix.array[12],0)
    assert.equal(mesh.instanceMatrix.array[28],17)
    flora.eye(-40,0,1)
    assert.equal(mesh.visible,false)
    flora.eye(0,0,1)
    assert.equal(mesh.visible,true)
    const color=new Color()
    mesh.getColorAt(0,color)
    assert.ok(color.g<0)
    flora.eye(70,0,1)
    assert.equal(mesh.count,1)
    assert.equal(mesh.instanceMatrix.array[12],70)
    flora.update({season:'winter'})
    assert.ok(mesh.geometry.drawRange.count>0&&mesh.geometry.drawRange.count<mesh.geometry.getIndex()!.count)
    flora.eye(0,0,1)
    flora.update({season:'summer'})
    assert.equal(mesh.geometry.drawRange.count,Infinity)
    assert.equal(mesh.count,2)
    const index=mesh.instanceMatrix.array[12]===0?0:1
    assert.equal(mesh.instanceMatrix.array[index*16+12],0)
    const again=new Color()
    mesh.getColorAt(index,again)
    assert.deepEqual(again,color)
    group.userData.dispose()
    flora.eye(110,0,1)
    assert.equal(mesh.count,2)
    flora.dispose()
  }finally{startGraphics(previous);restore()}
})

test('each phone spray fades as a whole triangle and only leaves grow extra summer shoots',()=>{
  const previous=levels.indexOf(initialLevel)
  try{
    startGraphics(1)
    for(const name of ['linden','street birch','pine'] as const){
      const id=species.indexOf(name),shape=geometry(model(id),id)
      const {uv}=shape.attributes,index=shape.getIndex()!
      const mask=(i:number)=>uv.getY(i)<0
      let shoots=0
      for(let i=0;i<index.count;i+=3){
        const flags=mask(index.getX(i))
        assert.equal(mask(index.getX(i+1)),flags)
        assert.equal(mask(index.getX(i+2)),flags)
        if(i>=shape.userData.winter){
          shoots++
          const order=shape.attributes.color.getY(index.getX(i))
          assert.ok(order>=0&&order<=1)
          assert.equal(shape.attributes.color.getY(index.getX(i+1)),order)
          assert.equal(shape.attributes.color.getY(index.getX(i+2)),order)
        }
      }
      assert.equal(shoots>0,name!=='pine')
      shape.dispose()
    }
  }finally{startGraphics(previous)}
})
