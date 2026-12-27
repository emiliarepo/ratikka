export type Vertex = readonly [number, number, number];
export type Rect = readonly [number, number, number, number];
type Normals = readonly [T.Vector3, T.Vector3, T.Vector3, T.Vector3];
export type Batch = ReturnType<typeof batch>;
import * as T from 'three';

// Flat faces with duplicated edges at material and crease boundaries.
export function batch(finishes?: ReadonlyMap<number, number>) {
  const p: number[] = [],
    c: number[] = [],
    uv: number[] = [],
    id: number[] = [],
    indices: number[] = [],
    smooth: [number, Normals][] = [],
    color = new T.Color();
  let last = -1;
  function quad(a: Vertex, b: Vertex, d: Vertex, e: Vertex, ink: number, kind = finishes?.get(ink) ?? 0, [x, y, w, h]: Rect = [695, 462, 0, 0], normals?: Normals) {
    const i = id.length;
    if (ink !== last) color.set((last = ink));
    const { r, g, b: blue } = color;
    p.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2], e[0], e[1], e[2]);
    id.push(kind, kind, kind, kind);
    c.push(r, g, blue, r, g, blue, r, g, blue, r, g, blue);
    const left = x / 1024, right = (x + w) / 1024, bottom = 1 - (y + h) / 512, top = 1 - y / 512;
    uv.push(left, bottom, right, bottom, right, top, left, top);
    indices.push(i, i + 1, i + 2);
    if (d !== e) indices.push(i, i + 2, i + 3);
    if (normals) smooth.push([i, normals]);
  }
  function box(x: number, y: number, z: number, w: number, h: number, l: number, ink: number, kind?: number) {
    const v = Array.from({ length: 8 }, (_, i): Vertex => [
      x + (i & 1 ? w : -w) / 2,
      y + (i & 2 ? h : -h) / 2,
      z + (i & 4 ? l : -l) / 2,
    ]);
    for (const [a, b, d, e] of [
      [0, 1, 3, 2],
      [4, 5, 7, 6],
      [0, 2, 6, 4],
      [1, 3, 7, 5],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
    ])
      quad(v[a], v[b], v[d], v[e], ink, kind);
  }
  function rod(a: Vertex, b: Vertex, r: number, ink: number, n = 6, kind?: number) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const axis = end.clone().sub(start).normalize();
    const u = new T.Vector3()
      .crossVectors(axis, Math.abs(axis.y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0))
      .normalize()
      .multiplyScalar(r);
    const v = u.clone().cross(axis);
    const ring = (point: T.Vector3, i: number): Vertex =>
      point
        .clone()
        .addScaledVector(u, Math.cos((i * 2 * Math.PI) / n))
        .addScaledVector(v, Math.sin((i * 2 * Math.PI) / n))
        .toArray();
    for (let i = 0; i < n; i++) {
      let s = ring(start, i),
        t = ring(end, i),
        ss = ring(start, i + 1),
        tt = ring(end, i + 1);
      quad(s, t, tt, ss, ink, kind);
      if (i > 0 && i < n - 1) quad(ring(start, 0), s, ss, ss, ink, kind);
      if (i > 0 && i < n - 1) quad(ring(end, 0), t, tt, tt, ink, kind);
    }
  }
  function build(bounds=true) {
    const g = new T.BufferGeometry();
    for (const [name, data, size] of [
      ['position', p, 3],
      ['color', c, 3],
      ['uv', uv, 2],
      ['finishId', id, 1],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(data, size));
    g.setIndex(indices);
    g.computeVertexNormals();
    const n = g.getAttribute('normal');
    const flat = new T.Vector3();
    for (const [i, normals] of smooth) {
      flat.fromBufferAttribute(n, i);
      for (let j = 0; j < 4; j++) {
        const v = normals[j];
        if (flat.dot(v) < 0) v.negate();
        n.setXYZ(i + j, v.x, v.y, v.z);
      }
    }
    // Running trains split this temporary mesh into individual cars.
    if(bounds){
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
    return g;
  }
  return { quad, box, rod, build };
}
