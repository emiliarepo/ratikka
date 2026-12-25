import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,wholeRoutes} from '../web/core/route.js'
import {Cab} from '../web/travel/drive.js'
import {kinds,LAYERS,placesFor,TroubleCase} from '../web/travel/trouble/index.js'
import {carefulDriver} from './fixtures/careful-driver.mjs'

const city=process.env.RATIKKA_CITY??'web/city',skip=!existsSync(join(city,'paths.rc'))
const lines=():Route[]=>{
  const routes=routesFrom(wholeRoutes(JSON.parse(gunzipSync(readFileSync(join(city,'paths.rc'))).toString())))
  return ['12-0','12-1'].map(key=>routes[key])
}

test('line 12 has several places for every trouble in both directions',{skip},()=>{
  for(const route of lines())for(const kind of kinds){
    const groups=placesFor(kind,route),count=groups.flat().length
    console.log(route.key,kind,groups.length+' stretches,',count,'places')
    assert(groups.length>=3,route.key+' '+kind)
  }
})

test('a careful driver brings all seven layers to the end from every stop of line 12',{skip},()=>{
  for(const route of lines())for(const [place] of placesFor('cake',route)){
    const {stop,from}=place,t=new TroubleCase({kind:'cake',leg:0,...place},route),cab=new Cab(route,from,{stop}),drive=carefulDriver()
    const look=(over={})=>t.update(1/30,{leg:0,s:cab.s,speed:cab.speed,acceleration:cab.acceleration,stop:-1,doors:'shut',...over})
    look({stop,doors:'open'})
    let seconds=0
    for(const next of [stop+1,stop+2])for(let i=0;!(Math.abs(cab.s-route.stops[next].s)<4&&cab.speed===0);i++){
      cab.step(1/120,drive(cab,1/120,route.stops[next].s))
      seconds+=1/120
      if(i%4===0)look()
      assert(i<600*120,`${route.key} stuck at ${cab.s} before ${route.stops[next].name}`)
    }
    look({stop:stop+2,doors:'open'})
    console.log(route.key,route.stops[stop].name,'to',route.stops[stop+2].name,t.layers+' layers',Math.round(seconds)+' s')
    assert.equal(t.ending,'delivered')
    assert.equal(t.layers,LAYERS,`${route.key} from ${route.stops[stop].name}`)
  }
})
