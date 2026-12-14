import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Route, routesFrom } from '../web/core/route.js';
import { Levels, levelPaths } from '../web/core/spatial.js';
import { articulation, sectionPoint, x34Spec as spec, boardingPoints } from '../web/x34/spec.js';
import * as walk from '../web/x34/interior.js';

const path = new URL('../web/city/paths.rc',import.meta.url);
const data:unknown = existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path)).toString()) : null;
const routes = data ? routesFrom(data) : null;
const arc = new Route('arc',{length:160,first:0,last:160,stops:[],
  points:Array.from({length:321},(_,i)=>[15*Math.cos(i/30),i*.011,15*Math.sin(i/30)]),
  speed:Array(321).fill(25)});
const close = (x:number,y:number,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,`${x} vs ${y}`);

test('X34 continuous floor, seating and walk in both directions',()=>{
  close(spec.lengths.reduce((a,b)=>a+b),spec.length);
  assert.equal(walk.seats.length,spec.seats);
  for (const [i,s] of walk.seats.entries()) {
    const pose=walk.interiorPose(null,i);
    assert.ok(pose && walk.stand(i));
    close(pose.y,s.floor+1.18);
    assert.ok(s.x<0||walk.doors.every(d=>Math.abs(s.z-d.z)>d.width/2+.19));
  }
  for(const z of spec.bogies) close(walk.floorAt({x:0,z}),.52);
  for(const d of walk.doors) {
    close(walk.floorAt({x:1,z:d.z}),.36);
    assert.ok(walk.beside(d,1));
    assert.equal(walk.beside(d,-1),undefined);
  }
  for(const hz of [15,60]) for(const dir of [-1,1]) {
    const p=walk.aisle(dir*20),v={x:0,z:0};
    for(let i=0;i<hz*18;i++) {
      const prev=walk.interiorPose(p)!;
      walk.stride(p,v,{forward:dir},1/hz);
      assert.ok(Math.abs(walk.interiorPose(p)!.y-prev.y)<.45/hz);
    }
    close(p.z,dir===1?walk.minZ:walk.maxZ);
  }
});

test('X34 curved boarding, right side and rest interlocks',()=>{
  const t={s:80,doors:1,doorSide:1,stop:0,speed:0};
  const points=boardingPoints(articulation(arc,80).parts);
  for(const [i,d] of walk.portals(arc,t).entries()) {
    const p={...d.point(1.35),y:d.y+.27};
    close(points[i].x,p.x);
    close(points[i].z,p.z);
    const inside=walk.board(arc,t,p);
    assert.ok(inside && walk.beside(inside)===walk.doors[i]);
    for(const change of [{doorSide:-1},{doors:.5},{speed:1},{stop:-1}])
      assert.equal(walk.board(arc,{...t,...change},p),null);
  }
});

test('X34 landing and boarding on packed city platforms',{skip:!routes},()=>{
  assert.ok(routes&&levelPaths(data));
  const levels=new Levels({platforms:data.platforms,bridges:[]});
  const ground={surface:(x:number,z:number,y:number)=>levels.at(x,z,y)??{kind:'void',blocked:true,y}};
  let stops=0,landings=0,misses=0;
  for(const route of Object.values(routes)) {
    if(route.line==='12') continue;
    for(const [stop,{s,side:doorSide}] of route.stops.entries()) {
      assert.equal(doorSide,1);
      const t={s,doorSide,stop,doors:1,speed:0};
      stops++;
      let found=0;
      for(const d of walk.doors) {
        const p=walk.landing(route,t,ground,d.z);
        assert.ok(p,route.key+' '+stop);
        const rider=walk.board(route,t,p);
        assert.ok(rider && walk.beside(rider));
        if(walk.beside(rider)===d) found++;
        else {
          misses++;
          assert.deepEqual([route.key,route.stops[stop].code,d.z],['6-0','H0807',-11.9]);
        }
      }
      if(found)landings++;
    }
  }
  console.log({stops,landings,alternateDoors:misses});
  assert.equal(stops,landings);
});
