import test from 'node:test'
import assert from 'node:assert/strict'
import {landingWalk,lateralSamples,type WalkGround} from '../qa/bridge-walks.mjs'

const surveyedDeck={}
const start={x:-1,y:5,z:0},end={x:2.5,y:5,z:0}
interface FixtureOptions{approach?:number;kind?:string;block?:boolean;reverse?:boolean;level?:boolean}
function fixture({approach=4.97,kind='pavement',block=false,reverse=false,level=false}:FixtureOptions={}):WalkGround{
  const surface=(x:number,z:number,near:number)=>x<=0?{x,z,y:5,kind:'walk',object:surveyedDeck,blocked:false,tile:'-1_0'}:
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
  ] as const){
    const result=landingWalk(fixture(input),start,end,surveyedDeck)
    assert.equal(result.status,expected)
    assert.ok(result.firstBreak)
    assert.ok(result.firstBreak.x>0&&result.firstBreak.x<.2)
  }
})

test('a traversable verge is a material lead, not a physical break',()=>{
  assert.equal(landingWalk(fixture({kind:'grass'}),start,end,surveyedDeck).status,'unmatched-material')
  assert.equal(landingWalk(fixture({kind:'curb'}),start,end,surveyedDeck).status,'hard-material-transition')
})

test('width probes expose a landing obstruction missed by the centre trace',()=>{
  const base=fixture()
  const ground:WalkGround={
    surface(x,z,y){return {...base.surface(x,z,y),blocked:x>0&&z>.65}},
    move(p,dx,dz){return !(p.x+dx>0&&p.z+dz>.65)&&base.move(p,dx,dz)}
  }
  const stat=(z:number)=>landingWalk(ground,{...start,z},{...end,z},surveyedDeck).status
  const offsets=lateralSamples(-1.5,1.5,.32)
  assert.ok(offsets.every(z=>Math.abs(z)<=1.15))
  assert.ok(offsets.slice(1).every((z,i)=>z-offsets[i]<=.65))
  assert.equal(stat(0),'connected')
  const last=offsets.at(-1)
  assert.ok(last!==undefined)
  assert.equal(stat(last),'blocked')
  assert.ok(offsets.includes(0))
  assert.deepEqual(lateralSamples(-.2,.2,.32),[0])
})
