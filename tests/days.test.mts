import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Color,Scene,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {UNSEEN,createClouds} from '../web/render/clouds.js'
import {WARM,airFor,airOf,airOn,apart,createDays,dice,kindOf,reported,skyOf,type Air,type DaySky,type Kind} from '../web/render/days.js'
import {blankBeam,veilBeam} from '../web/render/daylight.js'
import type {Display} from '../web/render/gpu/display.js'
import {startGraphics} from '../web/render/levels.js'
import {LOOKS,SHOWER,createPassing} from '../web/render/passing.js'
import {createSky,skyUniforms,sunPosition,type Season,type SkyTime} from '../web/render/weather.js'

startGraphics(5)
const ground=(season:Season,hour:number)=>({height:sunPosition(hour,season).y,warm:WARM[season]})
const noon=ground('summer',14)
/** The kinds of a thousand rides, as shares. */
function rides(season:Season,hour:number,weather?:'clear'|'clouds'|'overcast'){
  const roll=dice(41),land=ground(season,hour),kinds:Partial<Record<Kind,number>>={}
  for(let i=0;i<1000;i++){
    const air=weather?airFor(roll,season,weather,land):airOf(roll,season),kind=kindOf(skyOf(air,land,weather??reported(air,land)))
    kinds[kind]=(kinds[kind]??0)+.001
  }
  return kinds
}

test('an ordinary day is plain, and the days that one tells others about are rare',()=>{
  for(const [season,hour] of [['spring',13],['summer',14],['autumn',12],['winter',12.5]] as const){
    const clear=rides(season,hour,'clear'),any=rides(season,hour)
    assert.ok((clear.plain??0)>.5,`${season}: ${clear.plain} of the clear days are plain`)
    for(const kind of ['hooks','rows','torn','veil'] as const)assert.ok((any[kind]??0)<.13,`${season}: ${any[kind]} with ${kind}`)
    assert.ok((any.plain??0)+(any.heaps??0)+(any.inland??0)+(any.lid??0)>.65)
  }
  assert.ok((rides('winter',12.5).lid??0)>2*(rides('spring',13).lid??0),'the dark months lie under a lid')
  // Nothing is so rare that nobody ever meets it.
  const all={...rides('summer',14),...rides('summer',20.5),...rides('autumn',12)}
  for(const kind of ['lid','torn','rows','veil','bank','inland','hooks','ice','heaps','plain'] as const)assert.ok((all[kind]??0)>.005,`no ${kind}`)
})

test('a weather that the player picks keeps its name',()=>{
  const roll=dice(3)
  for(const season of ['spring','summer','autumn','winter'] as const)for(const weather of ['clear','clouds','overcast'] as const)for(let i=0;i<200;i++){
    const land=ground(season,13)
    assert.equal(reported(airFor(roll,season,weather,land),land),weather)
  }
})

test('each named day of the pictures is of its kind',()=>{
  const wanted:Record<string,Kind>={'01':'plain','02':'veil','03':'torn','04':'rows','05':'hooks','06':'bank','07':'lid','08':'inland','09':'rows','10':'veil','11':'heaps','12':'plain'}
  for(const {name,time,air} of JSON.parse(readFileSync('qa/skies.json','utf8')) as {name:string;time:{season:Season;hour:number;weather:'clear'|'clouds'|'overcast'};air:Air}[])
    assert.equal(kindOf(skyOf(air,ground(time.season,time.hour),time.weather)),wanted[name.slice(0,2)],name)
})

test('the veil comes before the front, and torn cloud after it',()=>{
  const at=(front:number)=>skyOf({pressure:1006,damp:[.6,.4,.9],wind:[11,16,28],front},noon,'clouds')
  let last=at(-16)
  assert.equal(last.veil,0)
  for(let h=-15.9;h<-.05;h+=.1){const sky=at(h);assert.ok(sky.veil>=last.veil-1e-9);last=sky}
  assert.ok(last.veil>.8&&last.torn===0)
  assert.ok(at(1).torn>.7&&at(1).veil===0)
  assert.ok(at(12).torn<.01,'half a day later the wind has done')
})

test('heaps of a calm July afternoon stand inland, and those of its evening out at sea',()=>{
  const calm:Air={pressure:1015,damp:[.68,.3,.2],wind:[2.5,6,12],front:40}
  assert.ok(skyOf(calm,noon,'clouds').ashore>.9)
  assert.ok(skyOf(calm,ground('summer',20.7),'clouds').ashore<-.9)
  assert.equal(skyOf({...calm,wind:[9,14,20]},noon,'clouds').ashore,0,'wind carries them everywhere')
  assert.ok(skyOf(calm,ground('winter',12.5),'clouds').heaps<.02,'cold ground grows none')
})

test('a front stands over the roofs before its cloud covers the city, and its cloud before its rain',()=>{
  const passing=createPassing(dice(1)),clouds={weather:'clouds',season:'summer',live:false} as const
  passing.step(0,clouds)
  passing.begin(-1800)
  let seen=0,overhead=NaN,rain=NaN,last=Infinity
  for(let s=0;s<1800+SHOWER;s++){
    const look=passing.step(1,clouds),{front}=passing
    if(front!==undefined){
      seen++
      assert.ok(front<last&&(last===Infinity||last-front<20),'it neither jumps nor turns back')
      last=front
    }
    if(Number.isNaN(overhead)&&front!==undefined&&front<=1500)overhead=s
    if(Number.isNaN(rain)&&look?.fall)rain=s
  }
  assert.ok(seen>1800,`seen for ${seen} s`)
  assert.ok(rain>=1800&&rain-overhead>60,`cloud after ${overhead} s and rain after ${rain} s`)
})

const display={api:'WebGPU',toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},compute(){},getRenderTarget:()=>null,setRenderTarget(){},render(){}} as unknown as Display
const sky=createSky(new Scene(),display),eye={position:new Vector3(0,3,0)},ahead=new Vector3(0,0,-1),light={post:true,eye:true,cover:0,adaptation:0}
/** The light of the sun and of the sky on open ground. */
function lit(time:Partial<SkyTime>){
  sky.update({season:'summer',hour:14,time:0,weather:'clouds',...time},eye,ahead,light)
  return {sun:sky.sun.intensity,fill:sky.fill.intensity,wide:sky.sun.shadow.radius}
}

test('light falls as cloud covers the sun, and shadows lose their edge',()=>{
  const day=skyOf({pressure:1010,damp:[.3,.3,.9],wind:[4,9,20],front:-16},noon,'clouds')
  let last=lit({heaven:day})
  for(let veil=.05;veil<=1;veil+=.05){
    const now=lit({heaven:{...day,veil}})
    assert.ok(now.sun<last.sun&&now.fill>last.fill&&now.wide>last.wide,`at a veil of ${veil}`)
    last=now
  }
  assert.ok(last.sun<.5*lit({heaven:day}).sun)
  const beam=()=>Object.assign(blankBeam(),{sun:new Color(1,1,1),sunPower:10,sky:new Color(.4,.6,1),skyPower:2}),plain=beam(),thick=veilBeam(beam(),1,.7)
  assert.ok(thick.sunPower*.7+thick.skyPower<plain.sunPower*.7+plain.skyPower,'a veil makes no light')
  assert.ok(thick.sky.r/thick.sky.b>plain.sky.r/plain.sky.b,'and what is left is whiter')
})

test('no light changes faster than a second or two, at 15 and at 60 steps a second',()=>{
  for(const hz of [15,60])for(const weather of ['clouds','overcast'] as const){
    const passing=createPassing(dice(1)),days=createDays(dice(8)),settings={weather,season:'summer',live:false} as const
    passing.step(0,settings)
    passing.begin(-60)
    let last:ReturnType<typeof lit>|undefined
    for(let s=0;s<SHOWER+60;s+=1/hz){
      // Every second in full, and between them only a part of the ride, to keep this short.
      const turning=passing.step(1/hz,settings),hour=14+s/3600,day=days.step(1/hz,{...settings,hour,height:sunPosition(hour,'summer').y,turning})
      if(Math.floor(s*hz)%(hz===60?12:3))continue
      const now=lit({hour,weather:turning?.weather??weather,turning,heaven:day,front:passing.front})
      if(last)for(const part of ['sun','fill'] as const)assert.ok(Math.abs(now[part]-last[part])<.05*Math.max(last[part],1),`${part} from ${last[part]} to ${now[part]} at ${s} s`)
      last=now
    }
  }
})

test('a day moves on slowly, and the real weather turns from what is shown',()=>{
  const days=createDays(dice(5)),asked={season:'summer',hour:14,height:noon.height,live:true,date:new Date('2026-07-10T11:00Z')} as const
  const near=(a:DaySky,b:DaySky)=>{for(const part of ['heaps','rows','veil','ice','torn','ashore','open'] as const)assert.ok(Math.abs(a[part]-b[part])<.02,part)}
  let last=days.step(1,{...asked,weather:'clouds'})
  const {field}=last
  for(const weather of ['clouds','rain','clouds','overcast','clear'] as const)for(let s=0;s<600;s++){
    const now=days.step(1,{...asked,weather})
    near(now,last)
    assert.equal(now.field,field,'the same clouds stay overhead')
    last=now
  }
  const other=createDays(dice(77))
  assert.deepEqual(other.step(1,{...asked,weather:'clouds'}).field,field,'everybody has the same real day')
  assert.notEqual(createDays(dice(1)).step(1,{...asked,live:false,date:undefined,weather:'clouds'}).field,createDays(dice(2)).step(1,{...asked,live:false,date:undefined,weather:'clouds'}).field)
})

test('another ride draws its sky at once, and a day that moves on never does',()=>{
  const u=skyUniforms(),work:string[]=[],place=new Vector3(),clouds=createClouds({compute:(node:{name:string})=>{work.push(node.name)},getRenderTarget:()=>null,setRenderTarget(){},render(){}} as unknown as Display,u,{across:1024,frames:96,cells:64})
  const days=createDays(dice(9)),step=(seconds:number)=>{u.day.value=days.step(seconds,{season:'summer',weather:'clouds',hour:14,height:noon.height});work.length=0;clouds.update(place,1,true);return work.filter(name=>name==='Clouds').length}
  u.cloud.value=LOOKS.clouds.cloud
  u.front.value=UNSEEN
  step(0)
  for(let i=0;i<300;i++){step(1);assert.ok(!(work.includes('Clouds')&&work.includes('Cloud plan')),'the whole sky in one frame')}
  days.reset()
  step(0)
  assert.ok(work.includes('Clouds')&&work.includes('Cloud plan'))
})

test('no two days of a week look alike, and rare skies stay rare',()=>{
  const first=Math.floor(Date.parse('2026-01-01T12:00Z')/864e5)
  for(const [season,weather] of [['spring','clear'],['summer','clear'],['summer','clouds'],['autumn','clouds'],['winter','clear']] as const){
    const ground={height:.6,warm:WARM[season]},skies=Array.from({length:1000},(_,i)=>skyOf(airOn(first+i,season,weather),ground,weather))
    let alike=0,pairs=0
    for(let i=0;i<skies.length;i++)for(let k=1;k<7&&i+k<skies.length;k++){pairs++;if(apart(skies[i]!,skies[i+k]!)<.1)alike++}
    assert.ok(alike/pairs<.01,`${season} ${weather}: ${alike} of ${pairs} pairs look alike`)
    // Drawn by date or by chance, each kind comes equally often.
    const share=(all:readonly DaySky[],kind:Kind)=>all.filter(sky=>kindOf(sky)===kind).length/all.length,roll=dice(4),chance=Array.from({length:1000},()=>skyOf(airFor(roll,season,weather,{height:.6,warm:WARM[season]}),ground,weather))
    for(const kind of ['torn','rows','veil','hooks','bank'] as const)assert.ok(Math.abs(share(skies,kind)-share(chance,kind))<.08,`${season} ${weather} ${kind}: ${share(skies,kind)} by date, ${share(chance,kind)} by chance`)
  }
})

test('a ride past midnight takes the sky of the next date slowly',()=>{
  for(const live of [false,true])for(let d=1;d<28;d++){
    const days=createDays(dice(3)),at=(minutes:number)=>days.step(60,{season:'summer',weather:'clouds',height:-.05,hour:(23+(50+minutes)/60)%24,live,date:new Date(Date.UTC(2026,6,d,20,50+minutes))})
    let last=at(0)
    for(let m=1;m<240;m++){const now=at(m);assert.ok(apart(now,last)<.3,`${d} July, ${m} minutes: ${apart(now,last)} in a minute`);assert.equal(now.field,last.field);last=now}
  }
})
