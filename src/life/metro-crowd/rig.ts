import * as T from 'three';
import type { Point } from '../../stations/parts/platforms/frame.js';
import type { CrowdFrame, Person, pose } from './cast.js';

export interface Gesture {
  left?: Point;
  right?: Point;
  look?: number;
  nod?: number;
  eyesClosed?: boolean;
  lean?: number;
  bob?: number;
  coat?: number;
  scarf?: number;
  cap?: number;
  headphones?: boolean;
  singing?: number;
  trousers?: number;
}

export type Rig = ReturnType<typeof rigs>;

const coats = [
  0x30465a, 0x35423e, 0xd39844, 0x873d48, 0x473b42, 0x2a2a33, 0x557683, 0xad6243, 0x92907a, 0x39435c, 0x376b65,
];
const hair = [0x47352c, 0x211c1c, 0xac8153, 0x663c28, 0xb3a99e, 0xd4ac76];
const skin = [0xe9b495, 0xffd0ad, 0xb77b5d, 0x86543e, 0xd99c73];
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

export function rigs(count: number, high: boolean, start: number[], end: number[]) {
  const group = new T.Group();
  const rounded = new T.InstancedMesh(fabric(high), new T.MeshBasicMaterial({ vertexColors: true }), count * 44);
  const hard = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), count * 18);
  const shade = new T.InstancedMesh(
    new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.22, color: 0x201c24, depthWrite: false }),
    count,
  );
  const meshes = [rounded, hard, shade];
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
  const neck = new T.Matrix4(), angles = new T.Euler();
  function draw(
    p: Pick<Person, 'style' | 'scale' | 'phase'> & Partial<Pick<Person, 'role'>>,
    m: ReturnType<typeof pose>,
    clock: number,
    yaw: number,
    position: number[],
    eye: CrowdFrame['eye'],
    action?: Gesture,
  ) {
    // Hide the body while the walking camera passes through it.
    const height = eye.y - position[1];
    const distance = Math.hypot(eye.x - position[0], eye.z - position[2]);
    if (height > 0 && height < 2 && distance < 0.4) return;
    const near = high && distance < 18;
    const { style, role, scale } = p,
      { step, walking, gesture: g } = m;
    const t = clock + p.phase;
    const act = role?.kind === 'scene' ? role.act : undefined,
      guest = role?.kind === 'scene' && role.guest;
    const guitar = act === 'guitar' && !guest,
      accordion = act === 'accordion' && !guest;
    const jacket = action?.coat ?? coats[style % coats.length],
      pants = action?.trousers ?? [0x293449, 0x423e3e, 0x24252b, 0x4c5a6b][style % 4];
    const face = skin[(style >> 3) % skin.length],
      locks = hair[(style >> 6) % hair.length];
    stand(position, yaw, scale);
    part(shade, 0, 0, 0.018, 0, 0.39, 1, 0.29);
    const hip = 0.887 + (action?.bob ?? 0) - 0.046 * walking * Math.cos(step) ** 2;
    const sway = (action?.lean ?? 0) + 0.013 * Math.sin(t * 1.9) + 0.025 * walking * Math.sin(step);
    const long = !action && style % 3 === 0;
    part(rounded, jacket, sway, hip + (long ? 0.175 : 0.25), 0, 0.45, long ? 0.89 : 0.68, 0.315);
    part(rounded, jacket, sway, hip + 0.416, 0, 0.485, 0.26, 0.293);
    const scarf = action?.scarf ?? (style % 5 === 0 ? cream : coats[(style + 4) % coats.length]);
    part(rounded, scarf, sway, hip + 0.536, 0, 0.307, 0.14, 0.302);
    const nod = 0.018 * Math.sin(t * 2.7) + g * (act === 'watch' || act === 'map' ? 0.055 : 0);
    if (action?.look || action?.nod) {
      const pivot = hip + 0.548;
      neck.copy(root);
      root.multiply(local.makeTranslation(sway, pivot, nod))
        .multiply(local.makeRotationY(action.look ?? 0))
        .multiply(local.makeRotationX(action.nod ?? 0))
        .multiply(local.makeTranslation(-sway, -pivot, -nod));
    }
    part(rounded, face, sway, hip + 0.702, 0.029 + nod, 0.227, 0.293, 0.235);
    part(rounded, locks, sway, hip + 0.738, -0.028 + nod, 0.234, 0.252, 0.225);
    part(rounded, locks, sway, hip + 0.802, 0.017 + nod, 0.243, 0.132, 0.25, 0.081);
    if (action?.cap !== undefined) {
      part(rounded, action.cap, sway, hip + 0.85, 0.021 + nod, 0.284, 0.147, 0.288);
      part(rounded, charcoal, sway, hip + 0.799, 0.027 + nod, 0.277, 0.05, 0.295);
      part(rounded, charcoal, sway, hip + 0.789, 0.133 + nod, 0.21, 0.026, 0.154);
    } else if (action?.headphones) {
      part(rounded, charcoal, sway, hip + 0.859, 0.012 + nod, 0.236, 0.043, 0.051);
    } else if (style % 4 === 0) {
      part(rounded, scarf, sway, hip + 0.848, 0.012 + nod, 0.266, 0.203, 0.276);
      part(rounded, scarf, sway, hip + 0.793, 0.012 + nod, 0.273, 0.074, 0.29);
    } else if (style % 4 === 1) part(rounded, locks, sway, hip + 0.62, -0.096 + nod, 0.231, 0.32, 0.153);
    part(rounded, face, sway, hip + 0.686, 0.141 + nod, 0.04, 0.055, 0.04);
    const blink = action?.eyesClosed || Math.cos(1.43 * t) > 0.997;
    for (const s of [-1, 1]) {
      part(rounded, charcoal, sway + s * 0.045, hip + 0.716, 0.132 + nod, blink ? 0.034 : 0.022, blink ? 0.005 : 0.019, 0.017);
      if (near) {
        part(rounded, locks, sway + s * 0.049, hip + 0.742, 0.133 + nod, 0.054, 0.012, 0.012, -s * 0.09);
        part(rounded, face, sway + s * 0.103, hip + 0.684, 0.028 + nod, 0.044, 0.083, 0.052);
      }
      if (action?.headphones) {
        part(rounded, charcoal, sway + s * 0.121, hip + 0.691, 0.019 + nod, 0.082, 0.133, 0.118);
        part(rounded, cream, sway + s * 0.155, hip + 0.691, 0.019 + nod, 0.024, 0.09, 0.077);
        part(rounded, charcoal, sway + s * 0.116, hip + 0.776, 0.005 + nod, 0.025, 0.148, 0.047, s * 0.184);
      }
    }
    const singing = action?.singing;
    part(rounded, singing ? 0x672b27 : 0x884a3f, sway, hip + 0.643, 0.137 + nod, 0.056, singing ?? 0.012, 0.018);
    if (action?.look || action?.nod) root.copy(neck);
    if (high) {
      part(hard, charcoal, sway, hip + 0.25, 0.153, 0.013, 0.451, 0.013);
      if (near) {
        part(rounded, scarf, sway - 0.094, hip + 0.404, 0.143, 0.086, 0.27, 0.049, -0.21);
        part(rounded, jacket, sway, hip + 0.441, -0.129, 0.421, 0.267, 0.188, 0, -0.38);
      }
    }
    if (!action && style % 3 === 1 && !guitar && !accordion) {
      part(rounded, 0x393336, sway, hip + 0.253, -0.181, 0.374, 0.47, 0.207);
      part(rounded, 0x544846, sway, hip + 0.159, -0.262, 0.28, 0.214, 0.106);
    }
    for (const s of [-1, 1]) {
      const stride = s * 0.308 * walking * Math.cos(step);
      const lift = 0.12 * walking * Math.max(0, -s * Math.sin(step));
      const knee = stride * 0.5 + 0.038 + lift + Math.sqrt(Math.max(0, -0.31 * (action?.bob ?? 0)));
      const x = s * 0.112;
      limb(pants, x, hip, 0, x, 0.47 + lift * 0.5, knee, 0.185, 0.102);
      limb(pants, x, 0.47 + lift * 0.5, knee, x, 0.086 + lift, stride, 0.149, 0.103);
      part(rounded, style % 5 === 1 ? cream : charcoal, x, 0.073 + lift, stride + 0.044, 0.151, 0.146, 0.299);
      if (near) {
        part(rounded, style % 5 === 1 ? charcoal : cream, x, 0.024 + lift, stride + 0.047, 0.151, 0.044, 0.31);
        part(rounded, pants, x, 0.146 + lift, stride, 0.15, 0.059, 0.15);
      }
      const wave = (act === 'farewell' || act === 'reunion') && s === (guest ? -1 : 1);
      const reach = act === 'directions' && !guest && s === 1;
      const selfie = act === 'selfie' && !guest && s === 1;
      const stretch = act === 'stretch';
      const e = s * 0.264 + sway;
      let a = e,
        b = hip - 0.07,
        d = 0.081 - stride * 0.78;
      const hand = s < 0 ? action?.left : action?.right;
      if (hand) {
        [a, b, d] = hand;
      } else if (wave || stretch || reach || selfie) {
        a += s * g * (wave ? 0.14 + 0.08 * Math.sin(t * 5) : reach ? 0.34 : 0.084);
        b += g * (stretch ? 0.99 : wave ? 0.76 : selfie ? 0.777 : 0.538);
        d += g * (selfie ? 0.435 : reach ? 0.27 : 0.1);
      } else if (guitar || accordion) {
        a = guitar ? (s === 1 ? 0.33 : -0.085) : s * (0.207 + g * 0.055 * Math.sin(t * 3));
        b = hip + (guitar && s === 1 ? 0.376 : 0.225) + (guitar && s === 1 ? 0 : g * 0.047 * Math.sin(t * 13));
        d = guitar ? 0.312 : 0.35;
      } else if (s === 1 && (act === 'coffee' || act === 'watch' || (act === 'map' && !guest))) {
        a -= g * 0.18;
        b += g * (act === 'coffee' ? 0.664 : 0.44);
        d += g * (act === 'coffee' ? 0.16 : 0.25);
      }
      const shoulder = s * 0.187 + sway, top = hip + 0.415;
      let elbow = e + s * (stretch ? 0.17 * g : 0);
      let mid = hip + 0.138 + (b - hip + 0.07) * (wave ? 0.3 : stretch ? 0.48 : 0.17);
      let depth = -stride * 0.49;
      if (hand) {
        const dx = a - shoulder, dy = b - top;
        const span = dx * dx + dy * dy + d * d;
        const along = (s * 0.65 * dx - dy - d * 0.32) / Math.max(0.001, span);
        const x = s * 0.65 - along * dx, y = -1 - along * dy, z = -0.32 - along * d;
        const bend = Math.sqrt(Math.max(0.002, 0.0841 - span / 4)) / Math.max(0.001, Math.hypot(x, y, z));
        elbow = (a + shoulder) / 2 + bend * x;
        mid = (top + b) / 2 + bend * y;
        depth = d / 2 + bend * z;
      }
      limb(jacket, shoulder, top, 0, elbow, mid, depth, 0.14);
      limb(jacket, elbow, mid, depth, a, b, d, 0.114);
      part(rounded, face, a, b, d, 0.095, 0.127, 0.097);
      if (near) part(rounded, jacket, (a * 3 + elbow) / 4, (b * 3 + mid) / 4, (d * 3 + depth) / 4,
        0.123, 0.111, 0.12);
      if (s === 1) {
        if (selfie) part(hard, charcoal, a, b + 0.065, d, 0.085, 0.149, 0.019);
        if (act === 'coffee') part(rounded, cream, a, b + 0.065, d, 0.092, 0.147, 0.092);
        if (act === 'map' && !guest) {
          part(hard, cream, a, b + 0.118, d + 0.03, 0.254, 0.198, 0.013);
          for (const k of [-1, 1])
            part(hard, k === 1 ? 0x34748f : 0xce5345, a, b + 0.12 + k * 0.03, d + 0.039, 0.206, 0.011, 0.005, k * 0.2);
        }
        if (act === 'watch') part(rounded, charcoal, a, b - 0.01, d - 0.044, 0.125, 0.055, 0.12);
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
        mesh.material.dispose();
      }
    },
  };
}
