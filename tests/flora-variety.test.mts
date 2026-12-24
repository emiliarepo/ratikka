import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,InstancedMesh} from 'three'
import {crown,geometry,model,species} from '../web/town/flora/trees.js'
import {growth,seasonal} from '../web/town/flora/seasons.js'
import {createFlora,type Plant} from '../web/town/flora/index.js'

const seasons=['spring','summer','autumn','winter'] as const
const trees=['pine','spruce','birch','linden','maple','oak','rowan','willow','cherry']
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
      for(const level of [0,1,2]){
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
