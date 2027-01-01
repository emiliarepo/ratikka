import {caption} from '../web/ui/caption.js'
import {tell} from '../web/ui/title.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {journeyCommand} from '../web/ui/journey-command.js'
import {HUD} from '../web/ui/hud.js'
import {createCompassLifts} from '../web/stations/metro/central/compass-side-bank.js'
import {centralBankRun,centralBankWorld} from '../web/stations/metro/central/mapped-bank.js'
import {advanceWalkSupport} from '../web/stations/parts/access/walk-surface.js'
import {kalaStreetGroup} from '../web/stations/metro/admission/native-kalasatama.js'
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { MetroClient } from '../web/scene/metro-client.js';
import { MetroJourney, type MappedStationWalk } from '../web/travel/metro/journey.js';
import { kalaWorld } from '../web/stations/metro/kalasatama/street-a.js';
const station={central:'1000103',university:'1000104',kala:'1000107'};
function fakeDOM(t: TestContext){
    const elements=new Map();
    class Element {
        dataset={}; style={}; innerHTML=''; textContent=''; hidden=false;
        classList={toggle(){},add(){},remove(){}};
        querySelector(){return get('selector');}
        setAttribute(){}
        replaceChildren(...parts:unknown[]){this.textContent=parts.filter(p=>typeof p==='string').join('')}
    }
    const get=(id: string)=>{
        if(!elements.has(id))elements.set(id,new Element());
        return elements.get(id);
    };
    const context={getElementById:get,body:get('body'),createElement(){
        return {getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:160}),createImageData:(w: number,h: number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),getImageData:(_x: number,_y: number,w: number,h: number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)})},{get:(v,k)=>Reflect.get(v,k)??(()=>{})})};
    }};
    for(const [key,value] of Object.entries({Element,HTMLElement:Element,HTMLButtonElement:Element,document:context})){
        Object.defineProperty(globalThis,key,{value,configurable:true});
        t.after(()=>Reflect.deleteProperty(globalThis,key));
    }
    return get;
}
test('a spoken reply leaves time to read the rest of a driving instruction',t=>{
    const node=fakeDOM(t)
    t.mock.timers.enable({apis:['setTimeout']})
    tell('The car blocks the track. Ring the bell, then report it.',4200)
    t.mock.timers.tick(500)
    caption('Joo joo, kuullaan! / Ja ja, vi hör!',4.5)
    assert.equal(node('notice').hidden,false)
    t.mock.timers.tick(3700)
    assert.equal(node('notice').hidden,true)
    assert.equal(node('speech-caption').hidden,false)
    t.mock.timers.tick(800)
    assert.equal(node('speech-caption').hidden,true)
})

test('without a Metro world the existing E/T/R tram actions are never intercepted', () => {
    const stage = {restrictedNativeMetro: true};
    const client = Object.assign(Object.create(MetroClient.prototype), {app: {stage, playing: true}});
    for (const action of ['transfer', 'board', 'wait', 'reverse', 'doors']) assert.equal(client.action(action), false);
});

test('a Metro ride readies the whole of its own train before the cover lifts, sealed or not',async()=>{
    for(const sealed of [true,false]){
        const asked:unknown[]=[],group={},network={car:undefined as unknown,sealedStart:()=>sealed,journey:{start(){}}}
        const app={loading:false,shift:null,save(){},calm(){},done:undefined as Promise<void>|undefined,
            loadJourney(_:string,work:()=>Promise<void>){return app.done=work()},
            stage:{hold:{end(){}},display:{},async openAllStations(){},async prepareStreets(...args:unknown[]){asked.push(args)}}}
        const client:MetroClient=Object.assign(Object.create(MetroClient.prototype),{app,network,
            async preparePosition(){},occupy(){},
            // The train exists from the first picture on.
            async settle(){network.car={model:{group}}}})
        client.launch({mode:'drive',direction:1,index:0,time:43200})
        await app.done
        assert.deepEqual(asked,[[sealed,group]])
        assert.equal((asked[0] as unknown[])[1],group)
    }
})

test('Central A and inclined B reach either other floor in one ride',t=>{
    fakeDOM(t)
    const bank=createCompassLifts((s,d)=>centralBankWorld([centralBankRun+s,17.8,d]))
    t.after(()=>bank.dispose())
    for(const [x,y,z,offset] of [[-319.65,4.14,-86.35,-.84],[-315.7,4.2,-28.75,.81]]){
        const p={x,y,z:z+offset,bearing:0,pitch:0}
        const lift=(apply?:boolean)=>bank.contact.interaction?.([p.x,p.y,p.z],apply)
        const named=new Map([[y,'street'],[-4.2,'Metro'],[-.8,'station tunnel']])
        for(const [presses,floor] of [[1,-.8],[2,y],[2,-4.2],[2,-.8],[1,-4.2],[1,y]]){
            for(let i=0;i<presses;i++){
                assert.match(lift()!.label,i?/^Change to /:/^Ride to /)
                if(i===presses-1)assert.ok(lift()!.label.endsWith(' to '+named.get(floor)))
                assert(lift(true)?.handled)
            }
            for(let i=0;i<30*60;i++){
                advanceWalkSupport(bank.contact,p,1/60)
                if(i===160)assert.equal(lift(),undefined,'the doors are closing')
            }
            assert(Math.abs(p.y-floor)<.001,JSON.stringify({x,floor,y:p.y}))
        }
    }
})

test('The shared prompt rides to every floor and stays empty in between',{skip:!geometryDir},t=>{
    const node=fakeDOM(t)
    const {service,data}=geometry([])
    const redi=kalaStreetGroup.build('light',data.stations,{vuorikatuCover:false})[0]
    const central=createCompassLifts((s,d)=>centralBankWorld([centralBankRun+s,17.8,d]))
    t.after(()=>{redi.dispose();central.dispose()})
    for(const [id,door,[x,y,z],middle,bottom] of [
        [station.kala,redi,kalaWorld([31.3,13.3,-3.86]),8.12,3.19],
        [station.central,central,[-319.65,4.14,-86.35],-.8,-4.2],
        [station.central,central,[-315.7,4.2,-28.75],-.8,-4.2]
    ] as const){
        const j=new MetroJourney(service,[],undefined,new Map<string,MappedStationWalk>([[id,door]]))
        j.start({mode:'walk',direction:0,index:service.routes[0].stops.findIndex(s=>s.station===id),time:43200})
        Object.assign(j.person,{x,y,z})
        const metro={shared:true,journey:j}
        const game={mode:'walk'}
        const hud=new HUD({metro,playing:true,settings:{touch:false},stage:{game,lens:{}},
            input:{draw(){},keyFor:()=>'E',axes:{power:0}}} as unknown as ConstructorParameters<typeof HUD>[0])
        for(const [presses,target] of [[1,middle],[1,bottom],[1,y],[2,bottom]]){
            hud.refresh()
            assert.equal(node('prompt').hidden,false)
            assert.equal(node('prompt').dataset.do,'transfer')
            assert.equal(node('prompt-key').textContent,'E')
            for(let i=0;i<presses;i++){
                assert.match(node('prompt-label').textContent!,i?/^Change to /:/^Ride to /)
                assert.deepEqual(journeyCommand('transfer',game as Parameters<typeof journeyCommand>[1],{...metro,stepOff:()=>false}),{})
                hud.refresh()
                assert.equal(node('prompt').hidden,false)
            }
            for(let i=0;i<20*15;i++){
                j.advance(1/15,{})
                if(i!==60)continue
                hud.refresh()
                assert.equal(node('prompt').hidden,true)
            }
            assert(Math.abs(j.person.y-target)<.001,JSON.stringify({id,x,target,y:j.person.y}))
        }
    }
})
