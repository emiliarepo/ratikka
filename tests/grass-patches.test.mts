import test from 'node:test'
import assert from 'node:assert/strict'
import {CELL,patchesOf} from '../web/town/flora/blades.js'

/** Tufts at even places in a cell whose corner is at 24, -36. */
function tufts(n=900){
  const root=new Float32Array(n*4+8),kind=new Float32Array(n*2+4)
  for(let i=0;i<n;i++){
    root.set([24+(i*.618%1)*CELL,2+i%3,-36+(i*.414%1)*CELL,i/n],i*4)
    kind.set([.2,i%4],i*2)
  }
  return {root,kind,n}
}
const list=(root:Float32Array,kind:Float32Array,n:number)=>Array.from({length:n},(_,i)=>[...root.slice(i*4,i*4+4),...kind.slice(i*2,i*2+2)].join())

test('patches share out every tuft once, each inside its box',()=>{
  const {root,kind,n}=tufts(),patches=patchesOf(root,kind,n,24,-36,3)
  assert.equal(patches.length,9)
  assert.deepEqual(patches.flatMap(p=>list(p.root,p.kind,p.count)).sort(),list(root,kind,n).sort())
  for(const {box,root:roots,count} of patches){
    assert.equal(roots.length,count*4)
    assert.ok(box.max.x-box.min.x<=CELL/3+.001&&box.max.z-box.min.z<=CELL/3+.001)
    for(let i=0;i<count;i++){
      const [x,y,z]=roots.slice(i*4,i*4+3)
      assert.ok(x>=box.min.x&&x<=box.max.x&&y>=box.min.y&&y<=box.max.y&&z>=box.min.z&&z<=box.max.z)
    }
  }
})

test('one patch keeps the cell as it was, and an empty one is left out',()=>{
  const {root,kind,n}=tufts(),[whole]=patchesOf(root,kind,n,24,-36,1)
  assert.deepEqual(list(whole.root,whole.kind,whole.count),list(root,kind,n))
  const corner=new Float32Array([25,1,-35,.5])
  assert.equal(patchesOf(corner,new Float32Array([.2,1]),1,24,-36,3).length,1)
})
