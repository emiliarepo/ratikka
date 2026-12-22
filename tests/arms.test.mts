import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {reachArm} from '../web/life/people/arms.js'
import {transform} from '../web/life/people/kit.js'

test('a palm meets its point and the elbow stays joined',()=>{
  for(const size of [.93,1.08])for(const side of [-1,1])for(const at of [[.1,1.3,-.3],[-.2,1,-.35],[.5*side,1.5,-.1],[side*.7,1.4,0]] as const){
    const base=transform(null,40,3,-7,0,1.1,0,size,size,size),torso=transform(base,0,.96,0,-.1,0,0)
    const upper=new Matrix4(),fore=new Matrix4(),v=()=>new Vector3()
    reachArm(base,torso,side,at,size,1,upper,fore)
    const elbow=v().set(0,-.31,0).applyMatrix4(upper),palm=v().set(0,-.318,0).applyMatrix4(fore)
    const goal=v().set(at[0]/size,at[1]/size,at[2]/size).applyMatrix4(base),shoulder=v().setFromMatrixPosition(upper)
    assert.ok(elbow.distanceTo(v().setFromMatrixPosition(fore))<1e-3,'elbow')
    if(goal.distanceTo(shoulder)<.62*size)assert.ok(palm.distanceTo(goal)<1e-3,'palm at '+at)
    else assert.ok(goal.sub(shoulder).normalize().dot(palm.sub(shoulder).normalize())>.999,'straight arm')
    assert.ok(Math.abs(upper.determinant()-size**3)<1e-3&&Math.abs(fore.determinant()-size**3)<1e-3,'no mirroring')
  }
})
