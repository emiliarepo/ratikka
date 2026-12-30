import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {worth} from '../web/render/rainlight/views.js'

/** How many pictures old each of the six views is at most before it is drawn anew. A view takes two pictures. */
function oldest(forward:Vector3,wet:boolean){
  const views=[1,-1].flatMap(way=>[0,1,2].map(axis=>({axis,aim:new Vector3().setComponent(axis,way),age:0,most:0})))
  for(let turn=0;turn<600;turn++){
    for(const view of views)view.age+=2
    const next=views.reduce((best,one)=>worth(one,forward,wet)>worth(best,forward,wet)?one:best)
    if(turn>60)next.most=Math.max(next.most,next.age)
    next.age=0
  }
  return (aim:Vector3)=>views.find(view=>view.aim.equals(aim))!.most
}

test('on a wet street the view ahead is a few pictures old at most, or the lamps of a tram jump along the ground',()=>{
  for(const turn of [0,.2,.5,Math.PI/4]){
    const forward=new Vector3(Math.cos(turn),-.05,Math.sin(turn)),age=oldest(forward,true)
    assert.ok(age(new Vector3(1,0,0))<=8,`${age(new Vector3(1,0,0))} pictures at ${turn}`)
    // No pane shows a street that stands still.
    for(const aim of [new Vector3(-1,0,0),new Vector3(0,0,1),new Vector3(0,0,-1)])assert.ok(age(aim)<=24,`${age(aim)} pictures aside`)
  }
})

test('on a dry street what is behind the eye comes first, as panes show that',()=>{
  const age=oldest(new Vector3(1,0,0),false)
  assert.ok(age(new Vector3(-1,0,0))<age(new Vector3(1,0,0)))
})
