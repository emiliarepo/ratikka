import test from 'node:test'
import assert from 'node:assert/strict'
import {depthUnder,inBore,tunnelSight} from '../web/core/tunnel-sight.js'

// A level tunnel along x with one open end, and a hall at the other.
const tube=Array.from({length:201},(_,i):[number,number,number]=>[i*9,-20,0])
const hall=Array.from({length:21},(_,i):[number,number,number]=>[1800+i*12,-20,6])
const sight=tunnelSight([tube],[{at:{x:0,y:-20,z:0},inner:{x:30,y:-20,z:0}}],[hall])

test('Only an eye beside the track is in the bore',()=>{
  const a={x:0,y:0,z:0},b={x:9,y:1,z:0}
  assert.ok(inBore({x:4,y:3,z:0},a,b))
  assert.ok(inBore({x:4,y:4,z:6.7},a,b),'trackside camera')
  assert.ok(!inBore({x:4,y:20,z:0},a,b))
  assert.ok(!inBore({x:4,y:3,z:14},a,b))
})

test('A tunnel shows from inside, from its hall and from its mouth',()=>{
  assert.ok(sight.open({x:900,y:-17,z:0},true))
  assert.ok(sight.open({x:1850,y:-15,z:30},true),'stairs beside the hall')
  assert.ok(sight.open({x:-120,y:-17,z:0},false),'approaching train')
  assert.ok(sight.open({x:-120,y:-17,z:0},true),'approaching in a cutting')
  assert.ok(sight.open({x:40,y:3,z:20},false),'above the mouth')
})

test('It stays hidden from the rock around it and from the ground above',()=>{
  assert.ok(!sight.open({x:150,y:-10,z:30},true),'rock behind the mouth')
  assert.ok(!sight.open({x:900,y:0,z:12},true))
  assert.ok(!sight.open({x:900,y:-17,z:40},true))
  assert.ok(!sight.open({x:900,y:25,z:0},false))
  assert.ok(!sight.open({x:1900,y:25,z:0},false))
})

test('Track under a roof is told apart from track beyond the mouth',()=>{
  assert.ok(sight.within({x:900,z:0})&&sight.within({x:1900,z:12}))
  assert.ok(!sight.within({x:-40,z:0}))
})

test('The depth in a tunnel is right although a place asks only the track beside it',()=>{
  type Line=[number,number,number][]
  // Winding tracks of 700 pieces that climb and cross, each on a level of its own, so that no roof goes on in another. The sums are those of the rule, without any short cut.
  const roofs=Array.from({length:12},(_,k):Line=>{
    let x=k%3*40,y=k*30,z=k*9,way=k*.5
    return Array.from({length:700},(_,i)=>{way+=.03*Math.sin(i*.07+k);x+=5*Math.cos(way);z+=5*Math.sin(way);y+=.05*Math.sin(i*.05);return [x,y,z]})
  })
  const lines=roofs.map(path=>{
    const at=[0]
    for(let i=1;i<path.length;i++)at.push(at[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][2]-path[i-1][2]))
    return {path,at}
  })
  const plain=(x:number,y:number,z:number)=>Math.min(60,Math.max(-60,...lines.map(({path,at})=>{
    let near=12,found=-60
    for(let i=1;i<path.length;i++){
      const [ax,ay,az]=path[i-1],[bx,by,bz]=path[i],l=at[i]-at[i-1],dx=(bx-ax)/l,dz=(bz-az)/l,s=(x-ax)*dx+(z-az)*dz
      const t=i===1&&s<0||i===path.length-1&&s>l?s:Math.min(l,Math.max(0,s)),away=Math.hypot(ax+t*dx-x,az+t*dz-z),h=y-ay-(by-ay)*t/l
      if(away<near&&h>-2&&h<6){near=away;found=Math.min(at[i-1]+t,at[at.length-1]-at[i-1]-t,60)}
    }
    return found
  })))
  const depth=depthUnder(roofs)
  let inside=0,beyond=0
  for(let k=0;k<6000;k++){
    // Beside the track all along it, and up to 90 m past both mouths.
    const path=roofs[k%12],end=k%5===0,i=end?k%2?0:699:k*37%700,[x,y,z]=path[i],[ax,,az]=path[i?i-1:1],l=Math.hypot(x-ax,z-az),far=end?k%91:0
    const p={x:x+(x-ax)/l*far+Math.sin(k)*9,y:y+k%7-1,z:z+(z-az)/l*far+Math.cos(k)*9},own=plain(p.x,p.y,p.z)
    assert.equal(depth(p),own,`place ${k}`)
    if(own>0)inside++;else if(own>-60)beyond++
  }
  assert.ok(inside>1000&&beyond>50,`${inside} inside, ${beyond} before a mouth`)
})
