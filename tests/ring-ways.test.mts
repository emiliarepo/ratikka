import {mockCanvas} from './station-canvas.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3} from 'three'
import {float} from 'three/tsl'
import {section} from '../web/town/bridges/profile.js'
import {addVallila} from '../web/town/places/vallila/index.js'
import {Ground,hydrate,levelPaths} from '../web/town/ground/spatial.js'
import {createRata} from '../web/stations/rail/index.js'
import {coastCrossings} from '../web/stations/rail/coast-crossings.js'
import {entrances,entranceSigns} from '../web/stations/rail/entrances.js'
import {end,entrances as deep} from '../web/stations/rail/airport-plan.js'
import {clearance,Obstacles} from '../qa/rail-clearance.mjs'
import {Batch,group,xyz,type Point} from '../web/render/mesh.js'

// City checks unpack the city in web/city.
const city=process.env.RATIKKA_CITY??new URL('../web/city',import.meta.url).pathname
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(`${city}/${name}.rc`)).toString())
const skip=!existsSync(city+'/paths.rc')&&'No local city'
/** Metres across and along a platform from its lift. */
type Spot=[across:number,along:number]
interface Position {x:number,y:number,z:number}
interface Frame {x:number,z:number,tx:number,tz:number}
const at=({x,z,tx,tz}:Frame,[r,s]:Spot)=>({x:x-tz*r+tx*s,z:z+tx*r+tz*s})
const hill:Frame={x:-1383.35,z:-4221.3,tx:.695,tz:Math.sqrt(1-.695**2)}
const park:Frame={x:5005,z:-11695.6,tx:.215,tz:-Math.sqrt(1-.215**2)}
const hoplax:Frame={x:-2965.52,z:-5436.17,tx:-.812,tz:-Math.sqrt(1-.812**2)}
const halt:Frame={x:-14710,z:-4087.3,tx:-.96373,tz:-.26688}
const dixi:Frame={x:5485.475,z:-13714.488,tx:.2240284,tz:-Math.sqrt(1-.2240284**2)}
const kapyla:Frame={x:35.87,z:-5597.59,tx:.77657024,tz:-Math.sqrt(1-.77657024**2)}
const moss:Frame={x:4593,z:-10337,tx:.51,tz:-Math.sqrt(1-.51**2)}
const malm:Frame={x:3585.39,z:-9021.2,tx:.67504241,tz:-Math.sqrt(1-.67504241**2)}
const pukin:Frame={x:2650.51,z:-8054.95,tx:.68837551,tz:-Math.sqrt(1-.68837551**2)}
const oulu:Frame={x:1092.58,z:-6436.15,tx:.69930172,tz:-Math.sqrt(1-.69930172**2)}
const koivu:Frame={x:6340,z:-17140,tx:.43,tz:-Math.sqrt(1-.43**2)}
const rekola:Frame={x:6790,z:-18145,tx:.34,tz:-Math.sqrt(1-.34**2)}
const field:Frame={x:-5638,z:-13978,tx:.17606,tz:.98438}

const kivi=(x:number,z:number,way:number):Frame=>({x,z,tx:-way*.73982,tz:way*.67281})
const vantaankoskentie=kivi(-5542.9,-16047.8,1),topaasiaukio=kivi(-5449.4,-16133.3,1),keimolantie=kivi(-5362.7,-16211.2,-1)

/** Each way from a platform with its two heights. */
const ways:Record<string,[Frame,number,number,...Spot[]]>={
  'Ilmala, north stair to Hakamäentie':[hill,24.8,33.85,[2.5,-104],[2.5,-117.5],[-.05,-117.5],[-.05,-110.15],[2.2,-110],[10,-109]],
  'Ilmala, track 3 to Ilmalanrinne':[hill,25.6,19.96,[-3.6,27],[-.3,27],[-.3,4],[-2.65,3.2],[-2.65,-3],[0,-3],[0,-12.6]],
  'Ilmala, Ilmalanrinne to the west and the east':[hill,18.1,18.4,[-30,-14],[-17,-14.6],[-4,-14.6],[-1.4,-8],[-1.4,-14.6],[1.6,-14.6],[14,-14.6],[21,-14.6]],
  'Ilmala, along the street':[hill,18,18.2,[-25,-21],[15,-21]],
  'Ilmala, track 4 to Ilmalanrinne':[hill,25.6,19.96,[3.5,27],[-.3,27],[-.3,4]],
  'Ilmala, middle stair to Hakamäentie':[hill,25.6,35.05,[-.3,38],[-.3,5.3],[-2.8,2.3],[-3,-5.7]],
  'Ilmala, between the tracks at the lift':[hill,25.45,25.57,[-3.6,3.5],[3.5,3.5]],
  'Ilmala, south stair to Televisiokatu':[hill,25.13,33.7,[-2.38,120],[-2.38,125.3],[-2.19,152],[-2.18,155.4],[12,155.5],[24,155.5]],
  'Ilmala, south stair to the path along the tracks':[hill,25.13,23.9,[-2.38,120],[-2.38,125.3],[-2.19,152],[-2.18,155.4],[-32.3,153.7],[-32.3,58.6],[-32.3,50]],
  'Puistola, stair at the near side of Tapulikaupungintie':[park,18.98,17.7,[-3.63,12.6],[-3.63,-14.8],[-24.95,-14.8],[-24.95,11],[-25.1,13],[-27.4,20]],
  'Puistola, stair at the far side of Tapulikaupungintie':[park,18.98,17.7,[-3.63,12.6],[-3.63,-14.8],[-47.4,-14.8],[-47.4,7],[-47.4,18.5]],
  'Puistola, east':[park,18.98,13.4,[-3.63,12.6],[-3.63,-14.8],[14.5,-14.8]],
  'Huopalahti, south underpass to the west':[hoplax,17.4,17.59,[.2,-133],[9.6,-133],[9.6,-149],[-8,-149],[-11,-149],[-11,-154]],
  'Huopalahti, south underpass to the east':[hoplax,17.4,18.11,[.2,-133],[9.6,-133],[9.6,-149],[36.5,-149],[36.5,-150]],
  'Huopalahti, south stairs from tracks 1 and 2 through the hall':[hoplax,22.69,17.59,[16.7,-112],[16.7,-133],[9.2,-133.5],[9.2,-138.5],[9.6,-144],[9.6,-149],[-8,-149]],
  'Huopalahti, south stairs from tracks 3 and 4 through the other doors':[hoplax,22.71,17.7,[.2,-112],[.2,-132.8],[6,-134.2],[12,-134.5],[12,-138.5],[12.7,-143],[12.7,-149]],
  'Huopalahti, along the hall from stairs to stairs':[hoplax,22.71,22.69,[.2,-112],[.2,-132.8],[16.7,-132.8],[16.7,-112]],
  'Huopalahti, tracks 1 and 2 to the southern lift':[hoplax,22.69,22.69,[16.7,-112],[16.7,-117.5],[18.85,-118.2],[18.85,-130.2],[16.1,-132.5]],
  'Huopalahti, tracks 3 and 4 to the southern lift':[hoplax,22.71,22.71,[4.2,-112],[4.2,-132],[.2,-132.5]],
  'Huopalahti, both southern lifts in the hall':[hoplax,17.4,17.4,[.2,-133.5],[16.1,-133.5]],
  'Huopalahti, north stairs from tracks 1 and 2':[hoplax,22.63,17.4,[17.6,112],[17.6,134.7],[-10.5,134.7]],
  'Huopalahti, north stairs from tracks 3 and 4':[hoplax,22.71,19.4,[.5,112],[.5,134.7],[28,134.7],[46,134.7]],
  'Huopalahti, north underpass to Angervotie':[hoplax,17.4,22.1,[17.6,134.7],[-10.5,134.7],[-10.5,151]],
  'Huopalahti, diagonal turn from the tram stop to the uphill path':[hoplax,17.14,19.34,[-43,-10.3],[-50.4,-11.5],[-50.4,-16.8],[-54,-17.3],[-67,-17]],
  'Huopalahti, west street to the tram stop':[hoplax,19.7,17.22,[-45.8,7.6],[-42,4.8],[-39.9,4.8],[-31.9,4.6],[-31,3.8],[-31.1,1.7],[-28.2,.6],[-23.5,-2],[-14.6,-2.1]],
  'Huopalahti, street beside the crossing to tracks 3 and 4':[hoplax,17.13,22.71,[-39,-17.5],[-11.7,-17.5],[.4,-17.5],[.4,-36.8]],
  'Huopalahti, tram crossing to tracks 3 and 4':[hoplax,17.23,22.71,[-11.7,-12],[-11.7,-17.5],[.4,-17.5],[.4,-36.8]],
  'Huopalahti, tram stop to tracks 1 and 2':[hoplax,17.02,22.65,[19,-10],[19,-15.6],[18.82,-37.4]],
  'Huopalahti, across the tram stop and along the wall to the street':[hoplax,17.23,19.7,[-11.7,-12],[-11.7,1.1],[-28,1.1],[-31,1.2],[-31,3.8],[-31.9,4.6],[-39.9,4.8],[-42,4.8],[-45.8,7.6]],
  'Huopalahti, tram platform 11 to the lift to tracks 1 and 2':[hoplax,17.1,17.27,[33,1.2],[33,4.4],[21.2,4.5]],
  'Huopalahti, street in the east to the lift to tracks 1 and 2':[hoplax,17.5,17.27,[41,4.4],[36,3.6],[33,3.6],[21.2,4.5]],
  'Huopalahti, cycle tunnel to Angervotie':[hoplax,17.4,19.48,[20,134.7],[-10.85,134.7],[-10.85,133.1],[-12.6,129.5],[-13.5,118]],
  'Huopalahti, ramp to the northwest':[hoplax,17.4,19.4,[28,134.7],[46,134.7]],
  'Tuomarila, stair to Tuomarilanportti':[halt,17.49,13.58,[3,24],[3,18],[0,16.5],[0,-2],[2.4,-3.5],[2.4,-10],[0,-19],[20,-19],[25.5,-19]],
  'Tikkurila, north underpass to the arcade of Dixi':[dixi,20.4,19.85,[-21.88,129],[-21.88,191.55],[-46.5,191.55],[-46.26,168.42],[-46.26,152]],
  'Tikkurila, south underpass to Dixi':[dixi,19.89,19.85,[-20,-117],[-20,-130.8],[-36.4,-130.8],[-36.4,-118.1],[-36.4,-112]],
  'Tikkurila, south underpass under Dixi and up its stair':[dixi,19.89,18.8,[-20,-117],[-20,-130.8],[-52,-130.8],[-78.3,-129.4],[-79.8,-128.2],[-80,-113.5]],
  'Tikkurila, south underpass to the path west of track 1':[dixi,19.89,18.95,[-20,-117],[-20,-130.8],[-36.3,-130.8],[-36.3,-146]],
  'Tikkurila, platform 6 to the path in the southeast':[dixi,19.9,19.42,[11.3,-110],[11.4,-114.8],[19,-114.8]],
  'Tikkurila, south underpass to platform 6 and the path in the southeast':[dixi,15.15,19.42,[4,-130.8],[13.6,-130.8],[13.6,-114.8],[19,-114.8]],
  'Tikkurila, stair tower from the hall to tracks 2–3':[dixi,31.02,20.2,[-18,6],[-22.9,9],[-22.9,26.4],[-19.3,26.4],[-19.3,17.6],[-21.7,17.6],[-21.7,24],[-20.1,24],[-20.1,9]],
  'Tikkurila, stair tower from the hall to tracks 4–5':[dixi,31.02,20.2,[-8,6],[-4.6,9],[-4.6,26.3],[-1.1,26.3],[-1.1,18.1],[-3.5,18.1],[-3.5,24.9],[-1.8,24.9],[-1.8,9]],
  'Tikkurila, stair tower from the hall to track 6':[dixi,31.02,20.16,[10,-7],[15.4,-9],[15.4,-27.2],[13.6,-27.2],[13.6,-18.8],[15.2,-18.8],[15.2,-26.2],[13.65,-26.2],[13.65,-16.5],[10,-16.5]],
  'Tikkurila, stair tower from the hall to Jokiniemi':[dixi,31.02,19.7,[25,-7],[33.3,-9],[33.3,-27.2],[31.5,-27.2],[31.5,-18.9],[33.4,-18.9],[33.4,-26.3],[31.6,-26.3],[31.6,-15.9],[38,-15.9]],
  'Tikkurila, track 6 along the hall to Jokiniemi':[dixi,20.16,19.7,[10,-16],[17,-16],[21,-16],[31,-15.9]],
  'Tikkurila, up and down the escalators between tracks 2–3 and 4–5':[dixi,20.13,20.13,[-20.8,-40],[-20.8,-9],[-4.5,-9],[-4.5,-40]],
  'Tikkurila, from track 6 through the hall to Ratatie in the north':[dixi,20.25,19.84,[11.2,40.6],[13.8,40.6],[13.8,9],[-22,9],[-22,3.2],[-37,3.2],[-43.3,3.5],[-43.3,35],[-47,35]],
  'Tikkurila, up the escalators from Ratatie in the north to the hall':[dixi,19.84,31.02,[-45,35.6],[-46.7,35],[-46.7,19],[-44,0],[-37,-.7],[-23,-.7],[-23,9]],
  'Tikkurila, from the hall to Ratatie in the southwest':[dixi,31.02,19.58,[-20,3.2],[-37,3.2],[-44,0],[-44,-9],[-48.5,-19.8],[-55.4,-31.5],[-59.7,-36]],
  'Tikkurila, up the escalators from Ratatie in the southwest':[dixi,19.58,25.65,[-59.7,-36],[-58.4,-29.8],[-51.5,-18.4],[-45.6,-11],[-44,0]],
  'Tikkurila, northeast stair to Jokiniemi and track 6':[dixi,31.02,20.25,[25,9],[32.6,9],[32.6,38],[32.6,40.6],[11.2,40.6]],
  'Tikkurila, bridge over the street to Jokiniemi':[dixi,31.02,19.55,[30,-.2],[42.9,-.2],[55.2,-5.8],[62,-5.84]],
  'Tikkurila, hall to the lifts of tracks 2–3 and 4–5':[dixi,31.02,31.02,[-20.7,2.2],[-20.7,8],[-4.7,8],[-4.7,2.4]],
  'Tikkurila, hall to the lifts of track 6':[dixi,31.02,31.02,[13.2,-3.1],[12,-3.1],[12,.4],[13.2,.4]],
  'Tikkurila, tracks 4–5 to the lift':[dixi,20.18,20.18,[-6,-20],[-6,5],[-4.7,5],[-4.7,2.4]],
  'Tikkurila, track 6 to both lifts':[dixi,20.17,20.17,[9.5,-8],[9.5,-3.1],[13.2,-3.1],[12,-3.1],[12,.4],[13.2,.4]],
  'Tikkurila, hall to the lift of Dixi':[dixi,31.02,31.02,[-22,8.6],[-41.3,8.6],[-41.3,15.4]],
  'Tikkurila, track 1 to the lift of Dixi':[dixi,20.21,20.22,[-36.5,20.1],[-41.3,20.1],[-41.3,19.6]],
  'Tikkurila, buses in the north to the lift of Dixi':[dixi,19.8,20.22,[-41.3,27],[-41.3,19.6]],
  'Käpylä, south stair and bridge to the east':[kapyla,26.94,30.9,[-7.5,-122],[-6.2,-147.7],[18,-147.7],[20,-149.2],[22,-151],[29,-156]],
  'Malmi, hall and west stair':[malm,18.25,17.4,[1.9,58],[1.9,92.2],[-2.8,92.2],[-2.8,80.2],[-25,80.2],[-25,93],[-32.6,93],[-32.6,71],[-32.6,68]],
  'Malmi, hall and east stair':[malm,18.25,17.2,[0,59],[0,92.2],[4.9,92.2],[4.9,80.2],[11.3,80.2],[11.3,101]],
  'Malmi, south stair and along the road to the east':[malm,18.46,25.76,[-.6,-58],[-.8,-76],[2.05,-77.5],[2.05,-83],[8,-86],[15,-93.5]],
  'Malmi, south stair and along the road to the west':[malm,18.46,25.2,[-.6,-58],[-.8,-76],[2.05,-77.5],[2.05,-82.5],[-3.4,-80.7],[-18,-72]],
  'Malmi, lift at the bridge to the footway':[malm,26.03,26.04,[-3.7,-122.5],[-3.7,-117.6],[-8,-112]],
  'Oulunkylä, ramp to the west':[oulu,22.45,17.7,[-.2,-56],[-.2,-115],[-33,-115],[-42,-115]],
  'Oulunkylä, ramp to the east':[oulu,22.45,18.7,[-.2,-56],[-.2,-115],[27,-115]],
  'Oulunkylä, passage under the northern end':[oulu,17.85,17.3,[-46,139],[-20,139.3],[17,139.9],[21.6,139.7],[30,139.7]],
  'Pukinmäki, ramp from track 3 to Savelanpolku west':[pukin,15.08,9.5,[-3,-174],[-.5,-181],[-.5,-224],[-27.5,-224]],
  'Pukinmäki, ramp from track 4 to Savelanpolku east':[pukin,15.08,9.5,[2.5,-174],[-.5,-181],[-.5,-224],[12,-224]],
  'Pukinmäki, along Savelanpolku under the ramp':[pukin,9.5,9.5,[-27.5,-224],[12,-224]],
  'Pukinmäki, around the west end of the Kehä I underpass':[pukin,8.35,8.13,[-25,-94],[-27,-94],[-27.1,-90.8]],
  'Pukinmäki, stair to Kehä I':[pukin,16.04,7.45,[1.2,26],[1.2,4.5],[6,2],[14,1]],
  'Tapanila, north ramp and up the western ramp': [moss, 21.6, 19.84, [-.8, 78], [-.8, 86], [-4.5, 150], [-19, 149.5], [-31.2, 148.3], [-33.7, 145.4], [-30.4, 104], [-29.4, 86]],
  'Tapanila, north ramp to the east': [moss, 21.6, 17.5, [-.8, 78], [-.8, 86], [-4.5, 150], [19, 151], [22, 151], [22, 129]],
  'Tapanila, west':[moss,21.73,27.2,[-1.04,-60],[-1.04,-85.3],[-18,-85],[-28,-85.5],[-36,-91],[-45,-94.67]],
  'Tapanila, lift to the street and over the cycle lane':[moss,27.41,27.35,[1.1,-83.5],[.6,-86],[-.4,-90],[-14,-91]],
  'Vehkala, south stair to the street and up the other one':[field,40.7,40.8,[-3.5,-3],[-1.25,-1],[-1.25,20],[-1.25,27],[0,44],[1.35,49],[1.35,69],[3.5,71]],
  'Koivukylä, underpass in the west and up the escalator':[koivu,22.4,27.35,[-50,25.1],[-22.3,25.4],[-1.7,25.8],[-1.7,43],[0,46]],
  'Koivukylä, underpass to the lift':[koivu,22.27,22.27,[-20,25.5],[-1.5,25.5],[-1.5,23.3]],
  'Koivukylä, bridge to the lift':[koivu,33.55,33.55,[30,18.2],[-1.5,18.2],[-1.5,20]],
  'Koivukylä, platform to the lift':[koivu,27.31,27.35,[4.5,10],[4.5,14],[.3,19],[.3,23.2],[-1.5,23.2]],
  'Koivukylä, bridge from the east and down the escalator':[koivu,31.84,27.35,[76.4,18.3],[41.3,18.2],[2.1,18.2],[2.1,43],[.2,46]],
  'Koivukylä, south stair':[koivu,21.99,27.31,[-38.4,-64],[.1,-63],[.1,-61.1],[-.2,-41],[2.5,-37],[2.5,0]],
  'Kivistö, through the lobby to Vantaankoskentie':[vantaankoskentie,48.46,55.75,[4.3,-30],[4.3,-5.8],[0,-5.8],[0,22.2],[12.5,22.2]],
  'Kivistö, along the platform to the lifts of Vantaankoskentie':[vantaankoskentie,48.46,48.46,[-4.3,-7],[-4.3,28.8],[-1.28,28.8]],
  'Kivistö, from the street to the lifts of Vantaankoskentie':[vantaankoskentie,55.7,56,[-11.5,22.2],[0,22.2],[1.28,24.4]],
  'Kivistö, through the lobby to Topaasiaukio':[topaasiaukio,48.46,55.52,[4.3,-30],[4.3,-5.8],[0,-5.8],[0,17.2],[12.5,17.2]],
  'Kivistö, along the platform to the lifts of Topaasiaukio':[topaasiaukio,48.46,48.46,[-4.3,-7],[-4.3,28.0],[-1.28,28.0]],
  'Kivistö, from the street to the lifts of Topaasiaukio':[topaasiaukio,55.47,55.75,[-11.5,17.2],[0,17.2],[1.28,23.6]],
  'Kivistö, through the lobby to Keimolantie':[keimolantie,48.46,55.3,[4.3,-30],[4.3,-5.8],[0,-5.8],[0,17],[8,17]],
  'Kivistö, along the platform to the lifts of Keimolantie':[keimolantie,48.46,48.46,[-4.3,-7],[-4.3,26.2],[-1.28,26.2]],
  'Kivistö, from the street to the lifts of Keimolantie':[keimolantie,55.3,55.3,[-8,17],[0,17],[1.28,21.8]],
  'Rekola, stair from the west':[rekola,24.06,28.3,[-45.6,13.3],[-20.2,13.4],[1.1,13.4],[1.1,34],[4,38],[4,50]],
  'Rekola, ramp from the west':[rekola,23.81,27.9,[-29,13],[1,13.4],[1,-35],[4,-40],[4,-60]],
  'Rekola, under the tracks':[rekola,26.22,23.81,[29.6,13.2],[19.9,12.8],[13.8,13.1],[-20,13.4],[-29,13]]
}

/** Ways that open with the map after 2.12, which digs the west end of an underpass at Tikkurila. */
const later:typeof ways={
  'Tikkurila, north underpass to Ratatie in the west':[dixi,20.4,19.1,[-21.88,129],[-21.88,191.4],[-60,191.4],[-83.5,191.4],[-83.5,201.5]],
  'Tikkurila, north underpass to the ramp in the west':[dixi,15.1,17.4,[-20,191.4],[-51.9,191.4],[-52.1,207]]
}

function world(){
  mockCanvas()
  const paths=read('paths'),rata=createRata(paths,true)
  assert.ok(rata&&levelPaths(paths)&&paths.crossings)
  const crossings=coastCrossings(paths.crossings)
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),{...paths,crossings},section)
  ground.rata=rata
  function open(x:number,z:number){
    const key=Math.floor(x/192)+'_'+Math.floor(z/192)
    if(ground.tiles.has(key)||!existsSync(`${city}/tiles/${key}.rc`))return
    const tile=hydrate(read('tiles/'+key) as Parameters<typeof hydrate>[0])
    // Houses that the map draws over stairs give way, as in the game.
    rata!.inTheWay(tile)
    tile.walls=rata!.openWalls(tile.walls)
    ground.tiles.set(key,tile)
  }
  const west=paths.crossings.some(c=>c.way.startsWith('w462166790-mouth'))
  return {rata,ground,open,west,crossings}
}

test('the city and the station leave the same opening from Savelanpolku to the ramp',{skip},()=>{
  const {rata,crossings}=world(),root=group('Savelanpolku')
  addVallila(root,{crossings:crossings.filter(d=>d.way==='w30707616')},float(0))
  const eye=at(pukin,[-.5,-224])
  rata.update({},eye)
  root.add(rata.group)
  root.updateMatrixWorld(true)
  const toward=new Vector3(pukin.tx,0,pukin.tz)
  for(const r of [-3,-1.7,-.5,.7,2]){
    const {x,z}=at(pukin,[r,-224])
    const hits=new Raycaster(new Vector3(x,11.2,z),toward,0,4).intersectObject(root)
    assert.equal(hits.length>0,Math.abs(r+.5)>1.6,`across ${r} m, ${hits[0]?.object.name}`)
  }
  const {x,z}=at(pukin,[-.5,-219])
  toward.negate()
  for(const height of [11.2,13.4,14.2]){
    const hits=new Raycaster(new Vector3(x,height,z),toward,0,4).intersectObject(root)
    assert.equal(hits.length>0,height>13,`from the ramp at height ${height} m`)
  }
})

test('the underpass roof leaves headroom over the first steps from Kehä I at Pukinmäki',{skip},()=>{
  const {rata}=world()
  rata.update({},at(pukin,[.8,-94]))
  rata.group.updateMatrixWorld(true)
  const up=new Vector3(0,1,0)
  for(const r of [-.1,.8,1.7])for(let i=0;i<15;i++){
    const {x,z}=at(pukin,[r,-94+(i+.5)*11.2/49])
    const step=rata.surface(x,z,8.35+i*7.1/49)
    assert.ok(step&&step.kind==='steps')
    const [hit]=new Raycaster(new Vector3(x,step.y+.5,z),up,0,2.4-.5).intersectObject(rata.group)
    if(hit)assert.fail(`headroom on step ${i+1} at ${r} m across is ${.5+hit.distance} m`)
  }
  for(const spot of [[-1,-92],[.8,-95],[2.5,-92]] as const){
    const {x,z}=at(pukin,[...spot])
    assert.ok(new Raycaster(new Vector3(x,10,z),up,0,2).intersectObject(rata.group).length,'roof beside the flight')
  }
})

test('street lights and retaining walls stay outside the west Vantaa stairs and ramps',{skip},()=>{
  const {rata}=world()
  const south=hydrate(read('tiles/-27_-63')),north=hydrate(read('tiles/-27_-64'))
  // A wall that crosses the top step, and an identical one well below it.
  const span=[-5165.5,-11939.61,33.33,39.2,-5163.85,-11939.42,33.24,39.21]
  const below=[0,span.map((v,i)=>i%4===3?35:v),2]
  south.retaining=[[0,span,2],below]
  north.props=[
    ['light',-5137.5,35.73,-12206.79,1.63,1,'ramp'],
    ['light',-5137.84,37.4,-12190.78,1.73,1,'upper ramp'],
    ['light',-5137.5,40,-12206.79,1.63,1,'above'],
    ['light',-5141,35.73,-12206.79,1.63,1,'beside']]
  for(const tile of [south,north]){
    rata.inTheWay(tile)
    rata.fitGround(tile)
  }
  assert.deepEqual(south.retaining,[below])
  assert.deepEqual(north.props.map(p=>p[6]),['above','beside'])
})

test('the ground clears both Huopalahti tram stair feet and stays under the tracks between them',{skip},()=>{
  const {rata}=world()
  const tile=hydrate(read('tiles/-16_-29'))
  rata.inTheWay(tile)
  const {removed}=rata.fitGround(tile)
  for(const [across,foot] of [[.4,-18.1],[19,-16.6]])for(const side of [-1,0,1]){
    for(let s=foot;s>=-30;s-=.25){
      const {x,z}=at(hoplax,[across+side,s])
      assert.ok(removed(x,z),`bank on stair at ${across+side}, ${s}`)
    }
  }
  for(let s=-20;s>=-30;s--){
    const {x,z}=at(hoplax,[7,s])
    assert.equal(removed(x,z),false)
  }
})

test('every way at the stations with many ways in is open',{skip},t=>{
  const {rata,ground,open,west}=world(),faults:string[]=[]
  for(const [name,[frame,from,to,...spots]] of Object.entries({...ways,...west?later:{}}))for(const back of [false,true]){
    for(const s of spots){const {x,z}=at(frame,s);for(const d of [-20,20]){open(x+d,z);open(x,z+d)}}
    const route=back?spots.toReversed():spots,p={...at(frame,route[0]),y:back?to:from}
    for(const spot of route.slice(1)){
      const q=at(frame,spot),dx=q.x-p.x,dz=q.z-p.z,n=Math.ceil(Math.hypot(dx,dz)/.1)
      for(let i=0;i<n;i++)if(!ground.move(p,dx/n,dz/n)){faults.push(`${name}${back?', back':''} stops before ${spot} at ${p.y.toFixed(2)}`);break}
    }
    if(Math.abs(p.y-(back?from:to))>.25)faults.push(`${name} ends at ${p.y}`)
  }
  assert.deepEqual(faults,[])
  // From the platforms a step in any direction stays on paving, on a stair, or stops.
  for(const [frame,starts,low,high,ends] of [
    [hill,[[-4,30,25.6],[4,30,25.6]],24.5,26.1,[-125,60]],
    [field,[[-4,10,40.7],[4,60,40.7]],40.2,41.2,[-20,90]]
  ] as [Frame,[number,number,number][],number,number,[number,number]][]){
    const seen=new Set<string>(),queue=starts
    while(queue.length){
      const [r,s,y]=queue.pop()!
      for(const [u,v] of [[.25,0],[-.25,0],[0,.25],[0,-.25]]){
        const a:Spot=[r+u,s+v],key=a.join()
        // A stair passes above the platform, and here only the platform counts.
        if(seen.has(key)||Math.abs(a[0])>5||a[1]<ends[0]||a[1]>ends[1])continue
        const p={...at(frame,[r,s]),y},q=at(frame,a)
        if(!ground.move(p,q.x-p.x,q.z-p.z)||p.y>high||p.y<low)continue
        seen.add(key)
        queue.push([...a,p.y])
        const hit=rata.surface(p.x,p.z,p.y)
        assert.ok(hit&&Math.abs(hit.y-p.y)<.05,`No floor at ${a}`)
      }
    }
    assert.ok(seen.size>8000,'The walk covers the platform')
    t.diagnostic(seen.size+' places')
  }
})

test('Tikkurila, the two east paths to track 6 and the lift to the hall',{skip},()=>{
  const {ground,open,rata}=world()
  // Walk the mapped turns of w1423819165, including the edge of the platform roof.
  const path:Spot[]=[[5483.34,-13653.99],[5493.95,-13655.7],[5501.97,-13656.29],[5510.59,-13655.25]]
  const platform:Spot=[5495.88,-13708.86],car:Spot=[5499.78,-13708.02]
  for(const [x,z] of [...path,platform,car])open(x,z)
  function walk(p:Position,[x,z]:Spot){
    const dx=x-p.x,dz=z-p.z,n=Math.ceil(Math.hypot(dx,dz)/.08)
    for(let i=0;i<n;i++)assert.ok(ground.move(p,dx/n,dz/n),'Blocked at '+p.x+', '+p.z)
    assert.ok(Math.hypot(p.x-x,p.z-z)<.1)
  }
  const p={x:path[0][0],z:path[0][1],y:20.05}
  for(const point of path.slice(1))walk(p,point)
  assert.ok(Math.abs(p.y-19.56)<.15)
  for(const point of path.toReversed().slice(1))walk(p,point)
  assert.ok(Math.abs(p.y-20.05)<.15)

  // w1362782177 ends inside the southern lift. Call it from the door first.
  Object.assign(p,{x:platform[0],z:platform[1],y:20.19})
  function operate(){
    assert.ok(rata.lift(p,true)?.handled)
    for(let i=0;i<8*60;i++)rata.advanceStreetLifts(p,1/60)
  }
  walk(p,[5498.3,-13708.34])
  operate()
  for(const height of [31.02,20.19]){
    walk(p,car)
    operate()
    assert.ok(Math.abs(p.y-height)<.05)
    walk(p,platform)
    assert.ok(Math.abs(p.y-height)<.1)
  }
})

test('nothing stands in the halls between the escalators at Lentoasema and Aviapolis',{skip},()=>{
  const {ground,open}=world(),faults:string[]=[]
  for(const {name,platform,hall,flights:[flight]} of deep)for(const back of [false,true]){
    const spots=[end(platform,0,2.4),...hall.slice(1,-1),xyz(flight,0,0,-3.6)],route=back?spots.toReversed():spots
    for(const [x,,z] of route)open(x,z)
    const [x,y,z]=route[0],p={x,y,z}
    for(const [u,,v] of route.slice(1)){
      const dx=u-p.x,dz=v-p.z,n=Math.ceil(Math.hypot(dx,dz)/.1)
      for(let i=0;i<n;i++)if(!ground.move(p,dx/n,dz/n)){faults.push(`${name}${back?', back':''} stops at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);break}
    }
  }
  assert.deepEqual(faults,[])
})

test('at Tuomarila the fence and the stair house stop people',{skip},()=>{
  const {ground,open}=world()
  const stops=(from:Position,to:Position)=>{
    for(const d of [-20,0,20]){open(from.x+d,from.z);open(from.x,from.z+d)}
    const p={...from},n=Math.ceil(Math.hypot(to.x-p.x,to.z-p.z)/.1),dx=(to.x-p.x)/n,dz=(to.z-p.z)/n
    for(let i=0;i<n;i++)if(!ground.move(p,dx,dz))return Math.hypot(p.x-to.x,p.z-to.z)
  }
  // The fence at the eastern end of the platform, from the platform.
  for(const k of [.1,.3,.5,.62]){
    const x=-14573.13+.38*k,z=-4061.04-10.1*k,y=18.73-.46*k,left=stops({x:x-1.5,y,z},{x:x+1,y,z})
    assert.ok(left!==undefined&&left>1.15,`fence at ${k}: ${left}`)
  }
  for(const side of [-1,1])for(const s of [6,9,12]){
    const from={...at(halt,[side*3,s]),y:17.6},left=stops(from,{...at(halt,[side*1.2,s]),y:17.6})
    assert.ok(left!==undefined&&left>.45,`stair house at ${s}: ${left}`)
  }
})

test('the bridge railing leaves the Malmin asematie lift landing open',{skip},()=>{
  // The station floor covers the bridge in ground.surface. Check the visible rails themselves.
  const paths=read('paths')
  assert.ok(levelPaths(paths)&&paths.crossings)
  const bridge=coastCrossings(paths.crossings).find(d=>d.way==='w34939390/3')
  assert.ok(bridge)
  const {x,z}=at(malm,[-3.7,-119.5])
  const rails=bridge.rim.filter(p=>p[3])
  assert.ok(rails.length)
  for(const [i,a] of bridge.rim.entries()){
    if(!a[3])continue
    const b=bridge.rim[i+1],u=b[0]-a[0],v=b[2]-a[2]
    const t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[2])*v)/(u*u+v*v||1)))
    assert.ok(Math.hypot(a[0]+t*u-x,a[2]+t*v-z)>1.1)
  }
})

test('every named entrance can be walked, and its sign stands beside the way',{skip},()=>{
  const {rata,ground,open}=world(),faults:string[]=[]
  for(const {name,ways} of entrances)for(const {at:[x,y,z],out:[u,v],sign} of ways){
    for(const d of [-20,0,20]){open(x+d,z);open(x,z+d)}
    const p={x,y,z}
    for(let i=0;i<20;i++)if(!ground.move(p,u*.1,v*.1)){faults.push(`${name} ${x} ${z} stops after ${i/10} m`);break}
    if(rata.keepPlant([x+u*3,y,z+v*3,2]))faults.push(`${name} ${x} ${z}: plants in the way`)
    if(!sign)continue
    const beside=Math.abs((sign[0]-x)*v-(sign[2]-z)*u)
    if(beside<2.4)faults.push(`${name} ${x}: the sign stands in the way`)
    const foot=ground.surface(sign[0],sign[2],sign[1]+.3)
    if(!foot||foot.blocked||Math.abs(foot.y-sign[1])>.35)faults.push(`${name} ${x}: the sign stands at ${sign[1]} and the ground at ${foot?.y}`)
    if(foot?.kind.startsWith('track'))faults.push(`${name} ${x}: the sign stands on a track`)
  }
  assert.deepEqual(faults,[])
})

test('entrance signs leave room for trains on every commuter route',{skip},()=>{
  mockCanvas()
  const {routes,rata}=read('paths') as {
    routes:Record<string,{vehicle:string,points?:Point[]}>
    rata:{islands:{points:Point[]}[]}
  }
  const mesh=new Batch(),signs=new Obstacles(),faults:string[]=[]
  entranceSigns(rata.islands,mesh,group('entrance signs'))
  assert.ok(mesh.i.length,'no entrance signs')
  // Paving can hide a track at the foot of a post. Test the actual posts and boards against trains.
  signs.add('entrance',mesh.i.flatMap(i=>mesh.p.slice(i*3,i*3+3)))
  for(const [key,{vehicle,points}] of Object.entries(routes))if(vehicle==='sm5'&&points)
    for(const {from,at} of clearance(points,signs,()=>-Infinity))faults.push(`${key} at ${from} m near ${at}`)
  assert.deepEqual(faults,[])
})

// Metres on foot from an entrance, further than any closed yard or pit beside a station.
const AWAY=40
test('every entrance leads out into the city',{skip},()=>{
  const {ground,open}=world(),faults:string[]=[]
  const exits=entrances.flatMap(({name,ways})=>ways.map(({at:[x,y,z],out:[u,v]})=>({name,x,y,z,u,v})))
  for(const [r,y,s,towards] of [[-17,18.05,-14.6,-1],[16,18.4,-14.6,1],[-2.6,35.05,2.3,-1],[10,33.85,-109,1],[13,33.7,155.5,1]] as const)
    exits.push({name:'Ilmala '+r,y,...at(hill,[r,s]),u:-hill.tz*towards,v:hill.tx*towards})
  exits.push({name:'Ilmala ramp',y:23.88,...at(hill,[-32.3,58.6]),u:-hill.tx,v:-hill.tz})
  for(const {name,x,y,z,u,v} of exits){
    const seen=new Set(['0,0']),queue:[number,number,number][]=[[0,0,y]],blocks=new Set<string>()
    let best=0
    for(let n=0;n<queue.length&&best<AWAY;n++){
      const [i,k,h]=queue[n],a=x+u+i,b=z+v+k,block=Math.floor(a/40)+','+Math.floor(b/40)
      best=Math.max(best,Math.hypot(i,k))
      if(!blocks.has(block)){
        blocks.add(block)
        for(const d of [-50,0,50])for(const e of [-50,0,50])open(a+d,b+e)
      }
      for(const [d,e] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const spot=(i+d)+','+(k+e),out=(i+d)*u+(k+e)*v
        // Back into the station does not count.
        if(seen.has(spot)||out<-.6&&out>-12&&Math.abs((i+d)*v-(k+e)*u)<4)continue
        const p={x:a,y:h,z:b}
        if(!ground.move(p,d,e))continue
        seen.add(spot)
        queue.push([i+d,k+e,p.y])
      }
    }
    if(best<AWAY)faults.push(`${name} ${x.toFixed(1)} ${z.toFixed(1)}: ${best.toFixed(0)} m, ${queue.length} places`)
  }
  assert.deepEqual(faults,[])
})

test('no wall of the bank stands across a way in',{skip},()=>{
  const {rata}=world(),faults:string[]=[]
  for(const {name,ways} of entrances)for(const {at:[x,y,z],out:[u,v]} of ways){
    for(const key of new Set([-15,15].flatMap(a=>[-15,15].map(b=>Math.floor((x+a)/192)+'_'+Math.floor((z+b)/192))))){
      if(!existsSync(`${city}/tiles/${key}.rc`))continue
      const {retaining=[]}=read('tiles/'+key) as {retaining?:[number,number[],number][]}
      const tile={key,buildings:[],retaining}
      rata.inTheWay(tile)
      for(const [,p] of tile.retaining)for(let i=0;i+4<p.length;i+=4)for(let t=0;t<=1;t+=.05){
        const [a,b,foot,top]=[0,1,2,3].map(k=>p[i+k]+(p[i+4+k]-p[i+k])*t),s=(a-x)*u+(b-z)*v,r=(a-x)*v-(b-z)*u
        if(s<0&&s>-13&&Math.abs(r)<2&&foot<y+1.8&&top>y+.5){faults.push(`${name} ${x}: a wall ${(-s).toFixed(1)} m inside`);t=2;i=p.length}
      }
    }
  }
  assert.deepEqual(faults,[])
})

test('main line stair walls and roof posts stop walkers only where they stand',{skip},()=>{
  const {ground,open}=world(),sand:Frame={x:5742,z:-14905,tx:.224,tz:-Math.sqrt(1-.224**2)}
  function walk(frame:Frame,y:number,from:Spot,to:Spot){
    const p={...at(frame,from),y},q=at(frame,to)
    open(p.x,p.z);open(q.x,q.z)
    return ground.move(p,q.x-p.x,q.z-p.z)
  }
  const through:string[]=[]
  function solid(name:string,frame:Frame,y:number,from:Spot,to:Spot){
    if(walk(frame,y,from,to))through.push(name)
  }
  solid('Tikkurila stair foot',dixi,15.15,[-4.5,-129.55],[-3.4,-129.55])
  assert.ok(walk(dixi,15.15,[-4.5,-130.8],[-3.4,-130.8]))
  solid('Tikkurila ramp parapet',dixi,20.36,[-23.99,132],[-22.97,132])
  assert.ok(walk(dixi,20.4,[-21.88,129],[-21.88,134]))
  solid('Puistola shelter rail',park,17.75,[-28.15,7.8],[-27.15,7.8])
  solid('Puistola shelter post',park,17.75,[-28.15,9.9],[-27.15,9.9])
  assert.ok(walk(park,17.75,[-28.15,10.2],[-27.15,10.2]))
  solid('Hiekkaharju stair head',sand,25.98,[-3.46,-98.92],[-2.34,-98.92])
  assert.ok(walk(sand,25.98,[-3.46,-97.9],[-2.34,-97.9]))
  solid('Hiekkaharju underpass',sand,19.74,[1.05,-123.1],[.15,-121.86])
  assert.ok(walk(sand,19.74,[-1.3,-123.1],[-1.3,-121.86]))
  solid('Savelanpolku opposite the ramp',pukin,9.54,[-.5,-226],[-.5,-226.45])
  for(const r of [-4,3])solid('Savelanpolku beside the ramp',pukin,9.54,[r,-222],[r,-221.55])
  assert.ok(walk(pukin,9.54,[-.5,-222],[-.5,-221.55]))
  solid('Hiekkaharju platform canopy',sand,25.7,[-3.475,-141.6],[-3.475,-140.4])
  solid('Tapanila east canopy',moss,17.4,[24.125,134.4],[24.125,135.6])
  assert.ok(walk(moss,17.42,[22,134.4],[22,135.6]))
  assert.deepEqual(through,[])
})

test('Koivukylä bridge columns stop a walker at the posts but leave space beside them',{skip},()=>{
  const {rata}=world()
  function blocked(r:number,s:number){
    const {x,z}=at(koivu,[r,s]),hit=rata.surface(x,z,27.33)
    assert.ok(hit,`no floor at ${r}, ${s}`)
    return hit.blocked
  }
  for(const s of [16.6,19.8]){
    assert.equal(blocked(-3.05,s),true)
    assert.equal(blocked(5.2,s),true)
    assert.equal(blocked(-3.05-.46,s-.46),false)
  }
})
