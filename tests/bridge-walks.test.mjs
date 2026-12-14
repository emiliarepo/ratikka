import test from 'node:test'
import assert from 'node:assert/strict'
import {landingWalk} from '../qa/bridge-walks.mjs'

const surveyedDeck={}
const start={x:-1,y:5,z:0},end={x:2.5,y:5,z:0}
function fixture({approach=4.97,kind='pavement',block=false,reverse=false,level=false}={}){
  const surface=(x,z,near)=>x<=0?{x,z,y:5,kind:'walk',object:surveyedDeck,blocked:false,tile:'-1_0'}:
    {x,z,y:level&&near>4?7:approach,kind,object:level?{}:undefined,blocked:block,tile:'0_0'}
  return {
    surface,
    move(p,dx,dz){
      const target=surface(p.x+dx,p.z+dz,p.y)
      if(target.blocked||Math.abs(target.y-p.y)>.41||reverse&&dx<0&&target.x<0)return false
      Object.assign(p,target)
      return true
    }
  }
}

test('connected pavement remains walkable and reversible across the join',()=>{
  const result=landingWalk(fixture(),start,end,surveyedDeck)
  assert.equal(result.status,'connected')
  assert.equal(result.from.tile,'-1_0')
  assert.equal(result.to.tile,'0_0')
  assert.equal(landingWalk(fixture({reverse:true}),start,end,surveyedDeck).status,'return-blocked')
})

test('height break, missing ground and a separate stacked surface remain distinct',()=>{
  for(const [input,expected] of [
    [{approach:2.4},'height-or-wall'],
    [{block:true},'blocked'],
    [{kind:'water',block:true},'water-or-unpacked'],
    [{level:true},'other-level']
  ]){
    const result=landingWalk(fixture(input),start,end,surveyedDeck)
    assert.equal(result.status,expected)
    assert.ok(result.firstBreak.x>0&&result.firstBreak.x<.2)
  }
})

test('a traversable verge is a material lead, not a physical break',()=>{
  assert.equal(landingWalk(fixture({kind:'grass'}),start,end,surveyedDeck).status,'unmatched-material')
  assert.equal(landingWalk(fixture({kind:'curb'}),start,end,surveyedDeck).status,'hard-material-transition')
})
