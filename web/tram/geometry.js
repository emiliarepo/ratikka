import * as THREE from 'three';

const Y = new THREE.Vector3(0, 1, 0);
const vertex = new THREE.Vector3(),
  start = new THREE.Vector3();
const rotation = new THREE.Quaternion(),
  matrix = new THREE.Matrix4();
const cube = new THREE.BoxGeometry();
const cylinders = new Map(),
  colors = new Map();

function rgb(hex) {
  if (!colors.has(hex)) colors.set(hex, new THREE.Color(hex));
  return colors.get(hex);
}

// Accumulate indexed triangles by finish, so a whole saloon costs one opaque draw.
export function batch(parent, finishes) {
  const buffers = new Map();
  const surface = [];
  // Paint shader codes: 0 standard, 1 livery, 2 upholstery, 3 desk, 4 metal, 5 lining.
  let finishId = 0;
  function buffer(color, type) {
    if (finishes.glass === finishes.paint && (type === 'glass' || type === 'glow')) type = 'paint';
    if (!buffers.has(type)) buffers.set(type, { p: [], c: [], i: [], uv: [] });
    const b = buffers.get(type);
    b.color = rgb(color);
    return b;
  }
  function point(b, x, y, z, u = 0, v = 0, shade = 1) {
    b.p.push(x, y, z);
    const ao = shade * (b === buffers.get('paint') ? Math.min(1, 0.46 + Math.max(0, y - 0.12) * 0.97) : 1);
    b.c.push(b.color.r * ao, b.color.g * ao, b.color.b * ao);
    if (b === buffers.get('print')) b.uv.push(u, v);
    if (b === buffers.get('paint')) surface.push(b.hasLivery ? 1 : finishId);
  }
  function solid(g, color, type) {
    const b = buffer(color, type),
      offset = b.p.length / 3;
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      vertex.fromBufferAttribute(pos, k).applyMatrix4(matrix);
      point(b, vertex.x, vertex.y, vertex.z);
    }
    for (const i of g.index.array) b.i.push(offset + i);
  }
  function box(color, x, y, z, w, h, d, type = 'paint', pitch = 0) {
    matrix
      .makeRotationX(pitch)
      .scale(vertex.set(w, h, d))
      .setPosition(x, y, z);
    solid(cube, color, type);
  }
  function rod(color, a, b, r, type = 'paint', n = 8) {
    if (!cylinders.has(n)) cylinders.set(n, new THREE.CylinderGeometry(1, 1, 1, n));
    start.fromArray(a);
    vertex.fromArray(b).sub(start);
    const length = vertex.length();
    rotation.setFromUnitVectors(Y, vertex.normalize());
    start.addScaledVector(vertex, length / 2);
    matrix.compose(start, rotation, vertex.set(r, length, r));
    solid(cylinders.get(n), color, type);
  }
  function strip(color, lower, upper, type = 'paint', uv = [0, 0, 1, 1]) {
    const b = buffer(color, type),
      base = b.p.length / 3;
    for (let i = 0; i < lower.length; i++) {
      const u = THREE.MathUtils.lerp(uv[0], uv[2], i / (lower.length - 1));
      point(b, ...lower[i], u, uv[1]);
      point(b, ...upper[i], u, uv[3]);
      const j = base + 2 * i;
      if (i) b.i.push(j - 2, j, j - 1, j - 1, j, j + 1);
    }
  }
  // Shared grid vertices give rounded forms continuous normals within the paint batch.
  function grid(color, columns, rows, sample, loop = false) {
    const b = buffer(color, 'paint'),
      base = b.p.length / 3;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const [x, y, z, shade] = sample(i, j);
        point(b, x, y, z, 0, 0, shade);
        if (!j || (!i && !loop)) continue;
        const end = base + j * columns + i,
          start = i ? end - 1 : end + columns - 1;
        b.i.push(start - columns, end - columns, start, start, end - columns, end);
      }
    }
  }
  function finish() {
    for (const [type, b] of buffers) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      if (type === 'paint') g.setAttribute('surfaceId', new THREE.Uint8BufferAttribute(surface, 1));
      if (b.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setIndex(b.i);
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, finishes[type]);
      mesh.name = type;
      mesh.castShadow = mesh.receiveShadow = type === 'paint';
      parent.add(mesh);
    }
    buffers.clear();
  }
  return {
    box,
    rod,
    strip,
    grid,
    finish,
    surface(id) {
      finishId = id;
    },
    livery(active) {
      buffer(0, 'paint').hasLivery = active;
    },
  };
}
