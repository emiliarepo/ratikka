import {startNativeDoorEye} from '../web/metro/access/native-door-eye.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createM300,
  createMetroTrain,
  M300_DOORS,
  M300_LENGTH,
  M300_WIDTH,
  M300_FLOOR,
  M300_DOOR_WIDTH,
} from '../web/metro/m300/index.js';

const straight = { pose: (s: number) => ({ x: s, y: 0, z: 0, tx: 1, tz: 0 }) };
function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 0.00001, `${a} vs ${b}`);
}
for (const detail of ['near', 'far'] as const) {
  test(`M300 ${detail} envelope and boarding positions`, () => {
    const train = createM300({ detail });
    train.update(straight, 10);
    const bounds = new T.Box3().setFromObject(train.group, true);
    close(bounds.min.x, 10 - M300_LENGTH / 2);
    close(bounds.max.x, 10 + M300_LENGTH / 2);
    close(bounds.min.y, 0);
    close(bounds.max.y, 3.7);
    close(bounds.min.z, -M300_WIDTH / 2);
    close(bounds.max.z, M300_WIDTH / 2);
    assert.equal(M300_DOORS.length, 12);
    for (const [i, s] of M300_DOORS.entries()) {
      const p = train.door(i, 'right');
      close(p.x, 10 + s);
      close(p.y, M300_FLOOR);
      close(p.z, 1.6);
      close(train.door(i, 'left').z, -1.6);
      close(s, -M300_DOORS[11 - i]);
    }
    assert.throws(() => train.door(-1, 'right'), RangeError);
    train.dispose();
  });
  test(`M300 ${detail} opens all twelve apertures on only the selected side`, () => {
    const train = createM300({ detail });
    for (const [side, amount] of [
      ['left', 1],
      ['right', 0.5],
      ['right', 1],
      ['left', 0],
    ] as const) {
      train.update(straight, 0, amount, side);
      train.group.updateMatrixWorld();
      for (const [i, s] of M300_DOORS.entries())
        for (const direction of [-1, 1]) {
          const selected = direction === (side === 'right' ? 1 : -1);
          for (const offset of [-0.49, -0.1, 0.1, 0.49]) {
            const ray = new T.Raycaster(
              new T.Vector3(s + offset * M300_DOOR_WIDTH, 1.54, direction * 2),
              new T.Vector3(0, 0, -direction),
              0,
              0.68,
            );
            const clear = !ray.intersectObject(train.group).length;
            assert.equal(
              clear,
              selected && Math.abs(offset) < amount / 2,
              `door ${i} at ${offset}, side ${direction}, ${amount}`,
            );
          }
        }
    }
    train.dispose();
  });
}
test('cab, seats and doors follow separate rigid car chords on a rising curve', () => {
  const train = createM300();
  const curve = {
    pose: (s: number) => ({
      x: 200 * Math.sin(s / 200),
      y: s * 0.03,
      z: 200 * (1 - Math.cos(s / 200)),
      tx: Math.cos(s / 200),
      tz: Math.sin(s / 200),
    }),
  };
  train.update(curve, 0);
  const cab = train.cab(),
    rear = train.door(0, 'right'),
    front = train.door(11, 'right');
  close(cab.tx, Math.cos(33.11 / 200));
  close(cab.tz, Math.sin(33.11 / 200));
  close(rear.tz, -front.tz);
  assert.ok(cab.y > 3.7 && cab.y < 3.9);
  assert.ok(train.seat().y > 3 && train.seat().y < 3.3);
  const a = train.seat('left'),
    b = train.seat('right');
  close(Math.hypot(a.x - b.x, a.z - b.z), 2.34);
  close(Math.hypot(front.x - cab.x, front.y - cab.y, front.z - cab.z), Math.hypot(1.6, 1.42, 3.16));
  train.dispose();
});
const driving = {
  speed: 15,
  limit: 20,
  distance: 210,
  doors: 0,
  power: 1,
  brake: 0,
  clock: 86400,
  stop: 'Kamppi',
  ready: true,
};

for (const stock of ['M100', 'M200', 'M300'] as const) {
  test(stock+' disposal removes the train and releases shared resources once', () => {
    const train = createMetroTrain({stock}),
      scene = new T.Scene();
    scene.add(train.group);
    train.desk(driving);
    const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
    train.group.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return;
      resources.add(obj.geometry);
      resources.add(obj.material);
      if (obj.material instanceof T.MeshBasicMaterial && obj.material.map) resources.add(obj.material.map);
    });
    assert.ok([...resources].some((r) => r instanceof T.Texture));
    let released = 0;
    for (const r of resources) r.addEventListener('dispose', () => released++);
    train.dispose();
    assert.equal(released, resources.size);
    assert.equal(scene.children.length, 0);
  });

  test(stock+' desk moves the controller independently of digit updates and reuses the atlas', () => {
    const train = createMetroTrain({stock});
    train.desk(driving);
    const controller = train.group.getObjectByName(stock+' controller');
    const panel = train.group.getObjectByName(stock+' instruments');
    assert.ok(controller && controller.rotation.x < 0);
    assert.ok(panel instanceof T.Mesh && panel.material instanceof T.MeshBasicMaterial);
    const atlas = panel.material.map;
    assert.ok(atlas);
    const version = atlas.version;
    const uv = panel.geometry.getAttribute('uv');
    const initial = uv.version;
    const position = panel.geometry.getAttribute('position');
    const release = position.array.slice();
    train.desk({ ...driving, power: 0, brake: 1, clock: 1, speed: 15.01 });
    assert.ok(controller.rotation.x > 0);
    assert.equal(uv.version, initial);
    if(stock!=='M300')assert.notDeepEqual(position.array,release);
    for (const change of [{ speed: 1 }, { distance: 1 }, { limit: 1 }, { doors: 0.1 }, { ready: false }, { clock: 60 }]) {
      const before = uv.array.slice();
      train.desk({ ...driving, ...change });
      assert.notDeepEqual(uv.array, before);
      train.desk(driving);
    }
    assert.equal(atlas.version, version);
    train.desk({ ...driving, stop: 'Pasila' });
    assert.equal(atlas.version, version + 1);
    train.dispose();
  });

  test(stock+' far traffic never constructs the desk', () => {
    const train = createMetroTrain({ stock, detail: 'far' });
    train.desk(driving);
    assert.equal(train.group.getObjectByName(stock+' instruments'), undefined);
    assert.equal(train.group.getObjectByName(stock+' controller'), undefined);
    train.dispose();
  });
}

test('a physical passenger eye remains in the selected carriage through its own aligned doorway', () => {
  const t=createM300(), f=new T.Vector3(0.97,.06,.222);
  const route={pose:(s:number)=>({x:s*f.x,y:4+s*f.y,z:s*f.z,tx:f.x,tz:f.z})};
  try{
    t.update(route,501);
    for(const i of M300_DOORS.keys()){
      const doorLeft=t.door(i,'left'),doorRight=t.door(i,'right'),eye=t.passengerDoorEye(i);
      const mid=new T.Vector3((doorLeft.x+doorRight.x)*.5,(doorLeft.y+doorRight.y)*.5,(doorLeft.z+doorRight.z)*.5);
      const delta=new T.Vector3(eye.x,eye.y,eye.z).sub(mid);
      close(delta.length(),1.58);
      close(delta.dot(f.clone().normalize()),0);
      close(delta.x*f.z-delta.z*f.x,0);
      assert(eye.y>mid.y+1.55);
    }
    const old=t.seat(),actual=t.passengerDoorEye(M300_DOORS.indexOf(-11.055));
    assert(Math.hypot(old.x-actual.x,old.z-actual.z)>35);
    assert.throws(()=>t.passengerDoorEye(-1),RangeError);
  }finally{t.dispose()}
});

test('boarding and alighting the actual native door preserve the view and move through the same threshold on every frame rate',()=>{
  const from=new T.PerspectiveCamera(),end=new T.PerspectiveCamera();
  from.position.set(210,13.3,-1922.86);
  from.rotation.set(-.048,1.6,0,'YXZ');
  end.position.set(210,13.22,-1920);
  end.quaternion.copy(from.quaternion);
  for(const hz of [15,30,60,120])for(const reverse of [false,true]){
    const a=reverse?end:from,b=reverse?from:end;
    const transfer=startNativeDoorEye(a,b);assert(transfer);
    let last=a.position.clone(),worst=0,done=false;
    const sign=Math.sign(b.position.z-a.position.z);
    for(let n=0;n<hz*2&&!done;n++){
      const next=b.clone();
      done=transfer.step(next,1/hz);
      const d=next.position.clone().sub(last);
      assert(Math.abs(d.x)<1e-9,'never changes cars or advances along the train');
      assert(d.z*sign>=-1e-9,'monotone through door');
      assert(Math.abs(next.quaternion.dot(a.quaternion))>1-1e-12,'preserves look absent user input');
      worst=Math.max(worst,d.length());
      last=next.position.clone();
    }
    assert(done);assert(last.distanceTo(b.position)<1e-9);
    assert(worst<.317, 'continuous physical camera motion: '+worst);
  }
  const wrong=end.clone();wrong.position.x+=40;
  assert.equal(startNativeDoorEye(from,wrong),undefined);
});
