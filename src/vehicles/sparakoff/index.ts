import {seating} from '../saloon/portraits.js'
import {letIn,type Opening} from '../saloon/sunlight.js'
import * as T from "three";
import { Rounds, needsWipers } from "../../core/rounds.js";
import {
  batch,
  finishes,
  red,
  wine,
  black,
  steel,
  brass,
  wood,
  type Point,
} from "./kit.js";
import { dials } from "../desk/dials.js";
import { wheel } from "../wheel.js";
import { cabPlace, pubCab, pubPanel } from "./console.js";
import { cabIn } from "../saloon/cab-glass.js";
import { RAIL, saloon } from "./inside.js";
import { loosen, quiver, sway } from "../shiver.js";
import type { Service, Vehicle } from "../artic/index.js";
import type { Route } from "../../core/route.js";
import { sparakoffSpec as spec, sparakoffSections, steps, seatLayout } from "./spec.js";
export { sparakoffSpec, sparakoffSections, floorHeight } from "./spec.js";
const pi = Math.PI,
  sides = [-1, 1];
type Options = Partial<Service> & {
  variant?: string;
  fleetNumber?: number;
  livery?: string;
};
type State = Partial<Parameters<Vehicle["update"]>[0]> & { windows?: number };
const unit = (x: number) => T.MathUtils.clamp(x, 0, 1);
export function createTram({
  detail = "high",
  destination = "Ravintola",
}: Options = {}) {
  const low = detail === "low",
    group = new T.Group(),
    body = new T.Group();
  group.name = "HM V • 175";
  body.name = "HKL 175";
  group.add(body);
  if(low)seating(body,seatLayout())
  const { m, map, setService, lamps } = finishes(low);
  setService(destination);
  const kit = batch(body, m),
    { box, rod, panel, quad } = kit;
  const pivots: T.Group[] = [],
    leaves: { g: T.Group; t: number }[] = [],
    lights: Opening[] = [];
  function hinge(name: string, x: number, y: number, z: number) {
    const g = new T.Group();
    g.name = name;
    g.position.set(x, y, z);
    body.add(g);
    return g;
  }
  // Quarter-circle fillet viewed from both sides of each pane.
  function corner(
    x: number,
    z: number,
    dx: number,
    dz: number,
    halfHeight: number,
  ) {
    for (const j of sides)
      for (const face of sides) {
        const point = (h: number, v: number): Point => [
          x + dx * h + face * dz * 0.018,
          2.18 + j * (halfHeight - v),
          z + dz * h - face * dx * 0.018,
        ];
        const arc = (k: number) =>
          point(
            0.09 * (1 - Math.sin((k * pi) / 16)),
            0.09 * (1 - Math.cos((k * pi) / 16)),
          );
        const base = point(-0.002, -0.002);
        for (let k = 0; k < 8; k += 2)
          quad(black, base, arc(k), arc(k + 1), arc(k + 2));
      }
  }
  // Straight sides, two narrow lights where the centre doorway was filled in.
  function bay(s: number, a: number, b: number, vent: boolean) {
    const z = (a + b) / 2,
      d = b - a,
      x = s * 1.127;
    for (const t of sides) {
      box(red, x, 2.18, z + t * (d / 2 - 0.032), 0.046, 1.08, 0.064);
      if (!low) {
        box(black, x, 2.18, z + t * (d / 2 - 0.081), 0.049, 1.08, 0.034);
        box(black, x, 2.18 + t * 0.52, z, 0.049, 0.04, d - 0.13);
        corner(x, z + t * (d / 2 - 0.097), 0, -t, 0.501);
      }
    }
    const y = vent ? 2.055 : 2.18;
    panel(
      low ? 0x293844 : 0x648597,
      x,
      y,
      z,
      d - 0.124,
      vent ? 0.84 : 1.08,
      (s * pi) / 2,
      "glass",
    );
    if (vent) {
      const g = hinge("vent", x, 2.693, z);
      pivots.push(g);
      const k = batch(g, m);
      k.panel(
        low ? 0x354956 : 0x7998aa,
        0,
        -0.11,
        0,
        d - 0.124,
        0.22,
        (s * pi) / 2,
        "glass",
      );
      k.box(black, 0, -0.222, 0, 0.048, 0.036, d - 0.15);
      if (!low) k.box(brass, 0.031, -0.2, 0, 0.034, 0.045, 0.086, "metal");
      k.finish();
    }
  }
  for (const s of sides) {
    const a = s === 1 ? -4.67 : -5.82,
      b = s === 1 ? 4.67 : 5.82;
    box(red, 1.118 * s, 1.2075, (a + b) / 2, 0.064, 0.865, b - a);
    for (const [u, v] of [
      [a, -4.88],
      [-2.27, 2.27],
      [4.88, b],
    ])
      if (v > u) box(red, s * 1.118, 0.588, (u + v) / 2, 0.064, 0.376, v - u);
    box(red, 1.118 * s, 2.875, 0, 0.064, 0.31, 11.64);
    const cuts =
      s === 1
        ? [-4.67, -3.47, -2.27, -1.07, 0.13, 0.8, 1.47, 2.54, 3.61, 4.67]
        : [-4.67, -3.47, -2.27, -1.07, 0.13, 1.33, 2.53, 3.73, 4.79, 5.82];
    for (let i = 1; i < cuts.length; i++) {
      bay(s, cuts[i - 1], cuts[i], s < 0 && i % 2 === 1 && i < 9);
      lights.push({ side: s, left: cuts[i - 1] + 0.098, right: cuts[i] - 0.098, base: 1.66, top: 2.68 });
    }
    if (s < 0) box(red, -1.118, 2.18, -5.245, 0.064, 1.08, 1.15);
    for (const y of [1.579, 2.824, 2.868, 0.86, 0.906]) {
      if (low && y !== 1.579) continue;
      box(
        brass,
        s * 1.151,
        y,
        (a + b) / 2,
        0.005,
        y === 1.579 ? 0.041 : 0.013,
        b - a + 0.008,
        "metal",
      );
    }
    for (const z of [-2.84, 2.84])
      panel(
        0xffffff,
        s * 1.155,
        1.24,
        z,
        2.66,
        0.56,
        (s * pi) / 2,
        "print",
        [0, 0, 1024, 328],
      );
    panel(
      0xffffff,
      s * 1.155,
      1.256,
      0,
      1.12,
      0.46,
      (s * pi) / 2,
      "print",
      [1024, 0, 512, 202],
    );
    box(black, s * 1.136, 3.023, -0.54, 0.095, 0.34, 0.73);
    panel(
      0xffffff,
      s * 1.187,
      3.023,
      -0.54,
      0.665,
      0.294,
      (s * pi) / 2,
      "print",
      [1024, 352, 512, 320],
    );
    if (!low) {
      for (const z of [-4.54, -1.33, 1.33, 4.54]) {
        box(wine, s * 1.152, 1.226, z, 0.003, 0.6, 0.01);
        for (const y of [0.97, 1.494])
          rod(brass, [s * 1.15, y, z], [s * 1.16, y, z], 0.011, "metal");
      }
      for (let i = 0; i < 10; i++)
        box(wine, s * 1.153, 1.21, -0.968 + 0.048 * i, 0.01, 0.216, 0.019);
      for (const z of [-4.04, 3.96])
        box(black, s * 1.157, 1.557, z, 0.029, 0.065, 0.132);
    }
  }
  // Recessed tread wells. Two hinged inward opening leaves per entrance.
  for (const { z } of spec.doors) {
    if (!low)
      for (const t of sides) {
        const p = z + 0.606 * t;
        rod(brass, [0.53, 0.854, p], [0.53, 2.994, p], 0.021, "metal", 12);
        rod(brass, [0.53, 1.66, p], [1.095, 1.352, p], 0.021, "metal", 12);
        box(black, 1.145, 1.55, p, 0.024, 2.312, 0.044);
      }
    for (const { x, top } of steps) {
      const y = top - 0.0625;
      box(steel, x, y, z, 0.196, 0.08, 1.15);
      box(black, x - 0.004, y + 0.05, z, 0.196, 0.025, 1.158);
      // The brass turns down over the rubber. Keep the tread and its leading edge fixed.
      const nose = x + 0.104;
      const rim = (u: number, v: number, side: number): T.Vector3Tuple => [nose + u, top + v, z + side * 0.579];
      quad(brass, rim(0, -0.027, 1), rim(0, -0.027, -1), rim(0, 0, -1), rim(0, 0, 1), "metal");
      quad(brass, rim(0, 0, 1), rim(0, 0, -1), rim(-0.009, 0.008, -1), rim(-0.009, 0.008, 1), "metal");
      quad(brass, rim(-0.009, 0.008, 1), rim(-0.009, 0.008, -1), rim(-0.04, 0.008, -1), rim(-0.04, 0.008, 1), "metal");
      box(steel, x - 0.09, y + 0.103, z, 0.016, 0.155, 1.15);
    }
    for (const t of sides) {
      const g = hinge("door", 1.117, 0, z + t * 0.565),
        k = batch(g, m);
      leaves.push({ g: loosen(g, "door"), t });
      lights.push({ side: 1, left: z + t * 0.283 - 0.15, right: z + t * 0.283 + 0.15, base: 1.69, top: 2.59 });
      k.box(red, 0, 1.053, -t * 0.282, 0.064, 1.264, 0.564);
      k.box(red, 0, 2.66, -t * 0.282, 0.064, 0.12, 0.564);
      for (const u of [0.057, 0.507])
        k.box(red, 0, 2.142, -t * u, 0.064, 0.918, 0.114);
      k.panel(
        low ? 0x273342 : 0x658495,
        0,
        2.142,
        -t * 0.282,
        0.35,
        0.92,
        pi / 2,
        "glass",
      );
      k.box(black, 0.003, 1.564, -t * 0.553, 0.078, 2.29, 0.022);
      if (!low) {
        k.box(wood, -0.035, 1.074, -t * 0.282, 0.01, 1.216, 0.535, "timber");
        for (const u of [0.12, 0.444])
          k.box(black, 0, 2.142, -t * u, 0.072, 0.927, 0.022);
        for (const y of [0.57, 1.24, 2.48])
          k.rod(black, [0.039, y, 0], [0.039, y + 0.124, 0], 0.024);
        k.rod(
          brass,
          [-0.091, 1.11, -t * 0.408],
          [-0.091, 1.66, -t * 0.408],
          0.018,
          "metal",
        );
        for (const y of [1.11, 1.66])
          k.rod(
            brass,
            [-0.091, y, -t * 0.408],
            [-0.035, y, -t * 0.408],
            0.017,
            "metal",
          );
      }
      k.finish();
    }
  }
  box(black, -0.27, 0.79, 0, 1.64, 0.14, 11.64);
  box(black, 0.82, 0.79, 0, 0.54, 0.14, 9.34);
  // Slender wrap-around windscreens and continuous cheek panels.
  for (const end of sides) {
    const points = [
      [-1.15, 5.82],
      [-0.89, 6.55],
      [-0.6, 6.75],
      [0.6, 6.75],
      [0.89, 6.55],
      [1.15, 5.82],
    ];
    box(red, 0, 0.744, end * 6.16, 1.74, 0.22, 0.71);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, d] = points[i];
      const angle = -Math.atan2(end * (d - b), c - a),
        w = Math.hypot(c - a, d - b);
      const x = (a + c) / 2,
        z = (end * (b + d)) / 2;
      box(red, x, 1.084, z, w + 0.013, 1.112, 0.045, "paint", 0, angle);
      box(red, x, 2.875, z, w + 0.015, 0.31, 0.05, "paint", 0, angle);
      // Every pane faces the street. Its back is how it looks from inside.
      panel(low ? 0x2a3749 : 0x7f9eae, x, 2.18, z, w, 1.08, end < 0 ? angle + pi : angle, "glass");
      box(red, a, 2.18, end * b, 0.077, 1.08, 0.076, "paint", 0, angle);
      if (!low) {
        for (const t of sides) {
          const offset = t * (0.5 - 0.056 / w);
          corner(
            x + (c - a) * offset,
            z + end * (d - b) * offset,
            (-t * (c - a)) / w,
            (-t * end * (d - b)) / w,
            0.506,
          );
        }
        for (const y of [1.657, 2.702])
          box(black, x, y, z, w, 0.043, 0.053, "paint", 0, angle);
        for (const t of sides)
          box(
            black,
            x + t * (c - a) * (0.5 - 0.047 / w),
            2.18,
            z + t * end * (d - b) * (0.5 - 0.047 / w),
            0.02,
            1.045,
            0.045,
            "paint",
            0,
            angle,
          );
      }
      quad(
        red,
        [a, 3.028, end * b],
        [c, 3.028, end * d],
        [c * 0.77, 3.255, end * (d - 0.145)],
        [a * 0.77, 3.255, end * (b - 0.145)],
      );
      quad(
        red,
        [a * 0.77, 3.255, end * (b - 0.145)],
        [c * 0.77, 3.255, end * (d - 0.145)],
        [0, 3.32, end * 5.61],
        [0, 3.32, end * 5.61],
      );
    }
    box(red, 1.117, 2.18, end * 5.82, 0.066, 1.08, 0.076);
    box(black, 0, 0.565, end * 6.758, 1.72, 0.123, 0.123);
    box(steel, 0, 0.609, end * 6.823, 1.69, 0.019, 0.012, "metal");
    box(black, 0, 0.326, end * 6.61, 0.12, 0.12, 0.51);
    box(red, 0, 0.326, end * 6.887, 0.247, 0.155, 0.137);
    if (!low) {
      box(black, 0, 0.326, end * 6.958, 0.157, 0.093, 0.009);
      rod(
        steel,
        [0, 0.212, end * 6.892],
        [0, 0.44, end * 6.892],
        0.026,
        "metal",
      );
    }
    for (const s of sides) {
      for (const u of [0.416, 0.545]) {
        rod(
          black,
          [s * u, 0.944, end * 6.75],
          [s * u, 0.944, end * 6.804],
          0.063,
          "paint",
          low ? 6 : 18,
        );
        rod(
          u === 0.416 ? 0xffbe61 : 0xffffff,
          [s * u, 0.944, end * 6.804],
          [s * u, 0.944, end * 6.81],
          0.045,
          end === 1 ? "tail" : "head",
          low ? 6 : 16,
        );
      }
      if (!low) {
        rod(
          steel,
          [s * 0.77, 0.52, end * 6.701],
          [s * 0.69, 0.143, end * 6.753],
          0.019,
          "metal",
        );
        rod(
          steel,
          [s * 0.69, 0.143, end * 6.753],
          [0, 0.143, end * 6.753],
          0.019,
          "metal",
        );
        rod(
          black,
          [s * 0.83, 2.293, end * 6.6],
          [s * 1.28, 2.338, end * 6.29],
          0.018,
        );
        box(
          black,
          s * 1.28,
          2.35,
          end * 6.29,
          0.163,
          0.306,
          0.066,
          "paint",
          0,
          -s * 0.42,
        );
        box(
          steel,
          s * 1.28,
          2.35,
          end * 6.29 + 0.031,
          0.144,
          0.28,
          0.04,
          "metal",
          0,
          -s * 0.42,
        );
      }
    }
    panel(
      0xffffff,
      0,
      1.325,
      end * 6.779,
      0.978,
      0.341,
      end === 1 ? 0 : pi,
      "print",
      [0, 0, 1024, 328],
    );
    panel(
      0xffffff,
      0,
      0.975,
      end * 6.779,
      0.31,
      0.125,
      end === 1 ? 0 : pi,
      "print",
      [1024, 0, 512, 202],
    );
    const front = end < 0;
    box(red, 0, 2.768, end * 6.695, 1.84, 0.086, 0.454);
    box(red, 0, 3.04, end * 6.454, front ? 1.66 : 0.73, 0.52, 0.515);
    box(black, 0, 3.06, end * 6.73, front ? 1.584 : 0.655, 0.441, 0.08);
    panel(
      0xffffff,
      front ? 0.492 : 0,
      3.06,
      end * 6.777,
      0.549,
      0.362,
      front ? pi : 0,
      "print",
      [1024, 352, 512, 320],
    );
    if (front)
      panel(
        0xffffff,
        -0.29,
        3.06,
        -6.777,
        0.964,
        0.362,
        pi,
        "print",
        [0, 352, 1024, 320],
      );
  }
  // Barrel roof, walkboards and resistor cabinets.
  const roof = [
    [-1.15, 3.025],
    [-1.09, 3.163],
    [-0.936, 3.26],
    [-0.682, 3.318],
    [0, 3.344],
    [0.682, 3.318],
    [0.936, 3.26],
    [1.09, 3.163],
    [1.15, 3.025],
  ];
  for (let i = 1; i < roof.length; i++) {
    const [a, b] = roof[i - 1],
      [c, d] = roof[i];
    quad(red, [a, b, -5.82], [a, b, 5.82], [c, d, 5.82], [c, d, -5.82]);
  }
  box(red, 0, 3.013, 0, 2.214, 0.034, 11.65);
  for (const s of sides) {
    box(black, s * 0.824, 3.295, 0, 0.329, 0.074, 11.38);
    if (!low)
      for (let j = 0; j < 3; j++)
        box(0xba854b, s * (0.725 + j * 0.105), 3.347, 0, 0.091, 0.028, 11.34);
  }
  for (const z of [0, 1.6, 3.2]) {
    box(black, 0, 3.455, z, 1.214, 0.29, 1.472);
    if (!low)
      for (let i = 0; i < 17; i++)
        box(steel, 0, 3.49, z - 0.68 + i * 0.084, 1.235, 0.201, 0.017);
  }
  rod(
    black,
    [0, 3.309, 4.932],
    [0, 3.533, 4.932],
    0.452,
    "paint",
    low ? 8 : 24,
  );
  box(black, 0, 3.376, -3.43, 1.214, 0.123, 2.02);
  const lower = hinge("lower", 0, 3.45, -2.58),
    upper = hinge("upper", 0, 0, 0),
    shoe = hinge("contact", 0, 0, 0);
  const l = batch(lower, m),
    u = batch(upper, m),
    h = batch(shoe, m);
  for (const s of sides) {
    l.rod(steel, [s * 0.33, 0, 0], [s * 0.24, 0, -1.72], 0.041);
    u.rod(black, [s * 0.24, 0, 0], [s * 0.347, 0, 1.72], 0.028);
    h.rod(black, [s * 0.709, -0.022, 0], [s * 0.958, -0.167, 0], 0.019);
  }
  l.rod(black, [-0.34, 0, -1.72], [0.34, 0, -1.72], 0.042);
  h.rod(black, [-0.72, -0.022, 0], [0.72, -0.022, 0], 0.022);
  l.finish();
  u.finish();
  h.finish();
  for (const s of sides) {
    box(black, 0, 0.472, s * 3.59, 1.741, 0.337, 2.391);
    for (const j of sides) {
      const z = s * 3.59 + j * 0.839;
      for (const t of sides) {
        wheel(kit, t, 0.325, z, low);
        if (low) continue;
        rod(steel, [t * 0.81, 0.322, z], [t * 0.976, 0.322, z], 0.121);
        box(steel, 0.91 * t, 0.378, z, 0.128, 0.198, 0.355);
        for (let i = 0; i < 5; i++)
          rod(
            steel,
            [t * 0.88, 0.415 + i * 0.042, z - j * 0.34],
            [t * 0.88, 0.433 + i * 0.042, z - j * 0.34],
            0.097,
          );
      }
    }
  }
  const wiper = hinge("wiper", 0, 1.669, -6.802),
    w = batch(wiper, m),
    rounds = (wiper.userData.rounds = new Rounds()),
    curtains: T.Group[] = [];
  loosen(wiper, "wiper");
  w.rod(black, [0, 0, 0], [0, 0.624, 0], 0.012);
  w.box(black, 0, 0.61, -0.012, 0.025, 0.66, 0.021);
  w.finish();
  const seats = low ? [] : saloon(kit, (draw) => {
    const g = loosen(hinge("curtains", 0, 0, 0), "curtain"),
      k = batch(g, m);
    g.matrixAutoUpdate = false;
    draw(k);
    k.finish();
    curtains.push(g);
  });
  if (!low) letIn(body, 1.12, lights, -4.95);
  kit.finish();
  const desk = low ? undefined : pubCab(),
    instruments = desk && dials(desk, [spec.driver.x, 0, 0], pubPanel, 50);
  if (desk) {
    desk.position.set(...cabPlace);
    body.add(desk);
  }
  function update({
    speed = 0,
    doors = 0,
    doorSide = 1,
    night = 0,
    windows = 0,
    reverse = false,
    weather,
    time,
    wireHeight = 5.5,
    destination,
    ...state
  }: State = {}) {
    for (const { g, t } of leaves) {
      g.position.x = 1.117 + quiver(g);
      g.rotation.y = t * unit(doorSide === 1 ? doors : 0) * 1.535;
    }
    for (const g of curtains) {
      // They hang from their rail, and lean from there as one shape.
      const x = quiver(g), z = sway(g);
      g.matrix.set(1, -x, 0, x * RAIL, 0, 1, 0, 0, 0, -z, 1, z * RAIL, 0, 0, 0, 1);
      g.matrixWorldNeedsUpdate = true;
    }
    for (const g of pivots) g.rotation.z = unit(windows) * 0.45;
    const reach = T.MathUtils.clamp(wireHeight - 3.45, 0.12, 3.43),
      angle = Math.asin(reach / 3.44);
    lower.rotation.x = angle;
    upper.rotation.x = -angle;
    upper.position.set(0, 3.45 + reach / 2, -2.58 - 1.72 * Math.cos(angle));
    shoe.position.set(0, 3.45 + reach, -2.58);
    const every = weather === "snow" ? 2.55 : 1.65,
      wiping = state.wipers ?? needsWipers(weather);
    wiper.rotation.z =
      1.07 *
      Math.cos(2 * pi * Math.min(1, rounds.step(wiping, every, time) / every)) + quiver(wiper);
    instruments?.refresh(speed, doors, { ...state, night });
    desk?.turn("reverse", reverse ? 1 : 0);
    desk?.wipe(state.wipers);
    m.head.color.setHex(reverse ? 0xff293a : 0xfff9cd);
    m.tail.color.setHex(reverse ? 0xfff9cd : 0xff293a);
    lamps.value = unit(night);
    m.glow.color.setScalar(1.05 + unit(night) * 0.65);
    m.timber.emissive
      .setHex(0x48210e)
      .multiplyScalar(0.25 + unit(night) * 0.85);
    if (destination !== undefined) setService(destination);
  }
  function dispose() {
    group.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    for (const material of Object.values(m)) material.dispose();
    map.dispose();
    desk?.material.dispose();
    instruments?.dispose();
    group.removeFromParent();
  }
  update();
  function place(route: Route, s: number) {
    const parts = sparakoffSections(route, s),
      p = parts[0];
    body.position.set(p.x, p.y, p.z);
    body.rotation.set(p.pitch, p.yaw, 0, "YXZ");
    group.updateMatrixWorld(true);
    return parts;
  }
  cabIn(body, { eye: spec.driver, desk: 1.64, top: 2.72, crew: 175 });
  const driverEye = {
    section: 0,
    position: new T.Vector3(spec.driver.x, spec.driver.y, spec.driver.z),
    yaw: 0,
    pitch: -0.087,
  };
  const passengerEye = {
    section: 0,
    position: new T.Vector3(0.254, 2.426, -3.78),
    yaw: pi,
    pitch: -0.125,
  };
  const orientation = new T.Quaternion();
  const tram = {
    group,
    sections: [{ group: body, length: spec.length, seats }],
    seats,
    length: spec.length,
    spec,
    place,
    livery: "sparakoff" as const,
    fleetNumber: 175,
    update,
    dispose,
    driverEye,
    cabView(eye: T.Camera, { yaw = 0, pitch = 0 } = {}) {
      body.localToWorld(eye.position.copy(driverEye.position));
      eye.rotation.set(driverEye.pitch + pitch, driverEye.yaw + yaw, 0, "YXZ");
      eye.quaternion.premultiply(body.getWorldQuaternion(orientation));
    },
    passengerEye,
    aisleEye: passengerEye,
  };
  return tram satisfies Vehicle;
}
