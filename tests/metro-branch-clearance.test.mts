import {test} from 'node:test'
import assert from 'node:assert/strict'
import {branchClearance} from '../web/stations/metro/mellunmaki/clearance.js'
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
