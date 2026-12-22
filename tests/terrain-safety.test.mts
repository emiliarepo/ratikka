import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('..',import.meta.url))

function sources(dir:string):string[]{
  return readdirSync(dir).flatMap(name=>{
    const path=join(dir,name)
    return statSync(path).isDirectory()?sources(path):/\.(ts|mts)$/.test(name)?[path]:[]
  })
}

test('the terrain module compiles and loads',async()=>{
  const terrain=await import('../web/town/ground/terrain.js')
  assert.ok(Object.keys(terrain).length>0)
})

test('no source calls 2D canvas getImageData, which throws InvalidStateError in WebKit',()=>{
  const calls=sources(join(root,'src')).filter(file=>
    readFileSync(file,'utf8').split('\n').some(line=>/\bgetImageData\s*\(/.test(line)&&!/^\s*\/\//.test(line)))
  assert.deepEqual(calls,[])
})

test('coarse tiles reconstruct smooth edges from four neighbouring ground cells',()=>{
  const source=readFileSync(join(root,'src/town/ground/terrain.ts'),'utf8')
  const [,coarse='']=source.split('#else')
  const branch=coarse.split('#endif')[0]
  for(const texel of ['i0,0','i0+ivec2(1,0),0','i0+ivec2(0,1),0','i0+ivec2(1,1),0'])
    assert.ok(branch.includes(`texelFetch(rcLand,${texel})`),texel)
  assert.match(branch,/if\(id00!=id10\|\|id00!=id01\|\|id00!=id11\)/)
  assert.doesNotMatch(branch,/floor\(texture2D\(rcLand,st\)/)
  assert.match(branch,/bool allNatural=nat00&&nat10&&nat01&&nat11;/)
  assert.match(branch,/if\(allNatural\)/)
})

test('detailed RC_EDGES chord edges measure a pixel along one chord, never across cells',()=>{
  const edges=readFileSync(join(root,'src/town/ground/edges/index.ts'),'utf8')
  assert.match(edges,/float rcChordDist\(vec4 t, vec2 f\)/)
  assert.match(edges,/float aa = max\(abs\(rcChordDist\(t,f\+dx\)-cd\)\+abs\(rcChordDist\(t,f\+dy\)-cd\), \.004\)/)
  assert.doesNotMatch(edges,/fwidth\(cd\)/)
  // Derivatives are undefined after the early return, so they come first.
  assert.ok(edges.indexOf('dFdx(groundUV)')<edges.indexOf('vec2 grid = groundUV+.5'))
})

test('a kerb or band of stone that crosses a square of the ground grid slantwise keeps its width',()=>{
  // Run the shader's own arithmetic. The kerb fills the corners NE and SW.
  const edges=readFileSync(join(root,'src/town/ground/edges/index.ts'),'utf8')
  assert.match(edges,/count==4\. && !hasCurb && !hasBed && rcCrossing\(ids\.xz,ids\.yw\)!=rcCrossing\(ids\.yw,ids\.xz\)/)
  const t=[.6,.4,.4,.6] // crossings on the north, east, south and west side
  const chord=(q:number[],f:number[])=>{
    const p=q[0]>0?[q[0],0]:q[1]>0?[1,q[1]]:[q[2],1],r=q[3]>0?[0,q[3]]:q[2]>0?[q[2],1]:[1,q[1]]
    return (f[0]-p[0])*(p[1]-r[1])+(f[1]-p[1])*(r[0]-p[0])
  }
  const cut=(corner:number,f:number[])=>{
    const own=[0,1,2,3].map(i=>i===corner?1:0),links=own.map((v,i)=>Math.abs(v-own[(i+1)%4])*t[i])
    return chord(links,f)>=0===own[0]>0
  }
  const kerb=(f:number[])=>!cut(0,f)&&!cut(2,f)
  assert.ok(kerb([.5,.5]),'the middle belongs to the kerb')
  assert.ok(cut(0,[.1,.1])&&cut(2,[.9,.9]))
  let width=0
  for(let u=.5;u<1500.5;u++)if(kerb([u/1500,u/1500]))width+=Math.SQRT2/1500
  assert.ok(width>.25,`${width} of a cell wide`)
})

test('far terrain preserves shared strip edges and the last partial row after eviction',async()=>{
  const {terrainKit}=await import('../web/town/ground/terrain.js')
  const {Mesh}=await import('three')
  const heights=Int16Array.from({length:97*97},(_,i)=>100+i)
  const kit=terrainKit({bounds:[0,0,768,768]},
    {step:8,h:Buffer.from(heights.buffer).toString('base64'),ground:''},{u:{}})
  for(let visit=0;visit<2;visit++){
    kit.cull(384,384,1000)
    assert.equal(kit.distant.children.length,4)
    for(const [x,z,count] of [[72,72,4],[95,95,1]] as const){
      let found=0
      for(const mesh of kit.distant.children){
        assert.ok(mesh instanceof Mesh)
        const p=mesh.geometry.attributes.position
        for(let i=0;i<p.count;i++)if(p.getX(i)===8*x&&p.getZ(i)===8*z){
          assert.ok(Math.abs(p.getY(i)-(100+97*z+x)/100)<.001)
          found++
        }
      }
      assert.equal(found,count)
    }
    kit.cull(5000,5000,100)
    assert.equal(kit.distant.children.length,0)
  }
})
