// Pipe the actual near material inputs to the independent GEOS audit.
import {colour,number} from '../web/render/gpu/nodes.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {hydrate} from '../web/town/ground/spatial.js'
import {Color,Mesh} from 'three'
import {readSceneData} from '../web/scene/scene-data.js'
import {buildingKit,makeHorizon} from '../web/town/buildings/index.js'
import {replacements} from '../web/town/landmarks/replacements.js'
import {openingData} from '../web/town/buildings/solid/openings.js'

if(process.argv[2]==='cost'){
  const file=(name:string):unknown=>{
    const data=readFileSync(new URL('../web/city/'+name,import.meta.url))
    return JSON.parse((name.endsWith('.rc')?gunzipSync(data):data).toString())
  }
  const {horizon}=readSceneData(file('city.json'),file('paths.rc'),file('horizon.rc'),file('traffic.rc'),file('walkers.rc'))
  const sky=makeHorizon({skyline:horizon.skyline},{u:{skyMid:colour(),night:number(),snow:number()}},
    {makeTile(){throw Error('No trees in this audit')}},true,replacements)
  sky.update(-50,-169,new Set(),1450,true)
  let fields=0,textures=0
  for(const mesh of sky.root.children){
    assert.ok(mesh instanceof Mesh)
    const data=openingData(mesh.geometry)
    assert.ok(data)
    textures+=data.byteLength
    fields+=mesh.geometry.attributes.openingField.array.byteLength
  }
  console.log({batches:sky.root.children.length,fields,textures,total:fields+textures})
  process.exit(0)
}

const kit=buildingKit({},replacements)
kit.fronts=JSON.parse(readFileSync(new URL('../web/city/fronts.json',import.meta.url),'utf8'))
const detail=process.argv[2]==='detail'
const keys=process.argv.slice(detail?3:2)
for(const key of keys.length?keys:['-1_-1','0_-1','0_-2','1_-3','2_-5','8_-6','21_0','22_0','29_-4']){
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('../web/city/tiles/'+key+'.rc',import.meta.url))).toString()))
  const records=[]
  let bytes=0,vertices=0
  for(const block of detail?tile.buildings:[undefined]){
    const mesh=kit.build(block?{...tile,buildings:[block]}:tile,new Set())
    if(!mesh)continue
    const {fieldInfo:f,houseInfo:h,position}=mesh.geometry.attributes,data=openingData(mesh.geometry)
    assert.ok(data)
    const planes=new Map<number,{tri:number[][][];style:number;seed:number;flags:number;narrow:boolean;w:number;l:number;cells:number[]}>()
    for(let i=0;i<position.count;i+=3){
      const offset=Math.floor(Math.abs(h.getW(i))/4)
      if(!offset||h.getZ(i)<0)continue
      const w=f.getW(i),l=f.getZ(i)
      const p=planes.get(offset)??{tri:[],w,l,style:h.getX(i),seed:h.getY(i),
        flags:h.getZ(i),narrow:h.getW(i)<0,cells:Array.from(data.subarray(offset*4,(offset+w*l)*4))}
      p.tri.push([0,1,2].map(j=>[f.getX(i+j),f.getY(i+j)]))
      planes.set(offset,p)
    }
    for(const [offset,p] of planes)records.push({...p,id:block?.id,offset})
    bytes+=data.byteLength
    vertices+=position.count
    mesh.geometry.dispose()
  }
  if(records.length||detail)console.log(JSON.stringify({key,planes:records,bytes,vertices}))
}
kit.plaster.dispose()
