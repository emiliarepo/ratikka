import { footwell } from "../desk/footwell.js";
import { booths } from "./spec.js";
import { type Kit, black, steel, wood, brass, cream, wine } from "./kit.js";
const sides = [-1, 1],
  pi = Math.PI,
  mahogany = 0x5d2317,
  leather = 0x832535;
export function saloon({ box, rod, panel, quad }: Kit) {
  const seats: (typeof booths)[number]["benches"][number]["seats"] = [];
  box(0x465063, 0, 0.866, 0, 2.156, 0.012, 9.34);
  for (const s of sides) {
    box(mahogany, s * 1.065, 1.248, 0, 0.049, 0.758, 9.34, "timber");
    box(wood, s * 1.022, 1.625, 0, 0.133, 0.05, 9.35, "timber");
    box(brass, s * 0.966, 1.657, 0, 0.026, 0.018, 9.34, "metal");
    box(wood, s * 0.957, 2.738, 0, 0.226, 0.155, 11.69, "timber");
    box(brass, s * 0.838, 2.697, 0, 0.023, 0.02, 11.69, "metal");
    quad(
      cream,
      [s * 1.049, 2.73, -5.85],
      [s * 1.049, 2.73, 5.85],
      [s * 0.669, 2.978, 5.85],
      [s * 0.669, 2.978, -5.85],
    );
    box(cream, s * 0.444, 2.974, 0, 0.517, 0.033, 11.69);
    for (let i = 0; i < 9; i++) {
      const z = (i - 4) * 1.2;
      box(0xffe6be, s * 0.822, 2.831, z, 0.062, 0.032, 1.127, "glow");
      rod(
        brass,
        [s * 0.115, 2.88, z],
        [s * 0.115, 2.894, z],
        0.05,
        "metal",
        16,
      );
      rod(
        0xffe5b7,
        [s * 0.115, 2.873, z],
        [s * 0.115, 2.88, z],
        0.038,
        "glow",
        16,
      );
    }
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * 1.77;
      box(0xffdfae, s * 0.806, 2.737, z, 0.055, 0.08, 0.189, "glow");
      for (const t of sides)
        box(
          brass,
          s * 0.805,
          2.737,
          z + t * 0.101,
          0.059,
          0.096,
          0.018,
          "metal",
        );
      // Gathered curtains with tiebacks.
      for (let j = 0; j < 6; j++) {
        const u = z + (j - 2.5) * 0.021,
          x = s * (0.984 + 0.012 * (j % 2));
        rod(
          j % 2 ? 0xb78143 : 0xd9aa67,
          [x, 1.676, u],
          [x, 2.668, z + 1.55 * (u - z)],
          0.017,
        );
      }
      box(wood, s * 0.983, 2.004, z, 0.079, 0.049, 0.173, "timber");
      if (s === 1 && (i === 1 || i === 3)) continue;
      const x = s === 1 ? 0.535 : -0.038;
      rod(brass, [x, 0.878, z], [x, 2.962, z], 0.019, "metal", 12);
      for (const y of [0.903, 1.719, 2.858])
        rod(brass, [x, y, z], [x, y + 0.055, z], 0.032, "metal", 9);
    }
  }
  box(wood, 0, 2.934, 0, 0.409, 0.081, 11.69, "timber");
  for (const s of sides)
    box(brass, s * 0.199, 2.894, 0, 0.016, 0.018, 11.69, "metal");
  box(0x532918, 0.379, 2.804, 0, 0.018, 0.028, 8.48);
  for (const z of [-4, -2, 0, 2, 4])
    rod(brass, [0.379, 2.804, z], [0.379, 2.961, z], 0.012, "metal");
  for (const { x, z, width, benches } of booths) {
    box(mahogany, x, 1.583, z, width, 0.066, 0.379, "timber");
    box(brass, x, 1.611, z, width + 0.013, 0.018, 0.391, "metal");
    box(wood, x, 1.628, z, width, 0.021, 0.38, "timber");
    rod(brass, [x, 0.876, z], [x, 1.55, z], 0.042, "metal");
    for (const { z: p, facing: t, seats: places } of benches) {
      box(mahogany, x, 1.058, p, width, 0.341, 0.424, "timber");
      box(wood, x, 1.235, p, width + 0.01, 0.069, 0.439, "timber");
      box(leather, x, 1.308, p, width - 0.012, 0.099, 0.411);
      rod(
        leather,
        [x - width * 0.49, 1.296, p - t * 0.201],
        [x + width * 0.49, 1.296, p - t * 0.201],
        0.054,
      );
      for (const place of places) {
        const u = place.x;
        seats.push({ ...place });
        const back = z + t * 0.827;
        box(wood, u, 1.574, back, 0.433, 0.663, 0.081, "timber");
        rod(
          wood,
          [u, 1.885, back - 0.042],
          [u, 1.885, back + 0.042],
          0.216,
          "timber",
          24,
        );
        box(leather, u, 1.617, back - t * 0.047, 0.393, 0.556, 0.071);
        rod(
          leather,
          [u, 1.88, back - t * 0.025],
          [u, 1.88, back - t * 0.088],
          0.196,
          "paint",
          24,
        );
        for (const j of sides)
          rod(
            brass,
            [u + j * 0.196, 1.331, back],
            [u + j * 0.196, 1.88, back],
            0.009,
            "metal",
          );
        rod(
          brass,
          [u, 1.638, z + t * 0.086],
          [u, 1.646, z + t * 0.086],
          0.071,
          "metal",
          20,
        );
        rod(
          mahogany,
          [u, 1.646, z + t * 0.086],
          [u, 1.648, z + t * 0.086],
          0.062,
          "timber",
          20,
        );
      }
    }
  }
  // Forward water closet, opaque cab partition and sill.
  box(mahogany, -0.57, 1.872, -4.233, 0.968, 2.015, 1.143, "timber");
  box(wood, -0.072, 1.846, -4.211, 0.035, 1.896, 0.894, "timber");
  for (const z of [-4.645, -3.775])
    box(brass, -0.049, 1.85, z, 0.014, 1.89, 0.011, "metal");
  panel(
    0xffffff,
    -0.046,
    2.298,
    -4.214,
    0.238,
    0.126,
    pi / 2,
    "print",
    [1024, 704, 512, 310],
  );
  rod(brass, [-0.008, 1.842, -3.917], [-0.008, 1.842, -4.087], 0.019, "metal");
  // Latch the cab gate against the WC to clear the route between the
  // top step and the saloon. Keep its panel and brass pull.
  box(wood, -0.493, 1.911, -4.927, 1.046, 2.087, 0.079, "timber");
  box(wood, -0.284, 1.892, -4.877, 0.6, 1.967, 0.036, "timber");
  box(brass, -0.049, 1.823, -4.844, 0.131, 0.034, 0.045, "metal");
  // Rear counter on the former conductor's side, with a folded standing shelf.
  box(mahogany, -0.754, 1.303, 4.728, 0.591, 0.876, 2.221, "timber");
  box(wood, -0.659, 1.774, 4.728, 0.795, 0.101, 2.286, "timber");
  box(brass, -0.254, 1.772, 4.728, 0.022, 0.053, 2.31, "metal");
  box(wine, -0.443, 1.348, 4.721, 0.039, 0.614, 2.063);
  for (let i = 0; i <= 12; i++)
    box(
      0xb97037,
      -0.411,
      1.351,
      3.686 + i * 0.173,
      0.033,
      0.706,
      0.031,
      "timber",
    );
  for (const y of [1.035, 1.647])
    rod(brass, [-0.346, y, 3.654], [-0.346, y, 5.807], 0.022, "metal");
  for (const z of [3.7, 4.73, 5.754])
    for (const y of [1.035, 1.647])
      rod(brass, [-0.48, y, z], [-0.346, y, z], 0.018, "metal");
  for (const z of [4.23, 4.444, 4.658]) {
    rod(brass, [-0.568, 1.82, z], [-0.568, 2.119, z], 0.039, "metal", 16);
    rod(steel, [-0.68, 2.119, z], [-0.475, 2.119, z], 0.041, "metal");
    rod(brass, [-0.475, 2.119, z], [-0.475, 2.043, z], 0.017, "metal");
    rod(black, [-0.52, 2.12, z], [-0.583, 2.273, z], 0.024);
    rod(wine, [-0.597, 2.263, z], [-0.54, 2.263, z], 0.063, "paint", 18);
  }
  for (let i = 0; i < 6; i++) {
    const z = 4.96 + 0.132 * i;
    rod(0xa6c7d0, [-0.602, 1.823, z], [-0.602, 1.991, z], 0.049, "glass", 12);
    rod(cream, [-0.602, 1.989, z], [-0.602, 1.995, z], 0.05, "metal", 12);
  }
  box(wood, 0.855, 1.832, 4.171, 0.377, 0.09, 0.925, "timber");
  box(wood, 0, 0.852, 6.136, 1.728, 0.026, 0.64, "timber");
  box(wood, 0, 1.832, 6.195, 1.669, 0.09, 0.403, "timber");
  box(brass, 0, 1.832, 5.988, 1.682, 0.025, 0.02, "metal");
  for (const s of sides)
    rod(
      brass,
      [s * 0.709, 1.841, 6.126],
      [s * 0.709, 2.998, 6.126],
      0.021,
      "metal",
    );
  box(wood, -0.573, 2.697, 4.689, 0.931, 0.317, 2.301, "timber");
  panel(
    0xffffff,
    -0.104,
    2.692,
    4.663,
    0.69,
    0.206,
    pi / 2,
    "print",
    [1024, 205, 512, 131],
  );
  box(0xffdba6, -0.557, 2.53, 4.716, 0.465, 0.025, 1.928, "glow");
  return seats;
}
export function cab({ box, rod, panel, quad }: Kit, needle: Kit) {
  footwell((a, b, c, d, ink) => quad(ink, a, b, c, d), -.06, .86, -6.1535, .61, .58);
  box(black, -0.089, 1.137, -5.299, 0.48, 0.474, 0.486);
  box(0x46444a, -0.089, 1.343, -5.299, 0.517, 0.111, 0.475);
  box(0x46444a, -0.089, 1.602, -5.061, 0.511, 0.677, 0.092);
  box(mahogany, 0, 1.183, -6.398, 1.612, 0.654, 0.489, "timber");
  box(0x31343b, 0, 1.523, -6.346, 1.585, 0.067, 0.494);
  for (const side of sides) {
    box(steel, side * 0.468, 1.549, -6.217, 0.52, 0.021, 0.205, "metal");
    box(black, side * 0.468, 1.563, -6.217, 0.477, 0.015, 0.166);
    for (let i = 0; i < 7; i++)
      box(cream, side * (0.29 + i * 0.034), 1.574, -6.156, 0.009, 0.009, 0.03);
    box(steel, side * 0.399, 1.583, -6.412, 0.538, 0.053, 0.138, "metal");
    for (let j = 0; j < 3; j++)
      box(black, side * 0.646, 1.221 + j * 0.077, -6.143, 0.161, 0.037, 0.042);
  }
  box(black, -0.045, 1.676, -6.431, 0.305, 0.241, 0.124);
  rod(
    brass,
    [-0.045, 1.673, -6.397],
    [-0.045, 1.673, -6.363],
    0.118,
    "metal",
    36,
  );
  panel(
    0xffffff,
    -0.045,
    1.673,
    -6.361,
    0.208,
    0.208,
    0,
    "print",
    [0, 688, 320, 336],
  );
  needle.box(0xff5d2f, 0, 0.041, 0, 0.006, 0.104, 0.003, "glow");
  needle.finish();
  for (const s of sides) {
    rod(
      black,
      [s * 0.456, 1.536, -6.299],
      [s * 0.456, 1.596, -6.299],
      0.103,
      "paint",
      24,
    );
    rod(
      steel,
      [s * 0.456, 1.588, -6.299],
      [s * 0.337, 1.679, -6.168],
      0.016,
      "metal",
    );
    rod(
      wood,
      [s * 0.337, 1.664, -6.168],
      [s * 0.337, 1.76, -6.168],
      0.031,
      "timber",
      12,
    );
    for (let i = 0; i < 5; i++) {
      const x = s * (0.219 + i * 0.087);
      box(black, x, 1.596, -6.462, 0.063, 0.078, 0.073);
      rod(
        [0xffae33, 0x458b7f, 0xbd3032][i % 3],
        [x, 1.635, -6.462],
        [x, 1.656, -6.462],
        0.021,
      );
    }
  }
  box(black, 0.666, 2.614, -6.381, 0.358, 0.136, 0.181);
  box(0x4a6557, 0.666, 2.617, -6.286, 0.202, 0.048, 0.011);
  for (const x of [0.525, 0.808])
    rod(steel, [x, 2.611, -6.294], [x, 2.611, -6.268], 0.027);
}
