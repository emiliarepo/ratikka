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
  const terrain=await import('../web/view/terrain.js')
  assert.ok(Object.keys(terrain).length>0)
})

test('no source calls 2D canvas getImageData, which throws InvalidStateError in WebKit',()=>{
  const calls=sources(join(root,'src')).filter(file=>
    readFileSync(file,'utf8').split('\n').some(line=>/\bgetImageData\s*\(/.test(line)&&!/^\s*\/\//.test(line)))
  assert.deepEqual(calls,[])
})

test('coarse tiles reconstruct smooth edges from four neighbouring ground cells',()=>{
  const source=readFileSync(join(root,'src/view/terrain.ts'),'utf8')
  const [,coarse='']=source.split('#else')
  const branch=coarse.split('#endif')[0]
  for(const texel of ['i0,0','i0+ivec2(1,0),0','i0+ivec2(0,1),0','i0+ivec2(1,1),0'])
    assert.ok(branch.includes(`texelFetch(rcLand,${texel})`),texel)
  assert.match(branch,/if\(id00!=id10\|\|id00!=id01\|\|id00!=id11\)/)
  assert.doesNotMatch(branch,/floor\(texture2D\(rcLand,st\)/)
  assert.match(branch,/bool allNatural=nat00&&nat10&&nat01&&nat11;/)
  assert.match(branch,/if\(allNatural\)/)
})

test('detailed RC_EDGES chord edges apply screen-space fwidth anti-aliasing',()=>{
  const edges=readFileSync(join(root,'src/edges/index.ts'),'utf8')
  assert.match(edges,/float rcChordDist\(vec4 t, vec2 f\)/)
  assert.match(edges,/float aa = max\(fwidth\(cd\)/)
})
