import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Box3,Raycaster,Vector3,type Group} from 'three';
import {createKompassFinish,kompassFinishFloor,kompassFronts,kompassShopEdge,compactCompassCentre,compactCompassRing} from '../web/stations/metro/central/kompass-finish.js';
import {eastCompassStart} from '../web/stations/metro/central/compass-side-bank.js';
import {centralBankWorld,centralBankRun,createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js';

const end=37.94, floor=17.8;
type Point=[number,number,number];
const point=(x:number,y:number,z:number)=>new Vector3(x,y,z);
const cast=(group:Group,origin:Point,direction:Point,length:number)=>
    new Raycaster(point(...origin),point(...direction),0,length).intersectObject(group,true);

test('lower Kompass finish adds no collision contract and never spans the main bank well',()=>{
    for(const quality of ['high','light'] as const){
        const art=createKompassFinish(p=>p,{end,floor,quality});
        try {
            assert.deepEqual(Object.keys(art).sort(),['dispose','group']);
            assert.equal(art.group.children.length,3, 'should be three batched visual meshes, not a draw per shop or tile');
            const bounds=new Box3().setFromObject(art.group);
            assert.ok(bounds.min.x>=end-9&&Math.abs(bounds.max.x-end-20)<.13);
            assert.ok(bounds.min.y>=floor-1e-4);
            assert.ok(Math.max(-bounds.min.z,bounds.max.z)<13.2);
            const [east,north,south]=kompassFinishFloor(end);
            assert.ok(east[0]>end&&north[3]<=-3.7&&south[2]>=3.7);
            assert.equal(cast(art.group,[end-2,floor+1,0],[0,-1,0],2).length,0);
            assert.ok(Math.abs(cast(art.group,[end+2,floor+1,0],[0,-1,0],2)[0].point.y-floor-.007)<.00001);
            assert.equal(cast(art.group,[32.7,floor+3.46,-10],[0,0,-1],4).length,0,'A high opening covered');
            assert.equal(cast(art.group,[30.5,floor+3.46,10],[0,0,1],4).length,0,'B high opening covered');
        } finally {art.dispose()}
        assert.equal(art.group.children.length,0);
    }
});
test('photo-backed lower shopfronts are on the correct walls, beyond both moving combs',()=>{
    const [hesburger,kiosk,candy]=kompassFronts;
    assert.equal(hesburger.side,-1);
    assert.equal(kiosk.side,-1);
    assert.equal(candy.side,1);
    assert.ok(kompassFronts.every(f=>end+f.start>39.6&&f.end<eastCompassStart));
    const art=createKompassFinish(p=>p,{end,floor,quality:'light'});
    try {
        const fromRose:Point=[end+compactCompassCentre,floor+1.6,0];
        const span=cast(art.group,fromRose,[0,0,1],14)[0].distance+cast(art.group,fromRose,[0,0,-1],14)[0].distance;
        assert.ok(Math.abs(span-eastCompassStart)<1,'shopfronts and opposing stair banks should frame a square');
        for(const shop of kompassFronts){
            const x=end+(shop.start+shop.end)/2;
            assert.equal(cast(art.group,[x,floor+1.6,0],[0,0,shop.side],kompassShopEdge-.22).length,0);
            assert.ok(cast(art.group,[x,floor+1.6,0],[0,0,shop.side],kompassShopEdge).length>0);
        }
    } finally {art.dispose()}
});

test('the Compass lies midway across the uninterrupted terrazzo between the two stair banks',()=>{
    const [main]=kompassFinishFloor(end);
    assert.ok(compactCompassRing<3&&compactCompassCentre>10&&compactCompassCentre<12&&end+compactCompassCentre+3.74<main[1]);
    const skin=createKompassFinish(p=>p,{end,floor,quality:'high'});
    const stage=createMappedCentralBank('light',true,new Set(['A','B']),true);
    try{
        const view=cast(skin.group,[end+compactCompassCentre,floor+1,0],[0,-1,0],2)[0];
        assert.ok(Math.abs(view.point.y-floor-.007)<.00001,JSON.stringify(view.point));
        // Upper/lower surfaces must not overlap at the old patch edge.
        // Every sampled mosaic, edge and aisle point has one visual hit
        // with a continuous UV and exactly the same 7 mm visual rise.
        for(const x of [end+2.7,end+3.57,end+3.60,end+6.55,end+11.61,end+11.65,end+12.1,end+15.37,end+19.5]){
            const hits=cast(skin.group,[x,floor+1,.27],[0,-1,0],2);
            assert.equal(hits.length,1,JSON.stringify({x,hits:hits.map(h=>h.point.y)}));
            const hit=hits[0];
            assert.ok(Math.abs(hit.point.y-floor-.007)<.00001);
            assert.ok(hit.uv&&Math.abs(hit.uv.x-(x-end+9)/29)<.000001&&Math.abs(hit.uv.y-(.27+13.2)/26.4)<.000001);
        }
        const [x,y,z]=centralBankWorld([centralBankRun+compactCompassCentre,floor,0]);
        const measured=stage.contact.floor([x,y,z],x,z);
        assert.ok(measured!==undefined&&measured-y<=.0041,JSON.stringify({x,y,z,measured}));
        const artRay=(q:Point,d:Point,length:number)=>cast(skin.group,q,d,length);
        // Above original player route only; no decorative face in the
        // A/B passes or the actual moving escalator/comb and no extra
        // per-coffer meshes in the shipping room.
        assert.equal(skin.group.children.length,3);
        assert.equal(artRay([end-1,floor+2,0],[0,-1,0],2).length,0);
        assert.equal(artRay([end-.2,floor+2,-4],[.7,0,-.35],2.8).length,0);
        for(const d of [-6.3,6.3]){
            const hits=artRay([end+6.54,floor+3.9,d],[0,1,0],.85);
            assert.ok(hits.length&&hits.every(f=>f.point.y>floor+4.5));
        }
    }finally{
        skin.dispose();stage.dispose();
    }
});
