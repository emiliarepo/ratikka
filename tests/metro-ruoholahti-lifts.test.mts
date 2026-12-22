import assert from 'node:assert/strict'
import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createRuoholahtiStreet,foot,harbourHallPoint as H,upper} from '../web/stations/metro/ruoholahti/street.js'
import {harbourLiftBack,harbourLiftCentre,harbourLiftDoors,harbourLiftFront} from '../web/stations/metro/ruoholahti/lifts.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',entrances:[],platform:[
  [-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086],
]}
const J=(s:number,d:number,lower=false):Point=>{const [x,,z]=H(s,d);return [x,lower?foot[1]:upper[1],z]}
const start=(p:Point):WalkPose=>({x:p[0],y:p[1],z:p[2],bearing:1.6,pitch:.09})
const xp=(p:WalkPose):Point=>[p.x,p.y,p.z]
const planar=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const steps=[1/28,1/47,1/60,1/105,.051,.018,.022]

for(const quality of ['light','high'] as const)for(const i of [0,1] as const)
  test(`Real approach, independent call and both full lift directions (${quality}, lift ${i+1})`,()=>{
    const {doors:[a,b],lifts}=createRuoholahtiStreet(quality,station,true),dt=quality==='high'?1/60:1/15
    const q=a.contact,c=harbourLiftDoors[i],v={x:0,z:0},walker=new StationWalkSurface(q,v)
    const upperWay=[J(-4.70,-.05),J(-4.70,2.58),J(-1.20,2.58),J(-.60,3.02),J(2.15,3.0),J(c,3.03)]
    const gate=J(c,3.13),p=start(upperWay[0]);let count=0
    function walk(points:Point[]){
      const old=p.pitch
      for(const u of points){
        let n=0
        for(;n<1200;n++){
          const d=planar(xp(p),u)
          if(d<.095&&Math.abs(p.y-u[1])<.113)break
          p.bearing=Math.atan2(u[0]-p.x,p.z-u[2]);walker.step(p,{forward:Math.min(.83,Math.max(.26,d*.93))},dt)
          assert.equal(p.pitch,old)
        }
        assert(n<1200,JSON.stringify({quality,i,p,u,cue:q.interaction?.(xp(p)),state:lifts!.snapshot()}));count+=n
      }
    }
    function ride(lower:boolean){
      const begin={...p};let elapsed=0,reached=false,frames=0
      for(;frames<2400&&!reached;frames++){
        const tick=steps[frames%steps.length],before=p.y
        walker.step(p,{},tick);elapsed+=tick
        const state=lifts!.snapshot()[i]
        assert(Math.abs(p.y-before)<1.515*tick+1e-9)
        assert(Math.abs(p.y-state.y)<.003)
        assert(planar(xp(p),xp(begin))<.045)
        assert.equal(p.bearing,begin.bearing);assert.equal(p.pitch,begin.pitch)
        assert(state.doors[0]===0||state.doors[1]===0)
        if(state.phase==='travelling'){
          assert(state.doors.every(x=>x===0));assert(q.canSave?.(xp(p))===false)
          if(frames%100===0){
            a.update(elapsed)
            const floor=new Raycaster(new Vector3(p.x,p.y+1,p.z),new Vector3(0,-1,0),0,1.1)
              .intersectObject(lifts!.group,true)[0]
            assert(floor&&Math.abs(floor.point.y-p.y)<.003)
          }
          assert(q.interaction?.(xp(p),true)?.handled!==true)
        }
        reached=state.phase==='ready'&&state.level===(lower?1:0)
      }
      assert(reached&&elapsed>27.9&&elapsed<28.25)
      assert.equal(p.y,lower?foot[1]:upper[1]);assert.equal(q.canSave?.(xp(p)),false)
    }
    try{
      assert.equal(a.group,b.group);walk(upperWay.slice(1))
      assert.equal(q.canSave?.(xp(p)),true)
      if(i===1){
        assert(q.interaction?.(xp(p))?.label==='Call lift')
        const expected=xp(p);assert(q.interaction?.(xp(p),true)?.handled)
        assert(!stationStep(q,p,...[J(c,harbourLiftCentre)[0],J(c,harbourLiftCentre)[2]] as [number,number]))
        for(let j=0;j<1700;j++)q.advanceSupport?.(expected,.02)
        assert.deepEqual(xp(p),expected)
        assert.equal(lifts!.snapshot()[0].level,0)
      }
      walk([J(c,harbourLiftFront-.20),J(c,harbourLiftFront+.28),J(c,harbourLiftCentre)])
      assert(q.interaction?.(xp(p))?.label==='Ride lift')
      assert(q.interaction?.(xp(p),true)?.handled);ride(true)
      assert.equal(q.interaction?.(xp(p))?.label,'Ride lift')
      const wrong=J(c,harbourLiftFront-.12,true);assert(!stationStep(q,p,wrong[0],wrong[2]))
      const lowerWay=[J(c,harbourLiftBack+.35,true),J(c,6.95,true),J(6.65,8.02,true),J(7.45,9.51,true),J(8.36,10.96,true),J(9.59,12.04,true),J(11.62,12.24,true)]
      walk(lowerWay)
      assert(q.ownsFloor?.(xp(p)));assert(q.canSave?.(xp(p)))
      walk([J(9.4,14.0,true),J(4.12,15.32,true)])
      const outer=J(4.12,16.4,true);assert(!stationStep(q,p,outer[0],outer[2]))
      walk([J(9.4,14.0,true),lowerWay.at(-1)!])
      walk([...lowerWay.slice(0,-1).reverse(),J(c,harbourLiftCentre,true)])
      assert(q.interaction?.(xp(p),true)?.handled);ride(false)
      walk([J(c,harbourLiftFront-.42),gate,...upperWay.slice(0,-1).reverse()])
      assert(count>500)
      assert(q.canSave?.(xp(p)))
      assert(q.interaction?.(J(-3.2,4.75))===undefined) // no WC/service prompt
      const privateDoor=J(-2.9,4.75);assert(!stationStep(q,p,privateDoor[0],privateDoor[2]))
      assert.equal(lifts!.snapshot()[other(i)].phase,'ready')
    }finally{a.dispose()}
  })
const other=(n:0|1)=>n===0?1:0
