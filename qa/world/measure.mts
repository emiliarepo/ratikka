// Everything that needs the game's own ground: node qa/world/measure.mjs CITY JOB.json PART PARTS
// JOB holds {ways, mouths, joints, roads, cells}. Prints one JSON row for each finding. The parts take turns, chunk by chunk.
// One process does all of it, because the models of the railway stations take half a minute to build.
import {readFileSync} from 'node:fs'
import {World} from './ground.mjs'
import {joint,walk,type Joint,type Way} from './walk.mjs'
import {metroDoors,surfaceDoors} from './doors.mjs'
import {Streets,trapped} from './reach.mjs'
import {clearance} from './clear.mjs'

const [,,city,file,part,parts]=process.argv,CHUNKS=16
const job=JSON.parse(readFileSync(file,'utf8')) as {ways:Way[];mouths:Way[];joints:Joint[];roads:number[][];cells:string[]|null}
const world=new World(city),cells=new Set(job.cells),mine=(n:number)=>n%Number(parts)===Number(part)
const say=(row:object)=>void process.stdout.write(JSON.stringify(row)+'\n')
const chunks=<R,>(rows:readonly R[])=>{
  const n=Math.ceil(rows.length/(CHUNKS*Number(parts)))||1
  return rows.filter((_,i)=>mine(Math.floor(i/n)))
}
const start=performance.now(),spent:Record<string,number>={}
const clock=(name:string,run:()=>void)=>{
  const from=performance.now()
  run()
  spent[name]=Math.round((performance.now()-from)/1000)
}

const km:Record<string,number>={}
// Bands of the map, so that the doors of one station stay together. A train reaches into the next tile.
const band=(x:number)=>mine(Math.floor(x/384)&0xffff)
clock('walk',()=>{
  for(const way of chunks(job.ways))km[way[1]]=(km[way[1]]??0)+walk(world,way,say)/1000
  for(const way of job.mouths)if(band(way[4][0]))walk(world,way,say)
})
clock('joints',()=>{for(const row of chunks(job.joints))joint(world,row,say)})
const near=(x:number,z:number,out:number)=>!job.cells||job.cells.some(c=>{const [i,k]=c.split('_').map(Number);return Math.abs(x/192-i-.5)<out&&Math.abs(z/192-k-.5)<out})
let doors=0,places=0
clock('doors',()=>{
  const wanted=(x:number,z:number)=>band(x)&&near(x,z,1.2)
  for(const rows of [surfaceDoors(world,wanted),metroDoors(world,wanted)])for(const row of rows){doors++;if(row)say(row)}
})
clock('reach',()=>{
  if(!job.roads.length)return
  for(const row of trapped(world,new Streets(job.roads),(x,z)=>band(x)&&near(x,z,.5))){places++;if(row)say(row)}
})
let samples={}
clock('clearance',()=>{
  const all=clearance(world,cells,!job.cells,say)
  const order=(k:string)=>{const [i,j]=k.split('_').map(Number),b=Math.floor(j/4);return b*1e6+(b%2?-i:i)*1e2+j%50}
  all.run(chunks(all.tiles.sort((a,b)=>order(a)-order(b))))
  samples=all.count
})
spent.all=Math.round((performance.now()-start)/1000)
say({t:'done',km,doors,places,samples,missing:world.missing,spent,broken:[...world.broken],opened:[...world.opened]})
