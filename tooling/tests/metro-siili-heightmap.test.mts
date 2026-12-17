import assert from 'node:assert/strict'
import {test} from 'node:test'
import {existsSync, readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {aVestibule, bApron, siiliTerrainTile} from '../web/metro/siilitie/surface.js'
import {siiliLocal} from '../web/metro/siilitie/survey.js'

const path=process.env.SIILI_CITY??'web/city'
const sha='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
const fixture=existsSync(path+'/city.json')&&createHash('sha256').update(readFileSync(path+'/city.json')).digest('hex')===sha
const size=192,n=size+1
function tile(x:number,z:number){
  const packed=JSON.parse(gunzipSync(readFileSync(`${path}/tiles/${x}_${z}.rc`)).toString())
  assert.equal(packed.i,x)
  assert.equal(packed.k,z)
  assert.equal(typeof packed.h,'string','the original raw archive is part of this test')
  const h=Buffer.from(packed.h,'base64')
  assert.equal(h.length,n*n*2)
  return {x:x*size,z:z*size,h:Int16Array.from({length:n*n},(_,i)=>h.readInt16LE(i*2))}
}

test('Both old Siilitie apron tiles improve only inside their actual contours and keep all exact 1-metre seams', {
  skip:fixture?false:'Requires the exact coherent raw HRI city'
},()=>{
  for(const [x,z] of [[28,-22],[28,-21]]){
    const t=tile(x,z)
    const snapshot=t.h.slice(),updated=siiliTerrainTile(t)
    assert.notEqual(updated,t)
    assert.notEqual(updated.h,t.h)
    assert.deepEqual(t.h,snapshot,'never mutate shared cached tiles or legacy world source')
    let altered=0,max=0
    for(let i=0;i<t.h.length;i++){
      const before=t.h[i],after=updated.h[i]
      if(before===after)continue
      altered++; max=Math.max(max,before-after)
      const [s,,d]=siiliLocal([t.x+i%n,0,t.z+Math.floor(i/n)])
      const a=s>aVestibule.start-3.74&&s<aVestibule.end&&d>aVestibule.left-.981&&d<aVestibule.right+.981
      const b=s>bApron.start&&s<bApron.end&&d>bApron.left&&d<bApron.right
      assert(before>after&&(a||b),'the correction cannot raise terrain or alter unrelated streets or rails')
    }
    assert(altered>=10&&altered<=450&&max<=72,JSON.stringify({altered,max,x,z}))
    for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const other=siiliTerrainTile(tile(x+dx,z+dz))
      for(let i=0;i<n;i++){
        const a=dx?i*n+(dx>0?size:0):i+(dz>0?size*n:0)
        const b=dx?i*n+(dx>0?0:size):i+(dz>0?0:size*n)
        assert.equal(updated.h[a],other.h[b],`tile seam ${x}_${z}, ${dx} ${dz}, metre ${i}`)
      }
    }
  }
})
