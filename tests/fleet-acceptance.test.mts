import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Routes} from '../web/core/route.js'
import {supportsX54,supportsValmet} from '../web/vehicles/stock.js'
import {replay} from '../qa/fleet_acceptance.mjs'

function pair(line:string){
  const routes:Routes={}
  for(const key of [line+'-0',line+'-1']){
    routes[key]=new Route(key,{line,length:100,first:20,last:80,
      points:[[0,0,0],[100,1,0]],speed:[40,40],stops:[{s:20,side:1},{s:80,side:1}]})
  }
  return routes
}

test('line 4 and 5 require both platform refreshes, and 5T never inherits line 5 eligibility',()=>{
  for(const line of ['4','5','5T']){
    const routes=pair(line)
    for(const key of Object.keys(routes))assert.equal(supportsX54(key,routes),false)
    routes[line+'-0'].longTram=true
    for(const key of Object.keys(routes))assert.equal(supportsX54(key,routes),false)
    routes[line+'-1'].longTram=true
    for(const key of Object.keys(routes))assert.equal(supportsX54(key,routes),line!=='5T')
  }
})

test('X34 needs a complete forward duty with every successor door on the right',()=>{
  const routes={...pair('2'),...pair('3')}
  const keys=['2-0','2-1','3-0','3-1']
  const turns=Object.fromEntries(keys.map((k,i)=>[k,{to:keys[(i+1)%keys.length],reverse:false}]))
  for(const key of keys)assert.ok(supportsValmet(key,routes,turns))
  turns['3-1'].reverse=true
  for(const key of keys)assert.equal(supportsValmet(key,routes,turns),false)
  turns['3-1'].reverse=false
  routes['3-0'].stops[1].side=-1
  for(const key of keys)assert.equal(supportsValmet(key,routes,turns),false)
})

const dir=process.env.FLEET_CITY,legacy=process.env.FLEET_LEGACY_CITY
test('mixed fleet on compiled duties at 15 and 60 Hz',{skip:!dir},()=>{
  assert.ok(dir)
  replay(dir)
})
test('unrefreshed city rejects long cars on compact lines',{skip:!legacy},()=>{
  assert.ok(legacy)
  replay(legacy,true)
})
