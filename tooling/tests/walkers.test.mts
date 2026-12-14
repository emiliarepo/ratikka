import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Ground} from '../web/core/spatial.js'
import {createWalkers} from '../web/walkers/index.js'

test('walker identity, yielding, density and clock resets match the original simulation',()=>{
  const bundle:Parameters<typeof createWalkers>[0]={version:1,loops:[
    {hot:true,points:[[0,0,31,0,1,1],[63,0,32],[63,66,33],[0,66,34]]},
    {hot:false,points:[[7,-13,41],[7,84,42],[19,84,43],[19,-13,44]]}
  ]}
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:Math.abs(z)*.013,z,blocked:x>58&&z>13,kind:'walk',tile:'fixture'})
  const hash=createHash('sha256')
  const walkers=createWalkers(bundle,ground,{}, {platforms:[]})
  try {
    let count=0
    for(const start of [28800,28805,3600,28800]){
      for(let i=0;i<60;i++){
        const focus={x:22+i*.2,y:0,z:13},forward=i%2?{x:1,z:0}:undefined
        const cars=i>=8&&i<19?[{x:16+i*.9,y:0,z:1,yaw:-Math.PI/2,speed:14,kind:'car'}]:[]
        const walker=i<38?{x:12+i*.2,y:0,z:14}:null
        const people=walkers.update({clock:start+i/30,focus,cars,walker,forward,limit:8})
        assert.ok(people.length<=8)
        count+=people.length
        hash.update(JSON.stringify(people))
      }
    }
    assert.ok(count>400)
    assert.equal(hash.digest('hex'),'c3665cb3223844b1ec91bf651664b67b6bc18c7735bb02a323626f3f9d753c8b')
  } finally {walkers.dispose()}
})
