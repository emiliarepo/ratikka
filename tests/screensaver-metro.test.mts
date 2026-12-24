import assert from 'node:assert/strict'
import test from 'node:test'
import {createCuts,daylight} from '../web/screensaver/ride/metro.js'

test('the Metro runs in the open on its viaduct, but not under a road',()=>{
  const line={surface:[1000,3000] as [number,number],underpass:[2000,2050] as [number,number]}
  assert.deepEqual([500,1500,2020,2500,3500].map(s=>daylight(line,s)),[false,true,false,true,false])
  assert.equal(daylight({},10),false)
})

test('every stop is seen from its platform, and no shot is a flash',()=>{
  const stops=[0,900,2000],cuts=createCuts(()=>.5),seen=new Set<number>(),shots:{view:string;seconds:number}[]=[]
  let s=0,wait=8,view=cuts.view,since=0,at=0
  for(let t=0;t<400&&at<stops.length;t+=.1){
    const target=stops[at+1]??Infinity
    let speed=0
    if(wait>0){wait-=.1;if(wait<=0&&at===2)break}
    else{
      speed=Math.min(18,3+Math.min(s-stops[at],target-s)/8)
      s=Math.min(target,s+speed*.1)
      if(s===target){at++;wait=25}
    }
    const stop=stops.reduce((a,b)=>Math.abs(b-s)<Math.abs(a-s)?b:a)
    since+=.1
    const to=cuts.next({s,speed,stop,daylight:true},.1)
    if(view==='exterior')assert.ok(Math.abs(s-stop)<45,'the platform camera looks at an empty track')
    if(to){shots.push({view,seconds:since});view=to;since=0}
    if(view==='exterior')seen.add(stop)
  }
  assert.deepEqual([...seen],stops)
  for(const {view,seconds} of shots)assert.ok(seconds>2.4&&seconds<25,view+' '+seconds)
})
