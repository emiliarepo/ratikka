import test from 'node:test'
import assert from 'node:assert/strict'
import {printSm5} from '../web/vehicles/commuter/finish.js'
import {printSm4} from '../web/vehicles/commuter/sm4-print.js'
import {printSm7} from '../web/vehicles/commuter/sm7-print.js'

test('the train signs are written in letters that every plain font has',()=>{
  // For any other sign the browser searches its fonts while the picture waits.
  for(const print of [printSm4,printSm5,printSm7]){
    const written:string[]=[]
    const c=new Proxy({},{get:(_,key)=>key==='fillText'?(s:string)=>{written.push(s)}:()=>({addColorStop(){}}),set:()=>true})
    print(c as CanvasRenderingContext2D,'K','Kerava',7)
    assert.ok(written.length>1)
    for(const s of written)assert.match(s,/^[\u0020-\u00ff]+$/,print.name)
  }
})
