import * as T from 'three';
import { contactShade } from '../../render/dress.js';
import { SHADES } from '../../stations/parts/platforms/illumination.js';
import type { Point } from '../../stations/parts/platforms/frame.js';
import { cleared } from '../people/clear.js';
import type { Dress, StreetPerson } from '../people/index.js';
import type { Bodies } from './bodies.js';
import type { CrowdFrame, Person, pose } from './cast.js';

export interface Gesture {
  left?: Point;
  right?: Point;
  look?: number;
  nod?: number;
  lean?: number;
  bob?: number;
  coat?: number;
  scarf?: number;
  cap?: number;
  headphones?: boolean;
  singing?: number;
  /** Clothes or a bag of a certain kind, in the colours above. */
  wear?: Dress['kind'] | 'inspector';
  trousers?: number;
}

export type Rig = ReturnType<typeof rigs>;

const HIP = 0.887;
const charcoal = 0x23242c,
  cream = 0xece1cb;

function fabric(high: boolean) {
  const n = high ? 10 : 7;
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (const [h, r, shade] of [
    [-0.5, 0, 0.4],
    [-0.44, 0.81, 0.56],
    [-0.32, 1, 0.68],
    [0.31, 0.95, 0.9],
    [0.43, 0.78, 1],
    [0.5, 0, 1.08],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        c = shade * (0.85 + 0.22 * Math.cos(a + 0.7));
      const k = positions.length / 3,
        j = k + 1 - (i === n - 1 ? n : 0);
      positions.push(0.5 * r * Math.sin(a), h, 0.5 * r * Math.cos(a));
      colors.push(c, c, c);
      if (k >= n) indices.push(k - n, j - n, k, k, j - n, j);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/** Things in the hands and shadows on the floor. `bodies` draws the people themselves. */
export function rigs(count: number, high: boolean, start: number[], end: number[], bodies: Bodies) {
  const group = new T.Group();
  const rounded = new T.InstancedMesh(fabric(high), new T.MeshBasicMaterial({ vertexColors: true }), count * 44);
  const hard = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), count * 18);
  const patch = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  patch.setAttribute('color', new T.Float32BufferAttribute([0,0,.24, 1,0,.24, 0,1,.24, 1,1,.24], 3));
  const shade = new T.InstancedMesh(patch, contactShade(), count);
  // On Ultra the lamps of the hall decide which way the shades of a person lie, so this piece never turns.
  const feet = bodies.shade && new T.InstancedMesh(new T.PlaneGeometry(2 * SHADES, 2 * SHADES).rotateX(-Math.PI / 2), bodies.shade, count);
  const own = [rounded, hard, shade], meshes = feet ? [...own, feet] : own;
  group.add(...meshes);
  const bounds = new T.Sphere().setFromPoints([new T.Vector3(...start), new T.Vector3(...end)]);
  bounds.radius += 5;
  for (const mesh of meshes) mesh.boundingSphere = bounds;
  const root = new T.Matrix4(),
    local = new T.Matrix4(),
    matrix = new T.Matrix4(),
    color = new T.Color();
  const axis = new T.Vector3(0, 1, 0),
    vector = new T.Vector3(),
    rotation = new T.Quaternion(),
    size = new T.Vector3();
  function part(
    mesh: T.InstancedMesh,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0, pitch = 0, yaw = 0,
  ) {
    if (pitch || yaw) local.makeRotationFromEuler(angles.set(pitch, yaw, tilt, 'YXZ'));
    else local.makeRotationZ(tilt);
    local
      .scale(size.set(w, h, d))
      .setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count, matrix.multiplyMatrices(root, local));
    if (mesh !== shade) mesh.setColorAt(mesh.count, color.setHex(c));
    mesh.count++;
  }
  function limb(c: number, x: number, y: number, z: number, a: number, b: number, d: number, r: number, overlap = 0.065) {
    const len = vector.set(a - x, b - y, d - z).length();
    rotation.setFromUnitVectors(axis, vector.normalize());
    local
      .makeRotationFromQuaternion(rotation)
      .scale(size.set(r, len + overlap, r))
      .setPosition((a + x) / 2, (b + y) / 2, (d + z) / 2);
    rounded.setMatrixAt(rounded.count, matrix.multiplyMatrices(root, local));
    rounded.setColorAt(rounded.count++, color.setHex(c));
  }
  function stand(position: number[], yaw: number, scale = 1) {
    root.makeRotationY(yaw).scale(size.setScalar(scale)).setPosition(position[0], position[1], position[2]);
  }
  function prop(mesh: T.InstancedMesh) {
    return (c: number, x: number, y: number, z: number, w: number, h: number, d: number,
            tilt = 0, pitch = 0, yaw = 0) => part(mesh, c, x, y, z, w, h, d, tilt, pitch, yaw);
  }
  const angles = new T.Euler();
  /** Draw a figure that faces positive z before its turn. All points are in metres for somebody of 1.76 m. */
  function draw(
    p: Pick<Person, 'scale' | 'phase'> & Partial<Pick<Person, 'role'>> & { id: number },
    m: ReturnType<typeof pose>,
    clock: number,
    yaw: number,
    position: number[],
    eye: CrowdFrame['eye'],
    action?: Gesture,
    season = 'autumn',
  ) {
    if (cleared(position[0], position[1], position[2])) return;
    // Hide the body while the walking camera passes through it.
    const height = eye.y - position[1];
    if (height > 0 && height < 2 && Math.hypot(eye.x - position[0], eye.z - position[2]) < 0.4) return;
    const { role, scale } = p, { step, walking, gesture: g } = m;
    const t = clock + p.phase;
    const act = role?.kind === 'scene' ? role.act : undefined,
      guest = role?.kind === 'scene' && role.guest;
    const guitar = act === 'guitar' && !guest,
      accordion = act === 'accordion' && !guest;
    stand(position, yaw, scale);
    if (feet) feet.setMatrixAt(feet.count++, matrix.makeTranslation(position[0], position[1] + 0.018, position[2]));
    else part(shade, 0, 0, 0.018, 0, 0.59, 1, 0.48);
    const sway = action?.lean ?? 0;
    // `right` is the hand at positive x, which is the left hand of somebody who faces positive z.
    let left = action?.left, right = action?.right, reach = 1;
    if (guitar) {
      left = [-0.085, HIP + 0.225 - g * 0.047 * Math.sin(t * 13), 0.312];
      right = [0.33, HIP + 0.376, 0.312];
    } else if (accordion) {
      const x = 0.207 + g * 0.055 * Math.sin(t * 3), y = HIP + 0.225 - g * 0.047 * Math.sin(t * 13);
      left = [-x, y, 0.35];
      right = [x, y, 0.35];
    } else if (act && g > 0) {
      reach = g;
      const wave: Point = [0.404 + 0.08 * Math.sin(t * 5), HIP + 0.69, 0.18];
      if (act === 'farewell' || act === 'reunion') {
        if (guest) left = [-wave[0], wave[1], wave[2]];
        else right = wave;
      } else if (act === 'stretch') {
        left = [-0.18, HIP + 1.02, 0.1];
        right = [0.18, HIP + 1.02, 0.1];
      } else if (!guest) {
        if (act === 'directions') right = [0.52, HIP + 0.468, 0.35];
        if (act === 'selfie') right = [0.33, HIP + 0.707, 0.435];
        if (act === 'coffee') right = [0.07, HIP + 0.61, 0.215];
        if (act === 'watch') right = [0.09, HIP + 0.37, 0.33];
        if (act === 'map') right = [0.084, HIP + 0.33, 0.33];
      }
    }
    const spot = (at: Point | undefined) => at && ([-at[0] * scale, at[1] * scale, -at[2] * scale] as const);
    const read = g > 0 && (act === 'watch' || act === 'map');
    const person: StreetPerson = {
      id: p.id, x: position[0], y: position[1], z: position[2], yaw: yaw + Math.PI, speed: 0,
      pose: walking > 0.01 ? 'walk' : 'wait',
      footing: { effort: walking },
    };
    if (role?.kind === 'wait' && g > 0) {
      const along = Math.max(-1.28, -0.98 - 0.68 * role.turn);
      person.heed = [along, 0.045, g];
      person.shoulders = along * g * g * 0.42;
    }
    // A scene has room for grown up people only. Everybody else may be of any size.
    if (action || act) person.tall = scale;
    if (left || right) Object.assign(person, { hands: { left: spot(right), right: spot(left) }, reach });
    if (action?.look !== undefined || action?.nod !== undefined) person.look = [action.look ?? 0, -(action.nod ?? 0)];
    else if (read) person.look = [0, -0.4 * g];
    if (action) {
      const { coat: top, trousers: bottom, scarf, cap, wear } = action;
      if (wear === 'inspector') person.officer = true;
      else person.dress = { top, bottom, scarf, cap, kind: wear };
      person.lean = -sway * scale;
      person.rise = (action.bob ?? 0) * scale;
      if (action.headphones) person.wears = 'headphones';
      person.singing = action.singing;
    }
    // The scenes count 4.85 for a metre at this scale.
    bodies.draw(person, t, season, step * scale / 4.85, eye);
    if (g > 0.6 && !guest) {
      const hand = right;
      if (hand) {
        const [a, b, d] = hand;
        if (act === 'selfie') part(hard, charcoal, a, b + 0.055, d + 0.02, 0.079, 0.149, 0.011);
        if (act === 'coffee') {
          part(rounded, cream, a, b + 0.035, d + 0.045, 0.084, 0.125, 0.084);
          part(rounded, charcoal, a, b + 0.095, d + 0.045, 0.088, 0.019, 0.088);
        }
        if (act === 'map') {
          part(hard, cream, a, b + 0.118, d + 0.03, 0.254, 0.198, 0.013);
          for (const k of [-1, 1])
            part(hard, k === 1 ? 0x34748f : 0xce5345, a, b + 0.12 + k * 0.03, d + 0.039, 0.206, 0.011, 0.005, k * 0.2);
        }
      }
    }
    if (guitar) {
      part(rounded, 0xad5b29, -0.108, 1.07, 0.229, 0.438, 0.461, 0.145);
      part(rounded, 0xd78741, 0.089, 1.149, 0.229, 0.318, 0.355, 0.14);
      part(rounded, 0x37221c, -0.023, 1.128, 0.301, 0.123, 0.123, 0.015);
      part(hard, 0x5d331c, 0.377, 1.283, 0.266, 0.61, 0.077, 0.056, 0.39);
      part(hard, 0xb1784f, 0.646, 1.397, 0.272, 0.128, 0.096, 0.062, 0.39);
      for (const k of [-1, 0, 1]) part(hard, cream, 0.309, 1.255 + k * 0.012, 0.307, 0.69, 0.004, 0.004, 0.39);
    }
    if (accordion) {
      const w = 0.207 + g * 0.055 * Math.sin(t * 3);
      part(hard, charcoal, 0, 1.16, 0.22, w * 2, 0.341, 0.174);
      for (let i = -4; i <= 4; i++) part(hard, 0x9d3f36, (w * i) / 5, 1.16, 0.315, 0.021, 0.34, 0.02);
      part(hard, cream, -w, 1.16, 0.31, 0.06, 0.322, 0.03);
      for (let k = -2; k <= 2; k++) part(hard, charcoal, -w + 0.012, 1.16 + k * 0.057, 0.33, 0.041, 0.018, 0.01);
    }
    return true;
  }
  return {
    group,
    draw,
    stand,
    oval: prop(rounded),
    box: prop(hard),
    line: (c: number, a: Point, b: Point, width: number) => limb(c, ...a, ...b, width, Math.min(0.023, width * 0.55)),
    shadow: (x: number, z: number, w: number, d: number) => part(shade, 0, x, 0.014, z, w, 1, d),
    begin() {
      for (const mesh of meshes) mesh.count = 0;
    },
    finish() {
      for (const mesh of meshes) {
        // Room for every platform of the network, and mostly empty.
        mesh.visible = mesh.count > 0;
        if (mesh.visible) for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
          if (!a) continue;
          a.clearUpdateRanges();
          a.addUpdateRange(0, mesh.count * a.itemSize);
          a.needsUpdate = true;
        }
      }
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.dispose();
        mesh.geometry.dispose();
      }
      // `bodies` owns the material below the feet.
      for (const mesh of own) mesh.material.dispose();
    },
  };
}
