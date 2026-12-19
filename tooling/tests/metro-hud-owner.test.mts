import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { Scene } from 'three';
import { MetroClient } from '../web/metro/client.js';
import { MetroJourney, type MappedStationWalk } from '../web/metro/journey.js';
import { metroService, metroEastCabPractice } from '../web/metro/service.js';
import { kalaGround, kalaWorld } from '../web/metro/kalasatama/street-a.js';
import { kalaNorthLift } from '../web/metro/kalasatama/north-lift.js';
import { StreetPortals } from '../web/metro/access/street-portal.js';
import { bindNativeStreetDoors, nativeStreetAdmission } from '../web/metro/access/native-activation.js';
import { selectedNativeStreetRelease } from '../web/metro/access/native-release-config.js';
import { registerNativeStreetRenderers } from '../web/metro/access/native-renderer.js';
import { releasedMetroFiles } from '../web/metro/east-access/release.js';
import { activateReleasedEast, nativeStreetPair } from '../web/metro/east-access/contract.js';
const path=process.env.RATIKKA_HUD_EXACT_PACKAGE;
const revision='0ace47000d2876eced4d77f5a7dcd498dd12c8f59c17ce484c4bb4825d994a0d';
const appSource='870f80acde85112eb5279273bde700b7066fac5d3555293107fd2b6169e831bd';
const station={central:'1000103',university:'1000104',kala:'1000107'};
const entrance={central:'n189437356',kala:'n1721173720'};
const sha=(bytes: Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
function fakeDOM(t: TestContext){
    const elements=new Map();
    class Element {
        dataset={}; style={}; innerHTML=''; textContent='';
        classList={toggle(){},add(){},remove(){}};
        querySelector(){return get('selector');}
        setAttribute(){}
    }
    const get=(id: string)=>{
        if(!elements.has(id))elements.set(id,new Element());
        return elements.get(id);
    };
    const context={getElementById:get,body:get('body'),createElement(){
        return {getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:160}),createImageData:(w: number,h: number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),getImageData:(_x: number,_y: number,w: number,h: number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)})},{get:(v,k)=>Reflect.get(v,k)??(()=>{})})};
    }};
    for(const [key,value] of Object.entries({HTMLElement:Element,document:context})){
        Object.defineProperty(globalThis,key,{value,configurable:true});
        t.after(()=>Reflect.deleteProperty(globalThis,key));
    }
    return get;
}
async function makeExact(t: TestContext){
    assert(path);
    const root=path,node=fakeDOM(t), read=(name: string)=>readFileSync(join(root,name==='release.json'?name:'city/'+name));
    assert.equal(sha(read('release.json')),revision);
    assert.equal(sha(read('metro-world.rc')),'627b9f14415a2652d9838aa9e3bfe854da9a646cd98f2a79eaef66e5594a2cc4');
    const files=await releasedMetroFiles(revision,appSource,async name=>Uint8Array.from(read(name)).buffer);
    assert(files,'stock admission accepts the exact original app and city bytes');
    const data=await activateReleasedEast(files),placement={hostname:'ratikka.test',search:''};
    const {contract,build}=selectedNativeStreetRelease,stamp={revision,appSource};
    const admit=nativeStreetAdmission(placement,stamp,nativeStreetPair(data),contract,data.stations);
    assert.equal(admit.mode,'public');
    const doors=bindNativeStreetDoors(admit.doors,build('light',data.stations,{vuorikatuCover:false},admit.doors));
    const portals=new StreetPortals(doors,new Set(data.stations.map(s=>s.id)),new Set(admit.doors.map(d=>d.surfaceKey)),
        new Set(admit.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
        new Set(admit.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)));
    const scene=new Scene();
    assert.equal(registerNativeStreetRenderers(portals,scene,data,placement,stamp,contract),6);
    for(const door of doors)scene.add(door.group);
    const central=doors.find(d=>d.entrance===entrance.central);
    const kala=doors.find(d=>d.entrance===entrance.kala);
    assert(central&&kala);
    const mapped=new Map<string,MappedStationWalk>([[station.kala,{contact:kala.contact,contains:at=>kala.contains(at),platformDeckAt:kala.platformDeckAt,
        blocksNativePlatformAt:kala.blocksNativePlatformAt}]]);
    const service=metroService(data),j=new MetroJourney(service,[],undefined,mapped);
    const app={playing:true,settings:{},stage:{scene,restrictedNativeMetro:true,streetAccess:{portals},camera:{rotation:{x:-.1,y:.33}}},
        pages:{map:{entrances:()=>[]}},input:{draw(){},clear(){}},save(){},start(){assert.fail('no alternate scene or street teleport');}};
    const client=Object.assign(Object.create(MetroClient.prototype),{app,data,streetSession:true,nativeCentralStreet:central,
        separateCabPractice:true,buttons:'',hud:node('hud'),world:{journey:j,view:'saloon',choose(v: string){this.view=v;},reset(){}}});
    assert.equal(client.nativePassengerOwners(central)?.destination,kala);
    const controls=()=>{client.update();return node('metro-actions').innerHTML;};
    const route=service.routes[0],i=route.stops.findIndex(s=>s.station===station.central),
        k=route.stops.findIndex(s=>s.station===station.kala),near=route.stops.findIndex(s=>s.station===station.university);
    const next=route.next(i,302445,undefined,'M1');
    const frame=(index: number,clock=next.run.calls[index].depart+next.offset-4)=>route.sample(next.run,clock,next.offset);
    const foot=(index: number,door=-11.055)=>{
        const f=frame(index),p=route.pose(f.s+door),side=route.stops[index].side==='left'?1:-1;
        return {x:p.x+2.86*side*p.tz,y:route.stations[index].platform[0][1],z:p.z-2.86*side*p.tx};
    };
    function walk(boardable: boolean){
        j.start({mode:'walk',direction:0,index:i,time:boardable?next.depart-4:next.depart-30});
        Object.assign(j.person,boardable?foot(i):{x:j.station.entrances[0].landing[0],z:j.station.entrances[0].landing[2]});
    }
    function arrive(index: number,clock=next.run.calls[index].depart+next.offset-4){
        j.clock=clock;
        j.train=frame(index,clock);
        assert.equal(j.train.stop,index);
        j.station=route.stations[index];
    }
    return {node,client,controls,j,data,app,doors,central,kala,scene,route,i,k,near,walk,arrive,next};
}
test('exact original Central never renders or dispatches in-place Wait/Street exits; a valid real open train remains boardable',{skip:!path},async t=>{
    const {client,j,walk,controls,central}=await makeExact(t);
    walk(false);
    assert(j.exitDistance()<3&&j.next(0),'the incident cue triggers are both present');
    assert.doesNotMatch(controls(),/Street exits|Wait for train|Other platform|Board train/);
    const feet={...j.person},clock=j.clock;
    for(const cmd of ['exits','wait','reverse','metro-stop','transfer','board']){
        assert(client.action(cmd));
        assert.deepEqual(j.person,feet);
        assert.equal(j.clock,clock);
    }
    walk(true);
    assert(j.canBoard(true),'actual open M1 sill');
    assert.match(controls(),/Board train/);
    client.nativeCentralStreet=undefined;
    assert.doesNotMatch(controls(),/Board train/);
    assert(client.action('transfer')&&j.walking);
    client.nativeCentralStreet=central;
    assert(client.action('transfer')&&!j.walking);
    assert(j.nativeRideDoor);
    assert.match(j.nativeRideDoor.runId,/31M1/);
    assert.equal(client.nativePassengerTrip.origin,central);
});
test('exact native east alight uses current directional receiver for both cues and key; intermediate foot alone cannot alight',{skip:!path},async t=>{
    const {node,client,j,controls,walk,arrive,near,k,kala,scene}=await makeExact(t);
    walk(true); assert(client.action('board')&&!j.walking);
    arrive(near);
    assert(j.nativeAlightFoot(),'University has a real rail-aligned foot but no independent receiver for this trip');
    assert.doesNotMatch(controls(),/Step off/);
    assert(client.action('transfer')&&!j.walking);
    const exact=j.nativeRideDoor;
    arrive(k);
    assert(j.nativeKalaArrival(kala));
    const frame=j.train; assert(frame);
    for(const changed of [{speed:.001},{doors:.93},{offset:frame.offset+1}]){
        j.train={...frame,...changed};
        assert.doesNotMatch(controls(),/Step off/);
        assert(client.action('transfer')&&!j.walking);
        assert.equal(j.nativeRideDoor,exact);
    }
    j.train=frame;
    j.direction=1;
    assert.doesNotMatch(controls(),/Step off/);
    assert(client.action('transfer')&&!j.walking);
    j.direction=0;
    kala.group.removeFromParent();
    assert.doesNotMatch(controls(),/Step off/);
    assert(client.action('transfer')&&!j.walking);
    scene.add(kala.group);
    client.world.view='cab';
    assert.doesNotMatch(controls(),/Step off/);
    assert.match(node('metro-hint').textContent,/Switch to the door view/);
    assert(client.action('transfer')&&!j.walking);
    client.world.view='saloon';
    assert.match(controls(),/Step off/);
    const time=j.clock,arrival=j.nativeAlightFoot(); assert(arrival);
    const {foot}=arrival;
    assert(client.action('transfer')&&j.walking);
    assert.equal(j.clock,time);
    assert.equal(j.person.y,foot.y);
    assert.equal(j.person.bearing,-.33);
    assert.equal(client.sourceNativeWalk,'kala-a');
    assert.equal(client.nativePassengerTrip,undefined);
});
test('missing the same-world receiver does not auto-eject at terminus; ordinary scheduled Ride and Cab Practice stay separate',{skip:!path},async t=>{
    const {node,client,j,controls,walk,arrive,route,next,i,k,data}=await makeExact(t);
    walk(true); assert(client.action('transfer')&&!j.walking);
    const last=route.stops.length-1;
    const until=next.run.calls[last].depart+next.offset-3.5;
    arrive(last,until);
    assert(j.canAlight(),'this is a physical floor; legacy auto-eject would accept it');
    j.advance(.25,{});
    assert.equal(j.mode,'ride');
    assert.equal(j.arrived,false);
    assert.doesNotMatch(controls(),/Step off/);
    assert.equal(client.action('transfer'),true);
    assert.equal(j.mode,'ride');
    assert.match(node('metro-hint').textContent,/Pause, return to the main menu, then Continue from your last street save/);
    // Stay in the actual scheduled consist beyond its final departure.
    // A denied street transfer must not write or replace the outdoor save.
    j.advance(6,{});
    assert.equal(j.train?.stop,undefined);
    assert.doesNotMatch(controls(),/Step off/);
    assert.match(node('metro-hint').textContent,/Pause, return to the main menu, then Continue from your last street save/);
    assert.equal(client.save(),null);
    const ordinary=new MetroJourney(metroService(data),[]);
    client.streetSession=false;
    client.nativePassengerTrip=undefined;
    client.world.journey=ordinary;
    ordinary.start({mode:'ride',time:next.depart-4,direction:0,index:i,line:'M1'});
    const sched=ordinary.train; assert(sched);
    ordinary.train=route.sample(sched.run,sched.run.calls[k].depart+sched.offset-4,sched.offset);
    assert.match(controls(),/Step off/);
    assert(client.action('transfer')&&ordinary.walking);
    ordinary.start({mode:'ride',time:next.depart-4,direction:0,index:i,line:'M1'});
    ordinary.clock=ordinary.train.run.calls[last].depart+ordinary.train.offset-3.5;
    ordinary.train=route.sample(ordinary.train.run,ordinary.clock,ordinary.train.offset);
    ordinary.advance(.25,{});
    assert.equal(ordinary.arrived,true);
    const practice=new MetroJourney(metroEastCabPractice(data),[]);
    practice.start({mode:'drive',time:next.depart-4,direction:0,index:i,line:'M1'});
    client.world.journey=practice;
    assert.equal(client.inPublicCabPractice,true);
    assert.doesNotMatch(controls(),/Leave the driver|Board train|Wait for train/);
});

test('restricted native Kalasatama still renders and operates its real north lift with E',{skip:!path},async t=>{
    const {client,j,controls,k,kala}=await makeExact(t);
    j.start({mode:'walk',direction:1,index:j.service.routes[1].stations.findIndex(s=>s.id===station.kala),time:43200});
    const [x,y,z]=kalaWorld([-24.86,kalaGround,kalaNorthLift.v]);
    Object.assign(j.person,{x,y,z});
    client.nativeCentralStreet=undefined;
    client.sourceNativeWalk='kala-a';
    assert(j.service.routes[0].stations[k].id===station.kala);
    const cue=kala.contact.interaction?.([x,y,z]); assert(cue?.label==='Call north lift');
    assert.match(controls(),/Call north lift/);
    assert(client.action('transfer'));
    assert.deepEqual([j.person.x,j.person.y,j.person.z,j.clock],[x,y,z,43200]);
    assert.notEqual(kala.contact.interaction?.([x,y,z])?.label,'Call north lift');
});
test('without a Metro world the existing E/T/R tram actions are never intercepted', () => {
    const stage = {restrictedNativeMetro: true};
    const client = Object.assign(Object.create(MetroClient.prototype), {app: {stage, playing: true}});
    for (const action of ['transfer', 'board', 'wait', 'reverse', 'doors']) assert.equal(client.action(action), false);
});
