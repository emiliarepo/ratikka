import test from 'node:test'
import assert from 'node:assert/strict'
import {complete} from '../web/core/works.js'
import {readHoles} from '../web/town/ground/holes.js'
import {openingAt} from '../web/render/gpu/openings.js'
import {drawCuts,outlineAt,type CutMap} from '../web/render/gpu/cut-map.js'

const LEVEL=.2
/** Looks a place up as the shader does. */
function openIn({data,west,north,across,down}:CutMap,x:number,z:number){
  const i=Math.floor((x-west)/128),k=Math.floor((z-north)/128)
  if(i<0||k<0||i>=across||k>=down)return false
  const [first,count]=data.subarray((k*across+i)*4)
  for(let n=0;n<count;n++){
    const at=(first+n*8)*4,p=x-data[at],q=z-data[at+1]
    if(p<=0||q<=0||p>=data[at+2]||q>=data[at+3])continue
    if(Array.from({length:7},(_,j)=>at+4+j*4).every(s=>data[s]*p+data[s+1]*q+data[s+2]>=0))return true
  }
  return false
}
const stairs=`{vec2 p=worldPos.xz-vec2(-6712.4,-1634.2);float u=dot(p,vec2(-.997222,-.074492)),v=dot(p,vec2(.074492,-.997222));
  if(abs(u)<.758&&v>-2.135&&v<3.755)discard;}`
const slope=`{vec2 p=vSurface.xz-vec2(120.,125.);float floorAt=-3.+p.x*.3;if(p.x>-4.&&p.x<30.&&abs(p.y)<4.&&vSurface.y>floorAt&&vSurface.y<floorAt+2.5)discard;}`
const deep='if(worldPos.y<-4.&&worldPos.x>0.&&worldPos.x<50.&&worldPos.z>0.&&worldPos.z<50.)discard;'
const corner='{vec2 p=worldPos.xz-vec2(900.,40.);if(p.x>0.&&p.y>0.&&p.x<30.&&p.y<30.&&!(p.x>12.&&p.y>12.))discard;}'

test('A level sea has the same openings as the text of the stations',()=>{
  const text=stairs+slope+deep+corner,{solids,rest}=complete(readHoles(text,[-1e5,-1e5,1e5,1e5]))
  assert.equal(rest,'')
  const map=drawCuts(solids,LEVEL),open=openingAt(text)
  let inside=0
  for(const [x0,z0] of [[-6712,-1634],[125,125],[25,25],[915,55]])for(let a=-25;a<25;a+=.37)for(let b=-25;b<25;b+=.41){
    const want=open(x0+a,LEVEL,z0+b)
    inside+=+want
    assert.equal(openIn(map,x0+a,z0+b),want,`${x0+a}, ${z0+b}`)
  }
  assert.ok(inside>500)
})

test('An opening that crosses squares of the map is in each of them',()=>{
  const map=drawCuts([{planes:[],box:[100,100,140,140]}],LEVEL)
  for(const [x,z] of [[101,101],[139,101],[101,139],[139,139]])assert.ok(openIn(map,x,z))
  assert.ok(!openIn(map,141,120))
})

test('What does not reach the sea is left out',()=>{
  assert.equal(outlineAt({planes:[[0,1,0,-5]],box:[0,0,1,1]},LEVEL),undefined)
  assert.deepEqual(outlineAt({planes:[[1,0,0,-.5]],box:[0,0,1,1]},LEVEL),{sides:[[1,0,-.5]],x0:.5,z0:0,x1:1,z1:1})
  assert.equal(drawCuts([],LEVEL).across,0)
})
