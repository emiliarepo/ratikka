import * as T from 'three';
import type { CrowdFrame, Person, pose } from './cast.js';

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
  const rounded = new T.InstancedMesh(fabric(high), new T.MeshBasicMaterial({ vertexColors: true }), count * 38);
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
    tilt = 0,
  ) {
    local
      .makeRotationZ(tilt)
      .scale(size.set(w, h, d))
      .setPosition(x, y, z);
    mesh.setMatrixAt(mesh.count, matrix.multiplyMatrices(root, local));
    if (mesh !== shade) mesh.setColorAt(mesh.count, color.setHex(c));
    mesh.count++;
  }
  function limb(c: number, x: number, y: number, z: number, a: number, b: number, d: number, r: number) {
    const len = vector.set(a - x, b - y, d - z).length();
    rotation.setFromUnitVectors(axis, vector.normalize());
    local
      .makeRotationFromQuaternion(rotation)
      .scale(size.set(r, len + 0.065, r))
      .setPosition((a + x) / 2, (b + y) / 2, (d + z) / 2);
    rounded.setMatrixAt(rounded.count, matrix.multiplyMatrices(root, local));
    rounded.setColorAt(rounded.count++, color.setHex(c));
  }
  function draw(
    p: Person,
    m: ReturnType<typeof pose>,
    clock: number,
    yaw: number,
    position: number[],
    eye: CrowdFrame['eye'],
  ) {
    // Hide the body while the walking camera passes through it.
    const height = eye.y - position[1];
    if (height > 0 && height < 2 && Math.hypot(eye.x - position[0], eye.z - position[2]) < 0.4) return;
    const { style, role, scale } = p,
      { step, walking, gesture: g } = m;
    const t = clock + p.phase;
    const act = role.kind === 'scene' ? role.act : undefined,
      guest = role.kind === 'scene' && role.guest;
    const guitar = act === 'guitar' && !guest,
      accordion = act === 'accordion' && !guest;
    const jacket = coats[style % coats.length],
      pants = [0x293449, 0x423e3e, 0x24252b, 0x4c5a6b][style % 4];
    const face = skin[(style >> 3) % skin.length],
      locks = hair[(style >> 6) % hair.length];
    root
      .makeRotationY(yaw)
      .scale(size.set(scale, scale, scale))
      .setPosition(position[0], position[1], position[2]);
    part(shade, 0, 0, 0.018, 0, 0.39, 1, 0.29);
    const hip = 0.887 - 0.046 * walking * Math.cos(step) ** 2;
    const sway = 0.013 * Math.sin(t * 1.9) + 0.025 * walking * Math.sin(step);
    const long = style % 3 === 0;
    part(rounded, jacket, sway, hip + (long ? 0.175 : 0.25), 0, 0.45, long ? 0.89 : 0.68, 0.315);
    part(rounded, jacket, sway, hip + 0.416, 0, 0.485, 0.26, 0.293);
    const scarf = style % 5 === 0 ? cream : coats[(style + 4) % coats.length];
    part(rounded, scarf, sway, hip + 0.536, 0, 0.307, 0.14, 0.302);
    const nod = 0.018 * Math.sin(t * 2.7) + g * (act === 'watch' || act === 'map' ? 0.055 : 0);
    part(rounded, face, sway, hip + 0.702, 0.029 + nod, 0.218, 0.292, 0.23);
    part(rounded, locks, sway, hip + 0.738, -0.028 + nod, 0.234, 0.252, 0.225);
    part(rounded, locks, sway, hip + 0.802, 0.017 + nod, 0.237, 0.139, 0.245);
    if (style % 4 === 0) {
      part(rounded, scarf, sway, hip + 0.848, 0.012 + nod, 0.266, 0.203, 0.276);
      part(rounded, scarf, sway, hip + 0.793, 0.012 + nod, 0.273, 0.074, 0.29);
    } else if (style % 4 === 1) part(rounded, locks, sway, hip + 0.62, -0.096 + nod, 0.231, 0.32, 0.153);
    part(rounded, face, sway, hip + 0.686, 0.141 + nod, 0.04, 0.055, 0.04);
    for (const s of [-1, 1]) part(rounded, charcoal, sway + s * 0.045, hip + 0.718, 0.134 + nod, 0.022, 0.015, 0.017);
    part(rounded, 0x854d40, sway, hip + 0.642, 0.136 + nod, 0.057, 0.011, 0.014);
    if (high) {
      part(hard, charcoal, sway, hip + 0.25, 0.153, 0.013, 0.451, 0.013);
    }
    if (style % 3 === 1 && !guitar && !accordion) {
      part(rounded, 0x393336, sway, hip + 0.253, -0.181, 0.374, 0.47, 0.207);
      part(rounded, 0x544846, sway, hip + 0.159, -0.262, 0.28, 0.214, 0.106);
    }
    for (const s of [-1, 1]) {
      const stride = s * 0.308 * walking * Math.cos(step);
      const lift = 0.12 * walking * Math.max(0, -s * Math.sin(step));
      const knee = stride * 0.5 + 0.038 + lift;
      const x = s * 0.112;
      limb(pants, x, hip, 0, x, 0.47 + lift * 0.5, knee, 0.185);
      limb(pants, x, 0.47 + lift * 0.5, knee, x, 0.086 + lift, stride, 0.139);
      part(rounded, style % 5 === 1 ? cream : charcoal, x, 0.073 + lift, stride + 0.044, 0.151, 0.146, 0.299);
      const wave = (act === 'farewell' || act === 'reunion') && s === (guest ? -1 : 1);
      const reach = act === 'directions' && !guest && s === 1;
      const selfie = act === 'selfie' && !guest && s === 1;
      const stretch = act === 'stretch';
      const e = s * 0.264 + sway;
      let a = e,
        b = hip - 0.07,
        d = 0.081 - stride * 0.78;
      if (wave || stretch || reach || selfie) {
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
      const elbow = e + s * (stretch ? 0.17 * g : 0);
      const mid = hip + 0.138 + (b - hip + 0.07) * (wave ? 0.3 : stretch ? 0.48 : 0.17);
      limb(jacket, s * 0.187 + sway, hip + 0.415, 0, elbow, mid, -stride * 0.49, 0.14);
      limb(jacket, elbow, mid, -stride * 0.49, a, b, d, 0.114);
      part(rounded, face, a, b, d, 0.095, 0.134, 0.097);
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
  }
  return {
    group,
    draw,
    begin() {
      for (const mesh of meshes) mesh.count = 0;
    },
    finish() {
      for (const mesh of meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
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
