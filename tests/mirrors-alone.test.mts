import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicNodeMaterial,MeshStandardNodeMaterial} from 'three/webgpu'
import {Fn,float,positionWorld,vec3,vec4} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {boxOf,fragmentOf} from './fixtures/shader-uniforms.mjs'

startGraphics(5)
await import('../web/render/rainlight/index.js')
const [{glassMirror,groundMirrors,lacquerMirror,paintMirror},{around},{cityTree}]=await Promise.all([import('../web/render/rainlight/trace.js'),import('../web/render/rainlight/around.js'),import('../web/render/optics/rays.js')])
const {ROUND}=await import('../web/render/rainlight/walked.js')
const {mirrorsStreet}=await import('../web/render/gpu/marks.js')
const away=vec3(0,.6,.8)
const shaderOf=(image:()=>ReturnType<typeof glassMirror>)=>{
  const material=new MeshBasicNodeMaterial()
  material.outputNode=Fn(()=>vec4(image(),1))()
  return fragmentOf(boxOf(material))
}

// When windows and cars walked the triangles of the city in the large pass that draws it, an NVIDIA card stopped within seconds and the page was lost.
test('nothing that mirrors the street walks the triangles of the city while the city is drawn',()=>{
  assert.match(shaderOf(()=>vec3(cityTree().strike(positionWorld,away,float(150),float(.5)).metres)),/var<storage/,'the test would not notice a walk')
  for(const [name,image] of Object.entries({glass:()=>glassMirror(positionWorld,away),lacquer:()=>lacquerMirror(positionWorld,away,float(.01)),paint:()=>paintMirror(positionWorld,away,float(.02)),
    ground:()=>groundMirrors(around)(positionWorld,away,float(.01))}))assert.doesNotMatch(shaderOf(image),/var<storage/,name)
})

test('the picture of rays tells which surfaces mirror the street, and a plain one is left out of it',()=>{
  const pane=new MeshStandardNodeMaterial(),wall=new MeshStandardNodeMaterial({roughness:.9})
  pane.emissiveNode=Fn(()=>glassMirror(positionWorld,away))()
  assert.ok(!mirrorsStreet(pane),'nobody knows before the shader is written')
  const [glass,plain]=[pane,wall].map(material=>fragmentOf(boxOf(material)))
  assert.ok(mirrorsStreet(pane)&&mirrorsStreet([wall,pane])&&!mirrorsStreet(wall))
  const twin=new MeshStandardNodeMaterial()
  twin.emissiveNode=pane.emissiveNode
  assert.ok(mirrorsStreet(twin),'Three writes the shader of two like materials only once')
  assert.match(glass,/mirrorWay = vec3/)
  assert.doesNotMatch(plain,/mirrorWay = vec3/)
  // The ray is noted before the colour of the point is written.
  assert.ok(glass.indexOf('mirrorWay = vec3')<glass.lastIndexOf('mirrorWay'))
})

// The gold trim along a tram broke into loose bright pieces: each pixel of it holds a whole street, and had the answer of a single ray.
test('round trim far away shows the soft views and not what single rays met',()=>{
  const written=(turning?:Parameters<typeof lacquerMirror>[3])=>shaderOf(()=>lacquerMirror(positionWorld,away,float(.01),turning))
  const faded=new RegExp(`smoothstep\\( ${String(ROUND/3).slice(0,8)}\\d*, ${String(ROUND).slice(0,8)}\\d*, `)
  assert.match(written(float(.05)),faded)
  assert.doesNotMatch(written(),faded,'a coat that is flat, as steel is, keeps its rays')
  // A tram 25 m away with trim rounded at 3 cm: a pixel of 2.5 cm there turns the ray by more than a radian. A flat side 10 m away turns it by a thousandth.
  assert.ok(ROUND>.05&&ROUND<.2,`${ROUND}`)
})

// The shoulder of a tram ends with a snap. Compared pixel by pixel, in twos, that snap showed in some pairs and not in others, and the line along the side broke.
test('how far the shoulder of a tram turns within a pixel comes from its shape and not from a look at the next pixel',async()=>{
  const {bentRay}=await import('../web/vehicles/artic/polish.js')
  const {ray,turning}=bentRay({normal:vec3(1,0,0),p:positionWorld,along:float(.5),panel:float(1),aged:float(1),run:{lean:float(0),cover:float(0)}})
  /** Whether the end of the lower panels, 1.16 m up, has a part in `node`. */
  const snaps=(node:object):boolean=>{let found=false;(node as Walked).traverse(part=>{found||=(part as Walked).value===1.16});return found}
  const pairs:object[]=[];(turning as object as Walked).traverse(part=>{if((part as Walked).method==='fwidth')pairs.push(part)})
  assert.ok(snaps(ray)&&snaps(turning),'the shoulder bends the ray, and its turn counts')
  assert.ok(pairs.length>1&&!pairs.some(snaps))
})
interface Walked{traverse(look:(part:object)=>void):void;value?:unknown;method?:string}

// One point of a wall seen at a slant stood for ten metres of it. Its windows and the edges of its shade made white blocks, in other places in each picture.
test('a ray of a mirror takes the sun of all the wall that it stands for',async()=>{
  const {streetMet}=await import('../web/render/rainlight/met.js'),none=vec3(0)
  const shader=shaderOf(()=>streetMet(positionWorld,away,positionWorld,away,positionWorld,none).rgb)
  assert.ok((shader.match(/textureSampleCompare/g)??[]).length>=8)
})

// In a low sun the paint gave back up to twice the light of the wall that it mirrored, and the side of a tram turned white.
test('lacquer brightens lamps by night and nothing while the sun is up',async()=>{
  const {DUSK,vivid}=await import('../web/vehicles/artic/polish.js')
  // Trams count nine tenths of the night as dark. At the hour of the lowest sun in the films the night is .106.
  assert.ok(DUSK[0]>.91*.106*1.5&&DUSK[1]<.91)
  assert.match(shaderOf(()=>vivid(vec3(1.6),float(.1))),/smoothstep\( 0?\.2\d*, 0?\.[78]\d*, /)
})
