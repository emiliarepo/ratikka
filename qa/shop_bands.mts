// Counts the houses where a band or another flat strip of the wall runs across the window or the door of a shop.
//
//   node qa/shop_bands.mjs web/city               how many, and the longest
//   node qa/shop_bands.mjs web/city REPORT.json   also every house with its place
//
// It builds the trim of every house with shops as the game does, on two processes. It takes up to two minutes.
import {fork} from 'node:child_process'
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Matrix4,Vector3} from 'three'
import {buildingKit} from '../web/town/buildings/index.js'
import {createResidential} from '../web/town/buildings/residential/index.js'
import {createKivitalo} from '../web/town/buildings/stone/index.js'
import {shopsOf} from '../web/town/buildings/shopfronts/model.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {genericParts,replacements} from '../web/town/landmarks/replacements.js'

interface Found {id:string;address:string;kind:string;tile:string;kit:string;shops:number;metres:number;x:number;z:number;above:number}
const PARTS=2

function* scan(city:string,part:number):Generator<Found|{shops:number}>{
  const file=resolve(city,'fronts.json'),fronts=existsSync(file)?JSON.parse(readFileSync(file,'utf8')) as unknown:undefined
  const kit=buildingKit({},replacements)
  kit.fronts=fronts
  const kits=[['residential',createResidential(fronts)],['stone',createKivitalo(fronts,undefined,replacements)]] as const
  const m=new Matrix4(),at=new Vector3(),run=new Vector3(),up=new Vector3()
  for(const name of readdirSync(resolve(city,'tiles')).sort().filter((_,i)=>i%PARTS===part)){
    const tile=genericParts(hydrate(JSON.parse(gunzipSync(readFileSync(resolve(city,'tiles',name))).toString())),replacements)
    const houses=tile.buildings.map(b=>({b,rows:shopsOf(fronts,tile,b).filter(r=>r.shops.length||r.doors.length)})).filter(h=>h.rows.length)
    if(!houses.length)continue
    yield {shops:houses.length}
    kit.build(tile,new Set())
    for(const [kitName,{makeTile}] of kits){
      const strips:{x:number;y:number;z:number;dx:number;dz:number;half:number;tall:number}[]=[]
      makeTile(tile,0)?.traverse(o=>{
        if(!(o instanceof InstancedMesh))return
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,m)
          run.setFromMatrixColumn(m,0);up.setFromMatrixColumn(m,1);at.setFromMatrixPosition(m)
          const wide=run.length(),tall=up.length()
          if(wide>1.5&&tall<.6&&Math.abs(run.y)<.1*wide)strips.push({x:at.x,y:at.y,z:at.z,dx:run.x/wide,dz:run.z/wide,half:wide/2,tall})
        }
      })
      for(const {b,rows} of houses){
        const hit=new Set<string>()
        let metres=0,above=0,place=[0,0]
        for(const {wall:[x,z,u,v],shops,doors} of rows){
          const l=Math.hypot(u-x,v-z),dx=(u-x)/l,dz=(v-z)/l
          for(const s of strips){
            // Trim lies flat on the wall. The coping of a low roof has its middle in the wall, and a balcony hangs far in front.
            const before=(s.z-z)*dx-(s.x-x)*dz
            if(Math.abs(s.dx*dx+s.dz*dz)<.97||before<.045||before>.4)continue
            const along=(s.x-x)*dx+(s.z-z)*dz
            for(const [i,o] of [...shops.map(p=>({x:p.x,y:p.y,half:p.width/2-.1,high:2.75})),...doors.map(p=>({x:p.x,y:p.y,half:.45,high:2.1}))].entries()){
              const shared=Math.min(along+s.half,o.x+o.half)-Math.max(along-s.half,o.x-o.half)
              if(shared<.4||s.y-s.tall/2>o.y+o.high||s.y+s.tall/2<o.y+.6)continue
              hit.add([x,z,i].join());metres+=shared;above=s.y-o.y;place=[x+dx*o.x,z+dz*o.x]
            }
          }
        }
        if(hit.size)yield {id:b.id,address:typeof b.address==='string'?b.address:'',kind:String(b.kind),tile:tile.key,kit:kitName,shops:hit.size,metres:+metres.toFixed(1),x:+place[0].toFixed(1),z:+place[1].toFixed(1),above:+above.toFixed(2)}
      }
    }
  }
}

const self=fileURLToPath(import.meta.url),[city,report]=process.argv.slice(2)
if(!city)throw Error('Usage: node qa/shop_bands.mjs CITY [REPORT.json]')
if(process.env.SHOP_PART){
  for(const row of scan(city,+process.env.SHOP_PART))process.send!(row)
}else{
  const found:Found[]=[]
  let shops=0
  await Promise.all(Array.from({length:PARTS},(_,part)=>new Promise<void>((done,fail)=>{
    const child=fork(self,[city],{env:{...process.env,SHOP_PART:String(part)}})
    child.on('message',(row:Found|{shops:number})=>{if('id' in row)found.push(row);else shops+=row.shops})
    child.on('exit',code=>code?fail(Error(`Could not read ${city}`)):done())
  })))
  found.sort((a,b)=>b.metres-a.metres||(a.id<b.id?-1:1))
  console.log(`${new Set(found.map(f=>f.id)).size} of ${shops} houses with shops have a strip across a shop or its door`)
  for(const f of found.slice(0,12))console.log(`  ${f.address||f.id} (${f.kind}, ${f.kit}): ${f.shops} shops and doors, ${f.metres} m, ${f.above} m above the pavement, at ${f.x} ${f.z}`)
  if(report)writeFileSync(report,JSON.stringify(found,null,1))
}
