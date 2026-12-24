import test from 'node:test'
import assert from 'node:assert/strict'
import {faults,layers,poses,wardrobe} from '../qa/clothes.mjs'

const outfits=[...wardrobe()]
for(const level of [0,1,2] as const)test(`no trousers or legs come through the clothes over them at level ${level}`,()=>{
  let total=0
  outfits.forEach(([name,looks],k)=>{
    // Everybody in some poses, seen from four sides. The tool itself tries all of them.
    const look=looks[(k+level)%3],made=[false,true].map(seated=>layers(look,level,seated))
    for(let i=k%3;i<poses.length;i+=3){
      const [pose,actor,distance]=poses[i],{through}=faults(made[Number(actor.pose==='sit')],look,actor,distance,4)
      // A pixel is 6 mm wide. What is left is a line at the hem itself. Trousers that went on up inside the shirt gave 85,000 in all at level 0.
      assert.ok(through<150,`${name} ${pose}: ${through}`)
      total+=through
    }
  })
  assert.ok(total<1500,`${total} in all`)
})
