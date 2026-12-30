import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EARLY,GONE,Lots,OVER,Plan,SALTS,busy,newYearsNight,nightOf,sinceMidnight,type Ground} from '../web/scene/midnight/plan.js'
import {budgetOf} from '../web/scene/midnight/fire.js'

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
    assert.ok(r.up>74&&r.up<320&&r.z>0,'a shell '+r.up+' m up')
    assert.ok(r.burst-r.at>2.5&&r.burst-r.at<8)
  }
  for(const r of shop){
    assert.ok(r.up>20&&r.up<=70)
    assert.ok(r.z<8,'a rocket from the water')
  }
  for(const r of all){
    assert.ok(r.burn>0&&r.burn<=5&&r.salt in SALTS)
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
