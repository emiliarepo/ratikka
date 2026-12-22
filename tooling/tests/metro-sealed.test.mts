import assert from 'node:assert/strict'
import test from 'node:test'
import {createStations} from '../web/metro/stations/index.js'
import {createRuoholahtiStreet} from '../web/metro/west/ruoholahti-street.js'
import type {Station} from '../web/metro/stations/frame.js'
import {blankCanvas,openings} from './metro-sealed.mjs'

const landing:[number,number,number]=[-1692.751,-22,741.534]
const ruoholahti:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',
  entrances:[{id:'n2399857026',label:'A',x:-1769,z:746,y:3.73,landing}],
  platform:[[-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086]]}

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
