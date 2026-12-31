import { brushing, tread, pixel } from "../saloon/wear.js";
import { buttoned } from "../saloon/fabric.js";
import { dress } from "../../render/dress.js";
import * as T from "three";
import {
  Fn,
  If,
  abs,
  attribute,
  cos,
  diffuseColor,
  float,
  frontFacing,
  length,
  max,
  mix,
  materialEmissive,
  positionGeometry,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { number } from "../../render/gpu/nodes.js";
import { initialLevel } from "../../render/levels.js";
import { GlossMaterial, seen, tunnelled } from "../../render/gpu/lit.js";
import { cabGlass, glazed } from "../saloon/cab-glass.js";
import { fromInside, mirror, place, backs, roomOf, saloonBehind, sight, sill, lintel, wall, type Behind } from "../saloon/glass.js";
import { windowFrom } from "../saloon/window.js";
import { indoors, roofed, sunBeam } from "../saloon/sunlight.js";
export type Point = [number, number, number];
export const red = 0xdf1426,
  leather = 0x832535,
  wine = 0x8c1020,
  black = 0x1d1920,
  steel = 0x696970,
  brass = 0xe6b15e,
  wood = 0x803621,
  cream = 0xffedd2;
export const signs = [
  "Ravintola|Restaurang",
  "Kiertoajelu|Rundtur",
  "Sightseeing",
  "Restaurant",
  "Varattu|Reserverad",
  "Yksityinen|Privat",
  "Tilausajo|Abonnerad",
  "Koeajo|Provtur",
  "",
];
// Wine-red seats and brown timber, under lamps that reach both ends.
const pub: Behind = {
  seat: 0x8a2a35,
  wall: 0x7a4322,
  heights: [2.05, 1.64, 2.72, 5.85],
  fittings: {
    glass: 1.1,
    ceiling: 2.85,
    driver: 5.39,
    strip: [0.82, 0.031, 1.2],
    rail: [0.38, 2.804, 1.77],
    light: 0xffd08a,
  },
};

const cabin = roofed
  .mul(step(abs(place.x), 1.09))
  .mul(step(0.86, place.y))
  .mul(step(place.y, 3));
/** The saloon has the sun that its windows let in, and the outside that of the street. */
const indoorSun = tunnelled(({ directDiffuse, directSpecular, indirectDiffuse }) => {
  directDiffuse.assign(mix(directDiffuse, diffuseColor.rgb.mul(sunBeam), cabin));
  directSpecular.mulAssign(cabin.oneMinus());
  indirectDiffuse.assign(mix(indirectDiffuse, indoors(indirectDiffuse), cabin));
});

export function finishes(low: boolean) {
  const canvas =
    typeof document === "undefined"
      ? undefined
      : document.createElement("canvas");
  // On a phone as on the other trams, see `finishes` of the Artic.
  const half = low || initialLevel.compact;
  if (canvas) {
    canvas.width = half ? 768 : 1536;
    canvas.height = half ? 512 : 1024;
  }
  const ctx = canvas?.getContext("2d");
  const map = canvas ? new T.CanvasTexture(canvas) : new T.Texture();
  if (half) ctx?.scale(0.5, 0.5);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  function label(
    word: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = "#fff4d6",
    face = "Georgia",
  ) {
    if (!ctx) return;
    ctx.font = "bold " + size + "px " + face;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.fillText(word, x, y, width);
  }
  if (ctx) {
    // Original tram monogram and flanking speed lines.
    for (let s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = "#ffcb69";
        ctx.fillRect(
          512 + s * (385 - i * 19) - 92 + i * 19,
          106 + i * 29,
          184 - i * 38,
          10,
        );
      }
    }
    label("SPÅRA", 512, 151, 192, 590);
    label(
      "H E L S I N K I    •    H E L S I N G F O R S",
      512,
      272,
      46,
      850,
      "#ffcb69",
    );
    label("175", 1276, 110, 184, 420, "#ffcf73");
    label("PUB", 1276, 261, 116, 430);
    ctx.fillStyle = "#13131a";
    ctx.fillRect(1024, 352, 512, 320);
    label("P U B", 1280, 517, 155, 458);
    ctx.fillStyle = "#f9edce";
    ctx.fillRect(1024, 704, 512, 310);
    label("WC", 1280, 866, 218, 420, "#3b1721");
    // Speedometer viewed from the driver's seat.
    ctx.fillStyle = "#201f23";
    ctx.beginPath();
    ctx.arc(160, 850, 159, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i <= 30; i++) {
      const a = -2.24 + (i * 4.48) / 30;
      ctx.save();
      ctx.translate(160, 850);
      ctx.rotate(a);
      ctx.fillStyle = "#f2e8cd";
      ctx.fillRect(-2, -146, 4, i % 5 ? 10 : 21);
      if (!(i % 5)) {
        ctx.translate(0, -100);
        ctx.rotate(-a);
        label(String(i * 2), 0, 0, 29, 60);
      }
      ctx.restore();
    }
    label("km/h", 160, 916, 23, 80);
    label("AJO    •    JARRU", 674, 764, 66, 595);
    label("OVET", 674, 889, 73, 468);
  }
  let previous = -1;
  function setService(name: string) {
    let index = signs.findIndex(
      (s) => s.replace("|", " ") === name || s.split("|")[0] === name,
    );
    if (index < 0) index = 0;
    if (previous === index) return;
    previous = index;
    if (ctx) {
      ctx.fillStyle = "#13131a";
      ctx.fillRect(0, 352, 1024, 320);
      const rows = signs[index].split("|");
      rows.forEach((v, i) =>
        label(
          v,
          512,
          rows.length === 1 ? 512 : 442 + 145 * i,
          rows.length === 1 ? 170 : 142,
          960,
          "#fffada",
          "Arial",
        ),
      );
      map.needsUpdate = true;
    }
  }
  setService("Ravintola");
  const attrs = { side: T.DoubleSide, vertexColors: true },
    sun = initialLevel.compact ? undefined : indoorSun;
  const metal = Object.assign(new GlossMaterial(sun), {
    ...attrs,
    shininess: 48,
    specular: new T.Color(0x706151),
  });
  const timber = Object.assign(new GlossMaterial(sun), {
    ...attrs,
    shininess: 22,
    specular: new T.Color(0x372822),
  });
  // The colour of each vertex multiplies this.
  timber.colorNode = Fn(() => {
    const p = positionGeometry;
    const u = p.x.mul(93).add(p.y.mul(17)).add(p.z.mul(79)).toVar();
    const grain = u
      .add(sin(u.mul(0.07).add(p.y.mul(3))).mul(1.6))
      .add(sin(u.mul(0.44)).mul(0.5))
      .toVar();
    return vec3(
      sin(grain).mul(0.09).add(0.91).add(cos(grain.mul(3.2)).mul(0.047)),
    );
  })();
  const paint = Object.assign(new GlossMaterial(sun), {
    ...attrs,
    shininess: 36,
    specular: new T.Color(0x353439),
  });
  // Local falloff under the ceiling lamps, without adding scene lights.
  const lamps = number();
  if (!low) {
    const p = abs(positionGeometry),
      one = float(1);
    metal.colorNode = vec3(brushing);
    const floor = smoothstep(0.001, 0.008, abs(p.y.sub(.872))).oneMinus();
    // Only the benches are leather. The red body outside shares this material.
    const hide = new T.Color(leather);
    const booths = step(length(attribute<"vec3">("color", "vec3").sub(vec3(hide.r, hide.g, hide.b))), 0.03);
    paint.colorNode = vec3(mix(mix(1, buttoned(vec2(positionGeometry.x, positionGeometry.y.add(positionGeometry.z)), pixel), booths),tread,floor));
    const indoor = one
      .sub(smoothstep(1.02, 1.105, p.x))
      .mul(one.sub(smoothstep(5.85, 6.42, p.z)))
      .mul(smoothstep(0.76, 0.97, p.y))
      .mul(one.sub(smoothstep(2.98, 3.015, p.y)));
    const falloff = smoothstep(0.95, 2.83, p.y)
      .mul(0.38)
      .add(0.29)
      .add(cos(p.z.mul(5.236)).mul(0.07));
    const light = diffuseColor.rgb
      .mul(vec3(1, 0.72, 0.44))
      .mul(indoor)
      .mul(falloff)
      .mul(lamps.mul(0.92).add(0.24));
    for (const material of [paint, metal, timber])
      material.emissiveNode = materialEmissive.add(light);
  }
  // Seen from the street, the light model has its saloon behind the glass.
  const inside = seen((sum, light) => {
    const sky = light.indirectDiffuse.div(max(diffuseColor.rgb, vec3(0.001)));
    const lamp = vec3(1, 0.72, 0.44).mul(lamps.mul(0.45).add(0.12));
    glazed(() => {
      sum.assign(cabGlass(sky, lamp));
    }, () => {
      sum.assign(mix(saloonBehind(sky, lamp), sum, 0.21));
    });
  });
  // The glasses on the counter share the material of the windows.
  const looking = seen((sum, light) => {
    glazed(() => {
      sum.assign(cabGlass(light.indirectDiffuse.div(max(diffuseColor.rgb, vec3(0.001))), vec3(1, 0.72, 0.44).mul(lamps.mul(0.45).add(0.12))));
      diffuseColor.a.assign(1);
    }, () => {
      If(frontFacing.not(), () => fromInside(sum));
      If(frontFacing.not().and(abs(place.x).greaterThan(1)).and(abs(place.z).lessThan(5.82)), () => {
        const clear = vec4(sum.mul(diffuseColor.a), diffuseColor.a);
        const film = windowFrom({ ...mirror, place, sight, sill, lintel, wall, dark: smoothstep(0.4, 1, lamps), clear, seats: backs }).toVar();
        sum.assign(film.xyz);
        diffuseColor.a.assign(film.w);
      });
    });
  });
  const pane = Object.assign(low ? new GlossMaterial(inside) : dress(new T.MeshPhongMaterial(), {}, looking), { room: roomOf(pub) });
  const glass = Object.assign(pane, {
    ...attrs,
    transparent: !low,
    forceSinglePass: true,
    depthWrite: low,
    opacity: low ? 1 : 0.21,
    shininess: 100,
  });
  glass.specular.setHex(0x7897ad);
  const glow = new T.MeshBasicMaterial(attrs),
    print = new T.MeshBasicMaterial({ ...attrs, map, alphaTest: 0.32 });
  const head = new T.MeshBasicMaterial(attrs),
    tail = head.clone();
  return {
    m: { paint, glass, metal, timber, glow, print, head, tail },
    setService,
    lamps,
    map,
  };
}
type Materials = ReturnType<typeof finishes>["m"];
type Kind = keyof Materials;
export type Kit = ReturnType<typeof batch>;
export function batch(parent: T.Group, m: Materials) {
  type Buffer = { p: number[]; c: number[]; uv: number[]; i: number[] };
  const batches = new Map<Kind, Buffer>();
  const cube = new T.BoxGeometry(),
    cylinders = new Map<number, T.CylinderGeometry>();
  const v = new T.Vector3(),
    color = new T.Color(),
    up = new T.Vector3(0, 1, 0),
    q = new T.Quaternion(),
    mat = new T.Matrix4();
  function buffer(k: Kind, c: number) {
    color.setHex(c);
    let buf = batches.get(k);
    if (!buf) {
      buf = { p: [], c: [], uv: [], i: [] };
      batches.set(k, buf);
    }
    return buf;
  }
  function solid(geo: T.BufferGeometry, c: number, k: Kind) {
    const b = buffer(k, c),
      base = b.p.length / 3,
      attr = geo.attributes.position;
    for (let j = 0; j < attr.count; j++) {
      v.fromBufferAttribute(attr, j).applyMatrix4(mat);
      b.p.push(v.x, v.y, v.z);
      b.c.push(color.r, color.g, color.b);
    }
    if (!geo.index) throw new Error("Expected an indexed solid");
    for (const i of geo.index.array) b.i.push(i + base);
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    k: Kind = "paint",
    pitch = 0,
    yaw = 0,
  ) {
    mat
      .makeRotationFromEuler(new T.Euler(pitch, yaw, 0, "YXZ"))
      .scale(v.set(w, h, d))
      .setPosition(x, y, z);
    solid(cube, c, k);
  }
  function rod(
    c: number,
    a: Point,
    b: Point,
    r: number,
    k: Kind = "paint",
    n = 8,
  ) {
    const start = new T.Vector3(...a),
      dir = new T.Vector3(...b).sub(start),
      len = dir.length();
    let cylinder = cylinders.get(n);
    if (!cylinder) {
      cylinder = new T.CylinderGeometry(1, 1, 1, n);
      cylinders.set(n, cylinder);
    }
    mat.compose(
      start.addScaledVector(dir, 0.5),
      q.setFromUnitVectors(up, dir.normalize()),
      v.set(r, len, r),
    );
    solid(cylinder, c, k);
  }
  function quad(
    c: number,
    a: Point,
    b: Point,
    d: Point,
    e: Point,
    k: Kind = "paint",
    uv?: number[],
  ) {
    const buf = buffer(k, c),
      j = buf.p.length / 3;
    for (const p of [a, b, d, e]) {
      buf.p.push(...p);
      buf.c.push(color.r, color.g, color.b);
    }
    buf.i.push(j, j + 1, j + 2, j, j + 2, j + 3);
    if (uv) {
      const [x, y, w, h] = uv,
        u = x / 1536,
        t = 1 - y / 1024,
        U = u + w / 1536,
        V = t - h / 1024;
      buf.uv.push(u, V, U, V, U, t, u, t);
    }
  }
  function panel(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle: number,
    k: Kind = "paint",
    uv?: number[],
  ) {
    const pt = (s: number, t: number): Point => [
      x + s * w * 0.5 * Math.cos(angle),
      y + t * h * 0.5,
      z - s * w * 0.5 * Math.sin(angle),
    ];
    quad(c, pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), k, uv);
  }
  function finish() {
    for (const [type, b] of batches) {
      const g = new T.BufferGeometry();
      g.setIndex(b.i);
      g.setAttribute("position", new T.Float32BufferAttribute(b.p, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(b.c, 3));
      if (b.uv.length)
        g.setAttribute("uv", new T.Float32BufferAttribute(b.uv, 2));
      g.computeVertexNormals();
      const mesh = new T.Mesh(g, m[type]);
      mesh.name = type;
      mesh.castShadow = mesh.receiveShadow =
        type === "paint" || type === "timber";
      parent.add(mesh);
    }
    cube.dispose();
    for (const cyl of cylinders.values()) cyl.dispose();
    batches.clear();
  }
  return { box, rod, quad, panel, finish };
}
