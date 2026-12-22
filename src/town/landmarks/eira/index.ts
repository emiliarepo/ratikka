import {ShapeUtils,Vector2} from 'three'
import {group as makeGroup,paint,porcelain} from '../../../render/mesh.js'
import {occupied,type WallTile,type Polygon} from '../../buildings/walls.js'
import {at,Workshop,type Plan,type Face,plaster,honey,granite,limestone,iron,zinc} from './craft.js'
import {cone,roofs} from './roof.js'
import {barriers,bridge,eastPorch,entrance,gallery,garden} from './street.js'

export const replacedIds=['b744793']

// Local EPSG:3879 offsets in metres, clockwise as seen from below.
// Curved registry edges are resampled at the column and window rhythm.
const west:Plan[]=[
  [-251.933,1330.127],[-249.389,1340.264],[-246.139,1339.491],
  [-244.62,1346.298],[-244.95,1346.363],[-243.834,1350.689],[-243.594,1350.599],
  [-242.203,1356.537],[-243.138,1357.605],[-243.366,1358.58],[-243.138,1359.698],
  [-241.951,1360.906],[-241.095,1364.357],[-230.705,1361.884]
]
const yard:Plan[]=[
  west[13],[-231.785,1357.1],[-230.438,1354.793],[-227.596,1354.192],[-229.008,1348.161],
  [-230.05,1343.965],[-230.813,1343.063],[-231.879,1342.555],[-233.061,1342.529],
  [-234.087,1342.95],[-234.982,1339.579],[-236.421,1339.961],[-237.035,1337.282],
  [-232.825,1336.314],[-232.235,1337.518],[-231.204,1338.151],[-230.262,1338.223],
  [-229.043,1337.666],[-228.608,1337.146],[-228.314,1336.389],[-223.705,1335.897],
  [-220.31,1335.18],[-221.879,1328.114]
]
const north:Plan[]=[
  yard[22],[-224.163,1328.546],[-224.512,1324.991],[-234.136,1325.617],
  [-234.29,1325.066],[-234.778,1324.257],[-235.712,1323.93],[-236.582,1324.124],
  [-237.367,1324.614],[-237.834,1325.901],[-237.662,1326.578],[-248.897,1327.658],
  [-248.812,1329.309],west[0]
]

function grille(f:Face,u:number,y:number){
  f.box(u,1.19,y-.04,y+.81,.04,.09,zinc)
  f.panel(u,1.06,y,y+.73,.105,0x293133)
  for(let i=-3;i<=3;i++)f.panel(u+i*.143,.025,y,y+.73,.117,0x656060)
  f.panel(u,1.13,y+.45,y+.49,.122,granite)
  f.box(u,1.33,y+.78,y+.89,.07,.155,granite)
}

function streetFront(w:Workshop){
  const walls=(ring:Plan[])=>ring.slice(1).map((b,i)=>w.face(ring[i],b))
  const n=walls(north),v=walls(west),y=walls(yard)
  for(const [i,f] of n.entries())f.wall(i>=3&&i<=9?17.87:18.74)
  for(const [i,f] of v.entries())f.wall(18.74,i>1?10.83:11.6)
  for(const [i,f] of y.entries()){
    if(i===21)continue // bridge abutment
    f.wall(18.74,11.3,i%3?plaster:0xd9ac68,false)
    const count=Math.floor(f.length/2.1)
    for(let k=0;k<count;k++)for(const h of [11.81,15.46])f.window((k+.5)*f.length/count,h,1.08,1.45,2,false)
  }
  // Close the attic over the small returns where a straight eave cuts
  // across a bowed or stepped wall. Keep the two bay caps above the deck.
  const contour=groundPlan[0].map(([x,z])=>new Vector2(x,z))
  for(const [a,b,c] of ShapeUtils.triangulateShape(contour,[])){
    w.tri(at(groundPlan[0][a],18.68),at(groundPlan[0][b],18.68),at(groundPlan[0][c],18.68),zinc)
  }
  for(const [ring,start,end,x,z,top] of [
    [west,7,11,-240.47,1358.56,20.54],
    [yard,5,9,-232.49,1345.11,21.64]
  ] as const){
    for(let i:number=start;i<=end;i++){
      const a=at(ring[i],18.74),b=at(ring[i===end?start:i+1],18.74)
      w.tri(a,b,[x,top,z],0x814334)
      w.stone.beam(a,b,.115,.115,zinc)
    }
  }
  bridge(w)
  n[0].window(1.11,14.55,1.39,1.73)
  n[0].panel(1.15,1.24,10.07,11.12,.08,iron)
  eastPorch(n[1])
  const rose=n[2]
  rose.round(rose.length/2,19.86,1.11)
  for(const x of [3.15,5.08,7.01])rose.window(x,15.49,1.04,1.64)
  rose.arch(5.58,11.66,3.38,2.95)
  rose.window(1.43,11.66,1.55,1.97)
  for(const x of [1.32,3.81,5.96,8.35])grille(rose,x,10.09)
  for(const i of [4,5,6,7,8]){
    const f=n[i]
    f.window(f.length/2,15.59,f.length*.68,1.75,1,false)
    if(i===6||i===8)f.window(f.length/2,11.73,f.length*.7,1.34,1,false)
  }
  cone(w,-235.97,1325.72,2.29,17.83,21.64)
  const front=n[10]
  front.arch(1.73,11.66,2.41,2.65)
  front.window(4.64,11.79,1.79,1.83)
  front.window(8.81,11.76,2.38,1.86,3)
  front.window(1.25,15.49,.89,1.64)
  front.window(3.08,15.49,1.67,1.64,3)
  gallery(front,7.87,4.27,14.83,18.05,1.07,4)
  n[12].window(1.38,15.52,1.91,1.62,3)
  n[12].window(1.38,11.78,1.91,1.71,3)
  for(const x of [1.94,4.11,6.28,8.45])v[0].window(x,15.39,1.25,1.57)
  for(const x of [3.17,7.26]){
    v[0].arch(x,11.67,2.56,2.15)
    grille(v[0],x,9.49)
  }
  for(const h of [11.61,15.27])v[1].window(1.74,h,1.29,1.63)
  v[2].arch(1.14,10.87,1.75,2.44)
  for(const x of [2.83,3.98,5.13,6.28])v[2].round(x,12.58,.34,false)
  gallery(v[2],3.24,4.14,14.96,17.48,.61,4)
  v[2].window(6.11,15.67,.66,1.08)
  entrance(v[4])
  for(const x of [1.07,3.04,5.02]){
    v[6].arch(x,10.87,1.46,2.32,true)
    v[6].window(x,14.54,1.07,1.52)
  }
  for(const i of [7,8,9,10,11]){
    const f=v[i]
    f.window(f.length/2,15.34,f.length*.64,1.4,1,false)
    if(i%2)f.window(f.length/2,11.18,f.length*.64,1.79,1,false)
  }
  gallery(v[11],1.87,3.26,14.29,17.09,.29,3)
  const south=v[12]
  south.round(5.36,19.86,1.06)
  for(const x of [2.29,5.36,8.43])south.window(x,14.49,1.06,1.64)
  south.window(5.36,10.97,1.32,2.17)
  south.box(1.23,.54,8.53,14.22,.04,.45,limestone)
  for(const f of [v[2],v[6],n[10],n[1]]){
    const x=f===v[2]?f.length-.061:f.length-.16
    f.bar(f.p(x,9.39,.17),f.p(x,18.41,.17),.103,zinc)
    f.bar(f.p(x,18.41,.17),f.p(x,18.73,.42),.135,zinc)
  }
  roofs(w,w.face(north[3],north[11]),w.face(west[2],west[7]))
  tower(w)
  garden(w)
}

function tower(w:Workshop){
  const x=-230.34,z=1336.19
  const p=(n:number,r:number):Plan=>[x+Math.sin(n*Math.PI/8)*r,z+Math.cos(n*Math.PI/8)*r]
  for(let i=0;i<16;i++){
    const f=w.face(p(i,2.32),p(i+1,2.32))
    f.panel(f.length/2,f.length,17.72,24.57,0,i%3?honey:plaster)
    f.finish(23.03,23.18,.08,granite)
    f.finish(24.37,24.57,.14,iron)
    if(i%2===0)f.window(f.length/2,23.31,.45,.83,1,false)
  }
  for(const i of [13,15,17]){
    const f=w.face(yard[i],yard[i+1])
    for(const h of [12,15.46])f.window(f.length/2,.01+h,f.length*.59,1.52,1,false)
  }
  cone(w,x,z,2.55,24.57,28.11,true)
}

// LoD2 bridges the alley at ground level. The renderer's actual ground plan
// omits that span. Check the same abutment in compiler/eira.py and QA.
export const groundPlan:Polygon=[([...west,...yard.slice(1),...north.slice(1,-1)]).map(([x,z])=>[x,z])]
const obstacles:WallTile={walls:barriers.map(([a,b])=>['Eira',[[[...a],[...b]]]])}
export function blocks(x:number,z:number){
  return x>=-254&&x<=-237&&z>=1323&&z<=1366&&occupied(obstacles,x,z)
}

export function createEira(){
  const group=makeGroup('Eiran sairaala · Laivurinkatu 29'),w=new Workshop()
  streetFront(w)
  const stone=paint(),glass=porcelain(),rooms=porcelain(),lamps=paint()
  w.stone.add(group,stone,'Sonck · rappaus, graniitti ja tiili',true)
  w.glass.add(group,glass,'Ikkunat')
  w.rooms.add(group,rooms,'Osastot')
  w.lamps.add(group,lamps,'Sisäänkäynti')
  rooms.emissive.setHex(0xffbf73)
  lamps.emissive.setHex(0xffd797)
  function update(night:number){
    const n=Math.max(0,Math.min(1,night))
    rooms.emissiveIntensity=.69*n
    lamps.emissiveIntensity=.12+1.6*n
  }
  update(0)
  function dispose(){
    group.removeFromParent()
    group.userData.dispose()
    for(const m of [stone,glass,rooms,lamps])m.dispose()
  }
  return {group,update,dispose,blocks}
}
