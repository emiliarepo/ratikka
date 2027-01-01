import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BREATH,GOLD,golden,EARLY,GONE,Lots,OVER,Plan,SALTS,busy,newYearsNight,nightOf,sinceMidnight,type Ground,type Rocket} from '../web/scene/midnight/plan.js'
import {Firelight} from '../web/scene/midnight/swell.js'
import {budgetOf} from '../web/scene/midnight/fire.js'
import {pillars} from '../web/scene/midnight/show.js'
import {clearSky,clearing,createMidnight,homesUp,vigil} from '../web/scene/midnight/index.js'
import {LOOKS} from '../web/render/passing.js'
import {heapsOf} from '../web/render/clouds.js'
import {awake} from '../web/render/lit-windows.js'

/** A town north of an open sea. */
const town:Ground={water:(_,z)=>z>0,homes:(_,z)=>z>0?0:.9}
const ids=(rows:readonly {id:number}[])=>rows.map(r=>r.id)

test('a night is quiet, full at midnight and nearly quiet again after forty minutes',()=>{
  assert.equal(busy(EARLY-1),0)
  assert.ok(busy(-600)>0&&busy(-600)<.05)
  assert.equal(busy(5),1)
  assert.ok(busy(OVER)<.02)
  assert.equal(busy(5000),0)
  for(let t=EARLY,last=0;t<OVER;t+=.05){
    const now=busy(t)
    assert.ok(Math.abs(now-last)<.03,'a jump at '+t)
    last=now
  }
})

test('every eye and every step of the clock gets the same rockets',()=>{
  const whole=new Plan(town).launched(-20,40,0,0,2500),steps=new Plan(town),parts=[]
  for(let t=-20;t<40;t+=.5)parts.push(...steps.launched(t,t+.5,0,0,2500))
  assert.deepEqual(ids(parts),ids(whole))
  const near=(r:{x:number;z:number})=>Math.hypot(r.x-300,r.z+200)<800
  assert.deepEqual(ids(new Plan(town).launched(-20,40,300,-200,800)),ids(whole.filter(near)))
  assert.equal(new Set(ids(whole)).size,whole.length)
  assert.notDeepEqual(ids(new Plan(town,1).launched(0,20,0,0,2500)),ids(new Plan(town).launched(0,20,0,0,2500)))
})

test('thousands go up in the first minute, and few before',()=>{
  const plan=new Plan(town),first=plan.launched(0,60,0,0,6000).length,before=plan.launched(-900,-840,0,0,6000).length
  assert.ok(first>8000,first+' rockets')
  assert.ok(before>0&&before<first/20,before+' before')
})

test('all that is in the air has a place in the picture, even where people live as densely as they can',()=>{
  const crowd:Ground={water:()=>false,homes:()=>1}
  const islands:Ground={water:(x,z)=>(Math.floor(x/1000)+Math.floor(z/1000))%2===0,homes(x,z){return this.water(x,z)?0:.8}}
  for(const ground of [crowd,islands])for(const level of [{deep:true,compact:false},{deep:false,compact:false},{deep:false,compact:true}]){
    const {tiers,reach,sea}=budgetOf(level),places=tiers.reduce((n,row)=>n+row.rockets,0)
    const flying=new Plan(ground).launched(30,60,0,0,reach,sea).filter(r=>r.at<=60&&r.burst+r.burn*1.25+.6>60).length
    assert.ok(flying<places,flying+' in the air, '+places+' places')
  }
})

test('sizes, heights and times are those of real shells and rockets',()=>{
  const all=new Plan(town).launched(0,300,0,300,2500),shells=all.filter(r=>r.calibre>=75),shop=all.filter(r=>r.calibre<75)
  assert.ok(shells.length>20&&shop.length>1000)
  for(const r of shells){
    assert.ok(r.up>74&&r.up<375&&(r.z>0||golden(r)),'a shell '+r.up+' m up')
    assert.ok(r.burst-r.at>2.5&&r.burst-r.at<8)
  }
  for(const r of shop){
    assert.ok(r.up>20&&r.up<=(r.calibre<50?70:120))
    assert.ok(r.z<8,'a rocket from the water')
  }
  for(const r of all){
    assert.ok(r.burn>0&&r.burn<=7&&r.salt in SALTS)
    assert.ok(r.burst>r.at)
  }
})

test('one last rocket goes up long after the others',()=>{
  const late=new Plan(town).launched(OVER+700,GONE,0,-900,2000)
  assert.equal(late.length,1)
  assert.ok(late[0].at>4000)
})

test('the brightest burst is burning and near',()=>{
  const plan=new Plan(town)
  let found=0
  for(let t=10;t<40;t++){
    const r=plan.brightest(t,0,-300)
    if(!r)continue
    found++
    assert.ok(r.burst<=t&&r.burst+r.burn>=t)
  }
  assert.ok(found>20)
})

test('a winter night keeps its lot, and the real New Year always comes',()=>{
  const midnight=5*86400,winter=(clock:number)=>({clock,season:'winter'})
  assert.equal(nightOf(midnight-600),nightOf(midnight+600))
  assert.equal(sinceMidnight(midnight-600),-600)
  const rolls=[.45,.1,.4]
  let saved:unknown
  const lots=new Lots(null,m=>{saved=m},()=>rolls.shift()!)
  assert.equal(lots.on(winter(midnight-1700)),true,'every second night for whoever has not seen it')
  assert.equal(lots.on(winter(midnight+900)),true)
  assert.equal(rolls.length,2)
  assert.equal(lots.on({clock:midnight,season:'summer'}),false)
  lots.saw()
  const later=new Lots(saved,m=>{saved=m},()=>.4)
  for(let n=1;n<4;n++)assert.equal(later.on(winter(midnight+n*86400)),false,'a night off')
  assert.equal(later.on(winter(midnight+4*86400)),false,'one in three after that')
  assert.equal(new Lots(saved,()=>{},()=>.3).on(winter(midnight)),true)
  const eve=new Date('2026-12-31T21:59:00Z')
  assert.equal(newYearsNight(eve),true)
  assert.equal(newYearsNight(new Date('2027-01-01T01:00:00Z')),true)
  assert.equal(newYearsNight(new Date('2026-12-30T22:30:00Z')),false)
  assert.equal(new Lots({seen:true,rest:3},()=>{},()=>1).on({...winter(midnight),date:eve}),true)
})

test('the light on street, sky, smoke and water rises steeply at most twice in a second, all night long',()=>{
  const islands:Ground={water:(x,z)=>(Math.floor(x/600)+Math.floor(z/600))%2===0,homes(x,z){return this.water(x,z)?0:.8}}
  const eye={x:300,y:20,z:900}
  const plan=new Plan(islands)
  // The wall of the first minute, the waves after it, and pieces of all that follows.
  for(const [from,to] of [[-20,100],[400,430],[1200,1230]] as const){
   const all=plan.launched(from-12,to,eye.x,eye.z,900,3600).sort((a,b)=>a.burst-b.burst)
   for(const [hz,calm] of [[60,false],[15,false],[60,true]] as const){
    const light=new Firelight(),rises:number[]=[]
    let burning:Rocket[]=[],n=0,last=0,steep=false,most=0,before=new Map<number,number>()
    for(let i=0;i<(to-from)*hz;i++){
      const t=from+i/hz
      while(n<all.length&&all[n].burst<=t)burning.push(all[n++])
      // As long as a rocket has its place in the picture.
      burning=burning.filter(r=>r.burst+r.burn*1.25+.6>t)
      light.step(burning,t,1/hz,eye,()=>0,calm)
      // A tenth of the full strength in a tenth of a second, while creeping stays far below that.
      const quick=(light.all-last)*hz>1
      // One rise lasts for up to .15 s, and may stop for a picture in it.
      if(quick&&!steep&&!(t-rises[rises.length-1]<.16))rises.push(t)
      steep=quick
      last=light.all
      // The light of each in the water may flash no more than all of them together.
      const lying=new Map(light.strongest.map(({r,now})=>[r.id,now]))
      for(const [id,now] of lying)if((now-(before.get(id)??0))*hz>4.6)assert.fail(`a light in the water jumps at ${t}`)
      for(const [id,now] of before)if((now-(lying.get(id)??0))*hz>2.5&&now>.25)assert.fail(`a light in the water goes out at ${t}, from ${now}`)
      before=lying
      most=Math.max(most,last)
    }
    for(let i=2;i<rises.length;i++)assert.ok(rises[i]-rises[i-2]>=1,`three rises from ${rises[i-2]} to ${rises[i]} at ${hz} Hz`)
    if(calm)assert.equal(rises.length,0,'with less motion it only swells')
    else if(from<0)assert.ok(rises.length>40&&most>1,`${rises.length} rises, up to ${most}`)
   }
  }
})

test('the clouds of a fair night go before the first rocket, and slowly, while rain and snow stay',()=>{
  assert.equal(clearing(EARLY-600),0)
  assert.equal(clearing(0),1)
  for(let t=EARLY-700;t<GONE;t++)assert.ok(Math.abs(clearing(t+1)-clearing(t))<.004)
  assert.ok(heapsOf(clearSky({...LOOKS.clear,weather:'clear'},1).cloud)<1e-9)
  assert.ok(heapsOf(clearSky({...LOOKS.clouds,weather:'clouds'},1).cloud)<1e-9)
  for(const weather of ['overcast','mist','rain','snow'] as const)assert.equal(clearSky({...LOOKS[weather],weather},1).cloud,LOOKS[weather].cloud)
})

test('where many people live around the water, the town sends up great shells close together for a minute',()=>{
  const bay:Ground={water:(x,z)=>Math.hypot(x,z)<500,homes:(x,z)=>Math.hypot(x,z)<500?0:1}
  const all=new Plan(bay).launched(0,55,0,900,2500).filter(r=>r.calibre>=100),open=(t:number)=>all.filter(r=>r.burst<=t&&r.burst+r.burn>t).length
  const seen=Array.from({length:40},(_,n)=>open(12+n)).sort((a,b)=>a-b)
  assert.ok(seen[20]>=6,seen[20]+' at once')
  assert.ok(all.some(r=>r.kind==='willow'&&r.up>210&&r.burst<16),'no willow high over the water in the first seconds')
  // The first picture ends higher and wider than it began.
  const before=all.filter(r=>r.burst<11),crown=all.filter(r=>r.calibre>=300&&r.burst>11&&r.burst<15)
  assert.ok(crown.length>=3&&crown.every(r=>r.size>=300),crown.length+' in the crown')
  assert.ok(Math.max(...crown.map(r=>r.up))>Math.max(...before.map(r=>r.up)))
})

test('one shell at a time lights the street, no longer than it burns, and the next one has another colour more often than not',()=>{
  const crowd:Ground={water:()=>false,homes:()=>.8},eye={x:0,y:2,z:0},all=new Plan(crowd).launched(-10,60,0,0,900).sort((a,b)=>a.burst-b.burst),light=new Firelight(),lit:{salt:string;long:number}[]=[]
  let burning:Rocket[]=[],n=0,since=NaN
  for(let i=0;i<60*60;i++){
    const t=i/60
    while(n<all.length&&all[n].burst<=t)burning.push(all[n++])
    burning=burning.filter(r=>r.burst+r.burn>t)
    light.step(burning,t,1/60,eye,()=>0,false)
    if(light.level>.06){if(Number.isNaN(since))since=t}
    else if(!Number.isNaN(since)){lit.push({salt:light.chosen!.salt,long:t-since});since=NaN}
  }
  assert.ok(lit.length>12,lit.length+' lights')
  assert.ok(lit.every(({long})=>long<5.2),'one lasts '+Math.max(...lit.map(l=>l.long)))
  assert.ok(lit.filter((l,i)=>i&&l.salt===lit[i-1].salt).length<lit.length/3,lit.map(l=>l.salt).join(' '))
})

test('the light pillars of a frosty night stand in full until midnight, step back for the rockets and return',()=>{
  assert.equal(pillars(-.1),1)
  for(const t of [0,30,600])assert.ok(Math.abs(pillars(t)-.1)<1e-9)
  assert.equal(pillars(OVER),1)
})

test('about twice as many homes as usual have light around midnight, and no lamp jumps on',()=>{
  const lit=(t:number)=>homesUp(awake(24+t/3600)[0],vigil(t))
  assert.ok(lit(0)>1.8*awake(24)[0]&&lit(0)<2.5*awake(24)[0],lit(0)+' at midnight')
  for(let t=-3*3600;t<4*3600;t+=60){
    assert.ok(Math.abs(lit(t+60)-lit(t))<.02,'a jump at '+t)
    assert.ok(lit(t)>=awake(24+t/3600)[0])
  }
  for(const t of [-3000,3*3600])assert.equal(vigil(t),0)
})

test('people come out where they live, and all of a corner look at the same burst for a while',()=>{
  const lots={on:()=>true},night=createMidnight({...town,height:()=>4},null,()=>{},2500)
  Object.assign(night.lots,lots)
  const at=(t:number)=>{for(const now of [t-.1,t])night.update({clock:86400+now,season:'winter'},{x:0,z:-300},1/60,true);return night.now?.party}
  assert.equal(at(-900)?.crowd(0,-300),0)
  const party=at(10)!
  assert.ok(party.crowd(0,-300)>.8)
  assert.equal(party.crowd(0,300),0,'nobody stands on the water')
  const first=party.brightest(10,-300)
  assert.ok(first&&first.y>20)
  at(10.5)
  assert.equal(party.brightest(20,-290),first)
  assert.equal(at(1900)?.crowd(0,-300),0)
})

test('the first minute ends in gold over the whole sky, wherever one looks, and nothing competes with it',()=>{
  const bay:Ground={water:(x,z)=>Math.hypot(x,z)<700,homes:(x,z)=>Math.hypot(x,z)<700?0:.6}
  for(const [x,z] of [[0,900],[2400,-1800]] as const){
    const all=new Plan(bay).launched(20,90,x,z,1300,5200),[from,quiet,until,over]=BREATH,rate=(a:number,b:number)=>all.filter(r=>!golden(r)&&r.burst>a&&r.burst<=b).length/(b-a)
    const gold=all.filter(golden).filter(r=>Math.hypot(r.x-x,r.z-z)<2200),sides=new Set(gold.map(r=>Math.floor(Math.atan2(r.z-z,r.x-x)/Math.PI*4)))
    assert.equal(sides.size,8,'gold to every side')
    assert.ok(gold.every(r=>r.kind==='willow'&&r.burst>=GOLD.from&&r.burst<GOLD.from+4.6&&r.burst+r.burn>63&&r.up>=240))
    assert.ok(rate(quiet,until)<.1*rate(45,from),rate(quiet,until)+' a second after '+rate(45,from))
    assert.ok(rate(over,over+8)>.3*rate(45,from),'it goes on')
  }
})

test('every great willow near the eye finds a place of its own, however many fields have one',()=>{
  const crowd:Ground={water:()=>false,homes:()=>1}
  for(const level of [{deep:true,compact:false},{deep:false,compact:false},{deep:false,compact:true}])for(const [x,z] of [[0,0],[150,90],[300,-200]] as const){
    const {tiers,reach,sea}=budgetOf(level),row=tiers.find(({gold})=>gold)!
    const near=new Plan(crowd).launched(40,64,x,z,reach,sea).filter(golden).filter(r=>r.size/Math.hypot(r.x+r.dx-x,r.up,r.z+r.dz-z)>=row.from).length
    assert.ok(near>8&&near<=row.rockets,near+' for '+row.rockets+' places')
  }
})

test('the light on the ground never jumps as one burst makes room for the next',async()=>{
  const {createGlow}=await import('../web/scene/midnight/glow.js'),T=await import('three')
  const colour=(r:number,g:number,b:number)=>({value:new T.Color(r,g,b)}),night=()=>colour(.01,.015,.03),names=['horizon','hazeTint','skyMid','skyTop','townLight','sunside','cloudShade','vault','shaded','open']
  for(const [salt,calibre,gold] of [['charcoal',GOLD.calibre,0],['charcoal',GOLD.calibre,.3],['charcoal',GOLD.calibre,.8],...Object.keys(SALTS).map(salt=>[salt,100,0] as const)] as const){
    const sun=new T.DirectionalLight(0x8fa8ff,.3),fill=new T.HemisphereLight(0x10182a,0x080a10,1),u=Object.fromEntries(names.map(name=>[name,night()]))
    const glow=createGlow({sun,fill,u} as unknown as Parameters<typeof createGlow>[0]),eye=new T.Vector3(0,2,0)
    const chosen={salt,calibre,x:40,z:-300,dx:0,dz:0,up:180}
    const at=(level:number)=>{
      glow.restore()
      glow.light({chosen,level,gold,strongest:[],town:[0,0,0]} as unknown as Parameters<typeof glow.light>[0],1,eye,()=>0,1,.5)
      const down=sun.position.clone().sub(sun.target.position).normalize().y
      return ['r','g','b'].map(c=>{const k=c as 'r'|'g'|'b';return fill.color[k]*fill.intensity+sun.color[k]*sun.intensity*down})
    }
    let last=at(0)
    for(let level=.01;level<1.2;level+=.01){
      const now=at(level)
      now.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<.05,`${salt}, gold ${gold}, at ${level.toFixed(2)}: ${last[i]} to ${v}`))
      last=now
    }
  }
})
