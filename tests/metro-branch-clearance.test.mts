import {test} from 'node:test'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Triangle,Vector3} from 'three'
import {hydrate} from '../web/town/ground/spatial.js'
import {cutExactItisShell} from '../web/stations/metro/admission/masks.js'
import {fitItisMallPlatform,dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'
import assert from 'node:assert/strict'
import {branchClearance,tunnelMouths} from '../web/stations/metro/mellunmaki/clearance.js'
import {openBed} from '../web/stations/metro/itakeskus/open-bed.js'
import type {MetroDirection} from '../web/travel/metro/data.js'
import type {Tile} from '../web/town/ground/spatial.js'

test('train clearance cuts a shell on the rails and leaves one that stands on the street above',async()=>{
  const line={id:0,points:[[0,10,30,50],[100,110,30,50]],stops:[],
    corridorSections:[{fromS:0,toS:100,kind:'covered',way:6269232}]} as unknown as MetroDirection
  const shed=(low:number)=>{
    // One wall across the track, 20 m wide and 8 m tall, in centimetres from the tile centre.
    const [x,a,b]=[-3600,-5600,-3600],lo=low*100,hi=lo+800
    return {x:0,z:0,buildings:[{id:'bw8041408',tri:Int16Array.of(x,lo,a,x,lo,b,x,hi,b,x,lo,a,x,hi,b,x,hi,a)}]} as unknown as Tile
  }
  const {fitTile}=branchClearance([line])
  const low=(await fitTile(shed(29))).buildings[0],street=shed(36),high=(await fitTile(street)).buildings[0]
  assert.ok(low.renderTri&&low.renderTri.length>18)
  assert.equal(high,street.buildings[0])
})

const part=(kind:string,fromS:number,toS:number)=>({kind,fromS,toS,way:1})
const track=(y:number,z:number,corridorSections:unknown[])=>
  ({id:0,points:[[0,0,y,z],[100,100,y,z],[200,200,y,z]],stops:[],corridorSections}) as unknown as MetroDirection

test('a tunnel opens at its mouth and stays shut inside, above and beside the track',()=>{
  const mouths=tunnelMouths([track(10,50,[part('open',0,80),part('covered',80,200)])])
  const open=(x:number,y:number,z:number)=>mouths.some(m=>m.contains([x,y,z]))
  assert.ok(open(77.8,11,50)&&!open(77.8,9.65,50))
  assert.ok(open(81,12,50)&&open(105,12,52)&&open(81,14,48))
  assert.ok(!open(115,12,50)&&!open(75,12,50)&&!open(81,15,50)&&!open(81,12,53))
  assert.deepEqual(tunnelMouths([track(10,50,[part('covered',0,200)])]),[])
})

test('ground leaves an open track in a tile of the Metro rooms, but not a tunnel or another tile',()=>{
  const tile=(key:string,x:number)=>({key,x,z:-4416,h:new Int16Array(193**2).fill(1100)}) as unknown as Tile
  const line=[{...track(10,-4366,[part('open',0,100),part('covered',100,200)]),
    points:[[0,6912,10,-4366],[100,7012,10,-4366],[200,7112,10,-4366]]} as unknown as MetroDirection]
  const at=({h}:Tile,x:number,z:number)=>h[z*193+x],out=openBed(tile('36_-23',6912),line)
  assert.equal(at(out,50,50),965)
  assert.ok(at(out,50,53)>965&&at(out,50,53)<1100)
  assert.equal(at(out,50,60),1100)
  assert.equal(at(out,150,50),1100)
  const other=tile('34_-23',6528)
  assert.equal(openBed(other,line),other)
})

test('open track keeps its compiled bed when the train model is out of sight',()=>{
  const line=track(25,50,[{...part('open',0,200),way:35361698}])
  for(const branch of ['mellunmaki','vuosaari'] as const){
    const cuts=branchClearance([line],branch)
    assert.equal(cuts.nearTerrainFragment(0,0,192),'')
  }
})

const city=process.env.RATIKKA_CITY??'web/city'
test('the Itis mall clears both tunnels without moving the street doorway',{skip:!existsSync(city+'/mellunmaki.json')&&'needs the regional city'},async()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/'+dStudyCut.tile+'.rc')).toString()))
  const base=fitItisMallPlatform(cutExactItisShell(tile))
  const mall=(t:Tile)=>t.buildings.find(b=>b.id===dStudyCut.owner)!
  // Sample a train-sized box every two metres along each covered line through the mall.
  function hits(t:Tile,d:MetroDirection){
    const tri=mall(t).renderTri!
    const point=(i:number)=>new Vector3(t.x+96+tri[i]/100,tri[i+1]/100,t.z+96+tri[i+2]/100)
    const faces=Array.from({length:tri.length/9},(_,i)=>new Triangle(point(i*9),point(i*9+3),point(i*9+6)))
    const box=new Box3(),size=new Vector3(3,3.8,3)
    let count=0
    for(const [,x,y,z] of d.points){
      if(x<7430||x>7800||z< -4930||z> -4520)continue
      box.setFromCenterAndSize(new Vector3(x,y+1.9,z),size)
      if(faces.some(f=>box.intersectsTriangle(f)))count++
    }
    return count
  }
  let fitted=base
  for(const branch of ['mellunmaki','vuosaari'] as const){
    const {directions}:{directions:MetroDirection[]}=JSON.parse(readFileSync(city+'/'+branch+'.json','utf8'))
    fitted=await branchClearance(directions,branch).fitTile(fitted)
    for(const d of directions){
      assert.ok(hits(base,d)>0,branch+' must cross the original wall')
      assert.equal(hits(fitted,d),0,branch+' '+d.id)
    }
  }
  assert.equal(mall(fitted).tri,mall(base).tri)
})
