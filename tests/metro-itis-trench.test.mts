import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {readEastService} from '../web/travel/metro/data.js'
import {alignment} from '../web/stations/tunnel/alignment.js'
import {correctItisTrench,itisTrenchTiles,readItisTrench} from '../web/stations/metro/itakeskus/trench-receipt.js'
import {hydrate,localSurface,type Tile} from '../web/town/ground/spatial.js'

const candidate=process.env.METRO_ITIS_TRENCH??'.local/trench-stage/itis-west-trench-study.rc'
const CITY='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
const PACK='7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54'
const city=process.env.METRO_ITIS_CITY??'web/city'
const skip=!existsSync(candidate)
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const file=(k:string)=>readFileSync(city+'/tiles/'+k+'.rc')
const tile=(k:string)=>hydrate(JSON.parse(gunzipSync(file(k)).toString()))
const trial=()=>JSON.parse(readFileSync(candidate,'utf8'))
const pins=()=>Object.fromEntries(itisTrenchTiles.map(k=>['tiles/'+k+'.rc',sha(file(k))]))

test('only the exact three lower source terrain meshes may receive the separate private corrections',{skip},()=>{
  const v=trial(),p=pins(),w=readItisTrench(v,PACK,CITY,p)
  const affected=new Map<string,Tile>()
  assert.equal(sha(readFileSync(city+'/city.json')),CITY)
  assert.equal(sha(readFileSync(city+'/metro-east-preview.rc')),PACK)
  let changed=0,roads=0
  for(const key of itisTrenchTiles){
    const from=tile(key),after=correctItisTrench(from,w)
    affected.set(key,after)
    assert.equal(after.fineTerrain,true)
    for(const k of Object.keys(from).filter(k=>k!=='h'))assert.equal(after[k],from[k],k)
    for(let i=0;i<from.h.length;i++){
      if(from.h[i]>=700){roads++;assert.equal(from.h[i],after.h[i])}
      if(from.h[i]!==after.h[i])changed++
    }
    const malformed={...from,h:new Int16Array(from.h)}
    malformed.h[v.tiles[key].rows[0][0]]++
    assert.throws(()=>correctItisTrench(malformed,w),/Changed Itäkeskus source height/)
  }
  assert.equal(changed,1030)
  assert.ok(roads>20000)
  const B=193
  for(const [k,t] of affected)for(const d of [[-1,0],[1,0],[0,-1],[0,1]]){
    const nextKey=(t.i+d[0])+'_'+(t.k+d[1]),next=affected.get(nextKey)??tile(nextKey)
    for(let i=0;i<B;i++){
      const index=(dx:number,dz:number)=>dz?(dz===1?192:0)*B+i:i*B+(dx===1?192:0)
      assert.equal(t.h[index(d[0],d[1])],next.h[index(-d[0],-d[1])],k+' / '+nextKey+' at '+i)
    }
  }
  const ordinary=tile('36_-24')
  assert.equal(correctItisTrench(ordinary,w),ordinary)
  assert.equal(correctItisTrench(ordinary,undefined),ordinary)
  for(const edit of [(obj:typeof v)=>{obj.tiles['36_-23'].sha='0'.repeat(64)},
    (obj:typeof v)=>{obj.tiles['36_-23'].rows[0][2]=702},
    (obj:typeof v)=>{obj.tiles['36_-24']=obj.tiles['36_-23']}]){
    const b=structuredClone(v);edit(b)
    assert.throws(()=>readItisTrench(b,PACK,CITY,p))
  }
})

test('all actual lower car footprints clear the 1 m supported open trench, retained stock fails',{skip},()=>{
  const data=readEastService(JSON.parse(gunzipSync(readFileSync(city+'/metro-east-preview.rc')).toString()))
  const receipt=readItisTrench(trial(),PACK,CITY,pins())
  const rows=new Map<string,[Tile,Tile]>()
  const load=(x:number,z:number)=>{
    const key=Math.floor(x/192)+'_'+Math.floor(z/192),stored=rows.get(key)
    if(stored)return stored
    const raw=tile(key),pair:[Tile,Tile]=[raw,correctItisTrench(raw,receipt)]
    rows.set(key,pair);return pair
  }
  let tests=0,oldWheels=0,oldSkirts=0,min=Infinity
  for(const dir of [0,1] as const){
    const rail=alignment(data.directions[dir],data.stations)
    const portal=dir===0?21129.143852:281.940674,sign=dir===0?-1:1
    for(let at=-45;at<=149;at+=.10)for(const car of [-33.11,-11.055,11.055,33.11]){
      const q=portal+sign*at+car
      const a=rail.pose(q-7.85),b=rail.pose(q+7.85)
      // Same two bogies and carried frame as the native M300, including grade.
      const forward=new Vector3(b.x-a.x,b.y-a.y,b.z-a.z).normalize()
      const right=new Vector3(-forward.z,0,forward.x).normalize()
      const up=right.clone().cross(forward)
      const mid=new Vector3((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5)
      const testFoot=(kind:'wheel'|'skirt'|'axle',x:number,y:number,u:number)=>{
        const travel=at+sign*(car+u)
        // The real upper deck before this line is not lower street
        // geometry. Its underside is separately checked in cover QA.
        if(travel<.1||travel>145)return
        const p=mid.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(forward,u)
        const [before,after]=load(p.x,p.z)
        const old=localSurface(before,p.x,p.z).y,h=localSurface(after,p.x,p.z).y
        tests++
        if(old>p.y){if(kind==='wheel')oldWheels++;else if(kind==='skirt')oldSkirts++}
        min=Math.min(min,p.y-h)
        assert.ok(h<=p.y-.015,JSON.stringify({dir,travel,kind,old,after:h,pos:[p.x,p.y,p.z]}))
      }
      for(const x of [-1.555,-1.16,-.77,-.39,0,.39,.77,1.16,1.555])
        for(let front=-10.64;front<=10.66;front+=1.33)testFoot('skirt',x,.585,front)
      for(const end of [-1,1]){
        for(const x of [-1.235,-.92,-.62,-.31,0,.31,.62,.92,1.235])for(const offset of [-1.62,-.81,0,.81,1.62])testFoot('axle',x,.215,end*7.85+offset)
        for(const x of [-.84,-.74,.74,.84])for(const wheel of [-1,1])
          for(const [offset,y] of [[-.36,.19],[-.18,.025],[0,-.015],[.18,.025],[.36,.19]])testFoot('wheel',x,y,end*7.85+wheel+offset)
      }
    }
  }
  assert.ok(oldWheels>500&&oldSkirts>50&&tests>2e6)
  console.log('Itis actual locomotive local terrain:',JSON.stringify({tests,min,oldWheels,oldSkirts,allCells:[...rows.keys()]}))
})
