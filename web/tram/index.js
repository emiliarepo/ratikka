import * as THREE from 'three';
import { finishes } from './finishes.js';
import { joint } from './joint.js';
import { dashboard } from './dashboard.js';
import { body } from './body.js';

export function createTram({
  line = '12',
  destination = 'Laajasalo',
  fleetNumber = 611,
  variant = 'X54',
  detail = 'high',
} = {}) {
  const classic = variant === 'Artic',
    low = detail === 'low';
  const lengths = classic ? [8.8, 10, 8.8] : [8.8, 5.15, 6.1, 5.15, 8.8];
  const length = classic ? 27.6 : 34;
  const group = new THREE.Group(),
    doors = [],
    collectors = [],
    joints = [];
  group.name = variant + ' ' + fleetNumber;
  const { materials, daylight, map } = finishes(line, destination, fleetNumber, low);
  let z = -length / 2;
  const sections = lengths.map((length, i) => {
    const section = { length, group: new THREE.Group() };
    section.group.name = 'Section ' + (i + 1);
    section.group.position.z = z + length / 2;
    z += length;
    group.add(section.group);
    body(section, i, lengths.length - 1, materials, low, classic, doors, collectors);
    return section;
  });
  for (let i = 1; i < sections.length; i++) joints.push(joint(sections[i - 1], sections[i], materials.paint, low));
  const screen = low ? null : dashboard(sections[0].group, line, destination, variant);
  function update({ speed = 0, doors: open = 0, doorSide = 1, night = 0, reverse = false, wireHeight = 5.5 } = {}) {
    const f = THREE.MathUtils.clamp(open, 0, 1);
    for (const { g, s, side, t, travel } of doors) {
      if (side !== doorSide) {
        g.position.set(0, 0, 0);
        continue;
      }
      g.position.x = s * 0.111 * Math.min(1, f * 6);
      g.position.z = t * travel * Math.max(0, (f - 0.15) / 0.85);
    }
    screen?.refresh(speed, f, reverse);
    materials.head.color.setHex(reverse ? 0xff2436 : 0xfff9ed);
    materials.tail.color.setHex(reverse ? 0xfff9ed : 0xff2436);
    daylight.value = 1 - 0.91 * night;
    for (const move of collectors) move(wireHeight);
    for (const connect of joints) connect();
  }
  update();
  function dispose() {
    group.traverse((o) => o.geometry?.dispose());
    new Set(Object.values(materials)).forEach((m) => m.dispose());
    map.dispose();
    screen?.dispose();
    group.removeFromParent();
  }
  return {
    group,
    sections,
    length,
    update,
    dispose,
    driverEye: { section: 0, position: new THREE.Vector3(0, 1.816, -2.962), yaw: 0, pitch: -0.17 },
    passengerEye: { section: 0, position: new THREE.Vector3(0.914, 1.525, 0.735), yaw: -1.22, pitch: -0.13 },
  };
}
