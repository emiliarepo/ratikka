import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three';
import {hydrate,localSurface} from '../web/town/ground/spatial.js';
import {centralBankRun,centralBankWorld,centralCompassDry,centralCompassSeaCut,createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js';
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js';
import {centralSeaCut} from '../web/stations/metro/central/upper-access.js';
import {geometryDir} from './fixtures/metro-geometry.mjs';

type Point=[number,number,number];
const at=(s:number,d:number)=>centralBankWorld([centralBankRun+s,22.2,d]);
const dry=(s:number,d:number)=>{const [x,,z]=at(s,d);return centralCompassDry(x,z)};
const aPose={x:-311.69040415418675,y:-.800000011920929,z:-71.00127905493535,bearing:2.1959999999999993,pitch:-.048};
const camera=new PerspectiveCamera(66,1320/820,.14,8000);
camera.position.set(aPose.x,aPose.y+1.657,aPose.z);
camera.rotation.set(aPose.pitch,-aPose.bearing,0,'YXZ');
camera.updateMatrixWorld(true);
const eye=(x:number,y:number)=>{
    const cast=new Raycaster();
    cast.setFromCamera(new Vector2(2*x/1320-1,1-2*y/820),camera);
    cast.near=.14;cast.far=120;
    return cast;
};
test('only the authored, dry shared Compass footprint discards the Baltic Sea, only with A and B',()=>{
    for(const [s,d] of [[-8.99,0],[19.99,0],[0,13.19],[0,-13.19],[-4.810,-9.812],[-5.185,-8.723],[6.181,5.687]])assert.ok(dry(s,d));
    for(const [s,d] of [[-9.01,0],[20.01,0],[0,13.21],[0,-13.21],[-10,-14],[22,6]])assert.ok(!dry(s,d));
    const solo=createCentralStreetPortals('light',false);
    const dual=createCentralStreetPortals('light',true,true);
    try{
        assert.equal(solo[0].seaCut?.(),centralSeaCut());
        assert.equal(dual[0].seaCut?.(),centralSeaCut()+centralCompassSeaCut());
        assert.ok(!dual[1].seaCut?.()?.includes(centralCompassSeaCut()));
        assert.ok(!centralCompassDry(-317,-93),'A’s exterior street threshold must remain outside the new cut');
        assert.ok(!centralCompassDry(-325,-47),'Kaivokatu tram surface remains outside the Compass cut');
        for(const [px,py] of [[320,580],[655,615],[975,573]]){
            const cast=eye(px,py),p=cast.ray.at((.2-cast.ray.origin.y)/cast.ray.direction.y,new Vector3());
            assert.ok(centralCompassDry(p.x,p.z),p.toArray().join(','));
        }
    }finally{for(const d of [...solo,...dual])d.dispose()}
});
test('the finite addition is underneath the exact archived road deck, not at any visible shoreline',{skip:!geometryDir},()=>{
    const tiles=new Map<string,ReturnType<typeof hydrate>>();
    const ys:number[]=[];
    for(let i=0;i<=55;i++)for(let j=0;j<=66;j++){
        const s=-8.999+i*28.998/55,d=-13.199+j*26.398/66;
        const [x,,z]=at(s,d),key=Math.floor(x/192)+'_'+Math.floor(z/192);
        if(!tiles.has(key))tiles.set(key,hydrate(JSON.parse(gunzipSync(readFileSync(join(geometryDir!,'tiles',key+'.rc'))).toString())));
        const sample=localSurface(tiles.get(key)!,x,z);
        assert.ok(centralCompassDry(x,z));
        assert.ok(Number.isFinite(sample.y)&&sample.y>3.24,JSON.stringify({x,z,sample}));
        ys.push(sample.y);
    }
    assert.equal(ys.length,3752);
});
for(const quality of ['high','light'] as const)test('the witnessed A shoulder street rays hit the bounded backing while ordinary routes retain exact support: '+quality,()=>{
    const sides=new Set(['A','B'] as const),stock=createMappedCentralBank(quality,true,sides,true,false),
          dryHall=createMappedCentralBank(quality,true,sides,true,true);
    const g=dryHall.group.children.find(c=>c.name.includes('dry upper Compass backing'))!;
    try{
        assert.ok(g);
        dryHall.group.updateMatrixWorld(true);
        for(const [px,py] of [[110,252],[260,304]]){
            const cast=eye(px,py),hit=cast.intersectObject(g,true)[0];
            assert.ok(hit&&hit.point.y<3.11,JSON.stringify({px,py,hit:hit?.point.toArray()}));
        }
        for(const [s,d] of [[32.25,-13.2],[30.1,13.2]]){
            const lo=centralBankWorld([s,22.85,d-.9]),hi=centralBankWorld([s,22.85,d+.9]);
            const origin=new Vector3(...lo),vec=new Vector3(...hi).sub(origin),dist=vec.length();
            assert.equal(new Raycaster(origin,vec.normalize(),.01,dist).intersectObject(g,true).length,0,'no cover in named A/B aperture');
        }
        // The original static and moving providers must agree even for
        // coordinate samples outside the plausible walkable tread lanes.
        let checked=0;
        for(const y of [17.8,21.2])for(let s=-8.8;s<=19.9;s+=.39)for(let d=-13;d<=13;d+=.37){
            const p:Point=centralBankWorld([centralBankRun+s,y,d]),to:Point=centralBankWorld([centralBankRun+s+.3,y,d+.21]);
            const check=(b:typeof stock)=>[b.contact.floor(p,p[0],p[2]),b.contact.obstructed(p,to),b.contact.carry?.(p),b.renderedFloor(p,p[0],p[2])];
            assert.deepEqual(check(stock),check(dryHall),JSON.stringify({s,y,d}));
            checked++;
        }
        assert.ok(checked>7500,String(checked));
    }finally{stock.dispose();dryHall.dispose()}
});
