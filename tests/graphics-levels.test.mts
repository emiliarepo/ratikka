import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {levels,maximum,overlooked,recommended,validLevel} from '../web/render/levels.js'

test('each step describes the whole picture and fits its budget',()=>{
  assert.ok(validLevel(recommended)&&recommended<=maximum)
  for(const value of [null,'1',NaN,1.5,-1,maximum+1])assert.equal(validLevel(value),false)
  const fields=Object.keys(levels[0]).sort()
  for(const [index,level] of levels.entries()){
    assert.deepEqual(Object.keys(level).sort(),fields)
    assert.ok(Object.values(level).every(value=>value!==undefined))
    const {tiles,shadowSize,shadowStride,mirrorStride,pixels}=level
    assert.ok(tiles.high<tiles.mid&&tiles.mid<tiles.radius&&tiles.radius<tiles.coarse)
    assert.ok(shadowStride>0&&mirrorStride>0&&shadowSize>0)
    if(index)assert.ok(level.grassReach>levels[index-1].grassReach)
    if(index)assert.ok(pixels>=levels[index-1].pixels)
    if(level.compact){assert.equal(level.passes,0);assert.notEqual(level.scans,'full')}
    // From above every step has houses to look at, and none has fewer than on the street.
    const {coarse,...rest}=overlooked(tiles)
    assert.ok(coarse>=1300&&coarse>=tiles.coarse)
    assert.deepEqual({...rest,coarse:tiles.coarse},tiles)
  }
})

test('only the graphics table and controls ask for the device',()=>{
  const allowed=new Map([
    ['render/levels.ts','Set the starting step and memory ceiling'],
    ['app.ts','Touch controls, crash recovery and browser diagnostics'],
    ['scene/stage.ts','Limit simultaneous uploads, compilation and city loading'],
    ['scene/east-extension.ts','Defer the eastern railway while loading'],
    ['render/gpu/display.ts','Bound retained resources and buffer copies'],
    ['render/optics/lamps.ts','Keep lamp targets in a supported small texture format'],
    ['ui/map/atlas.ts','Load a smaller map and free it when closed'],
    ['ui/map/mini.ts','Choose the smaller map download'],
    ['scene/lens.ts','Interpret touch gestures'],
    ['ui/map/roomy.ts','Fit map controls on the screen'],
  ])
  const device=/\blimitedMemory\b|\(\s*(?:any-)?(?:pointer|hover)\s*:|navigator\.(?:userAgent|platform|maxTouchPoints|deviceMemory)|ontouchstart/
  const unexpected:string[]=[]
  for(const path of readdirSync('src',{recursive:true,encoding:'utf8'})){
    if(!path.endsWith('.ts'))continue
    if(!device.test(readFileSync('src/'+path,'utf8')))continue
    if(!allowed.delete(path))unexpected.push(path)
  }
  assert.deepEqual(unexpected,[],'Use stage.level for graphics. Keep hardware limits in render/levels.ts.')
  assert.deepEqual([...allowed.keys()],[],'Remove unused device exceptions')
})

test('road paint uses the selected starting step even when imported before the stage starts',async()=>{
  const {roadPaint}=await import('../web/town/streets/paint.js')
  const {startGraphics}=await import('../web/render/levels.js')
  try{
    for(const step of [1,4]){
      startGraphics(step)
      const paint=roadPaint()
      assert.equal(!!paint.emissiveNode,!levels[step].compact)
      assert.equal(!!paint.roughnessNode,!levels[step].compact)
      paint.dispose()
    }
  }finally{startGraphics(recommended)}
})
