import assert from 'node:assert/strict'
import test from 'node:test'
import {Vector3} from 'three'
import {Ground} from '../web/core/spatial.js'
import {flightCuts} from '../web/metro/escalator/passage-cut.js'
import {escalatorHeight} from '../web/metro/escalator/index.js'
import {westHall} from '../web/metro/niittykumpu/room.js'
import {createStations} from '../web/metro/stations/index.js'
import {centralBankCuts,createMappedCentralBank} from '../web/metro/central/mapped-bank.js'
import {createRuoholahtiStreet} from '../web/metro/west/ruoholahti-street.js'
import type {Station} from '../web/metro/stations/frame.js'
import {blankCanvas,openings} from './metro-sealed.mjs'

const landing:[number,number,number]=[-1692.751,-22,741.534]
const ruoholahti:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',
  entrances:[{id:'n2399857026',label:'A',x:-1769,z:746,y:3.73,landing}],
  platform:[[-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086]]}
const rautatientori:Station={id:'1000103',fi:'Rautatientori',sv:'Järnvägstorget',
  entrances:[{id:'n189437356',label:'A',x:-317,z:-93,y:4.14,landing:[-342.898,-22,-58.118]}],
  platform:[[-391.8002,-22,-41.3521],[-267.9284,-22,-46.9889],[-268.7324,-22,-73.3304],[-392.6203,-22,-68.0605]]}

test('Ruoholahti closes above the lift lobby, beside the round glass and around the escalator mouth',()=>{
  const restore=blankCanvas()
  try{
    const {doors:[door]}=createRuoholahtiStreet('high',ruoholahti,true)
    const cuts=[...door.stationRoomCut?[door.stationRoomCut()]:[],...door.additionalStationRoomCuts?.()??[]]
    const hall=createStations([ruoholahti],'high',false,[ruoholahti],new Map([[ruoholahti.id,cuts]]))
    try{
      const open=openings([hall.group,door.group],[
        {eye:[-1745.68,-20.35,759.63],low:20},
        {eye:[-1736.68,-20.35,758.63],low:20},
        {eye:[-1690.68,-20.35,744.63]},
        {eye:[-1687.68,-20.35,740.63]},
        {eye:[-1666.68,-20.35,751.63]},
        {eye:[-1669.68,-20.35,746.63]},
      ],cuts)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
    }finally{hall.dispose();door.dispose()}
  }finally{restore()}
})

test('Niittykumpu keeps its platform ceiling above and beside both lower escalators',()=>{
  const restore=blankCanvas()
  try{
    const station:Station={id:'2000105',fi:'Niittykumpu',sv:'Ängskulla',entrances:[],
      platform:[[-10188.4115,-25,-39.9004],[-10118.8457,-25,-97.0021],[-10127.94,-25,-108.3821],[-10197.4968,-25,-51.2694]]}
    const room=westHall([station],'high',new Ground({cells:[],sea:0,materials:[]},{bridges:[],platforms:[]}))
    const hall=createStations([station],'high',false,[station],new Map([[station.id,room.openings]]))
    try{
      // The low view past the platform's end shows the running tunnel, which is drawn separately.
      const open=openings([hall.group,room.group],[
        {eye:[-10176.51,-23.35,-52.52]},
        {eye:[-10182.84,-23.35,-61.75]},
        {eye:[-10185.51,-23.35,-59.52],low:16},
        {eye:[-10182.51,-23.35,-60.52]},
        {eye:[-10190.31,-18.1,-51.32]},
        {eye:[-10198.31,-18.1,-66.12]},
      ],room.openings)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
    }finally{hall.dispose();room.dispose()}
  }finally{restore()}
})

test('Rautatientori keeps its ceiling over the foot of the escalators and closes the granite joints',()=>{
  const restore=blankCanvas()
  try{
    const bank=createMappedCentralBank('high',true,new Set(['A','B'] as const),true)
    const cuts=centralBankCuts(true)
    const hall=createStations([rautatientori],'high',false,[rautatientori],new Map([[rautatientori.id,cuts]]))
    try{
      const open=openings([hall.group,bank.group],[
        {eye:[-343.74,-20.35,-60.06]},
        {eye:[-346.74,-20.35,-55.06]},
        {eye:[-346.74,-20.35,-62.06]},
      ],cuts)
      assert.deepEqual(open.map(o=>[...o.eye,o.turn,o.lift].join()),[])
    }finally{hall.dispose();bank.dispose()}
  }finally{restore()}
})

test('An escalator tunnel cuts a ceiling only where it passes through',()=>{
  const run=20,rise=9,foot:[number,number,number]=[100,-30,50],uphill:[number,number]=[.6,.8]
  const cuts=flightCuts({foot,uphill,run,rise,half:2.8,below:.2,above:3.8})
  const cut=(d:number,h:number,side=0)=>{
    const p=new Vector3(foot[0]+.6*d-.8*side,foot[1]+h,foot[2]+.8*d+.6*side)
    return cuts.some(planes=>planes.every(plane=>plane.distanceToPoint(p)<0))
  }
  for(let d=.1;d<run;d+=.37){
    const y=escalatorHeight(d,run,rise)
    for(const h of [0,1.8,3.6])assert.ok(cut(d,y+h),`${d} ${h}`)
    for(const h of [-.4,4])assert.ok(!cut(d,y+h),`${d} ${h}`)
    assert.ok(!cut(d,y+1,2.85)&&!cut(d,y+1,-2.85))
  }
  assert.ok(!cut(-.1,1)&&!cut(run+.1,rise+1))
})
