import unittest

import numpy as np

from fit import estimate, measure
from sample import sample


def swatch(rgb, n, spread=6):
    return [[0, 0, i % 160, i % 4, spread, *rgb] for i in range(n)]


class ColourTests(unittest.TestCase):
    def test_wall_over_glass_shadow_foliage_trim(self):
        rows = (swatch([168, 117, 93], 650) + swatch([31, 43, 61], 800)
                + swatch([104, 151, 196], 350) + swatch([67, 118, 63], 400)
                + swatch([225, 225, 220], 290) + swatch([215, 210, 207], 500, 94))
        value, score, _ = estimate(np.array(rows), False)
        r, g, b = bytes.fromhex(value[1:])
        self.assertGreater(r-g, 35)
        self.assertGreater(g-b, 14)
        self.assertGreater(score, .4)

    def test_dark_metal_not_plaster(self):
        metal, _, _ = estimate(np.array(swatch([64, 74, 81], 600)), True)
        plaster, _, _ = estimate(np.array(swatch([219, 217, 201], 600)), False)
        self.assertLess(max(bytes.fromhex(metal[1:])), 100)
        self.assertGreater(min(bytes.fromhex(plaster[1:])), 180)

    def test_canopy_and_projected_roof(self):
        self.assertIsNone(estimate(np.array(swatch([87, 96, 83], 400)), False)[0])
        rows = np.array(swatch([177, 123, 108], 1200))
        rows[:, 2] %= 49
        rows[:600, 1] = 1
        record = measure(rows)
        self.assertIsNone(record['wall'])
        self.assertIsNotNone(record['roof'])

    def test_no_evidence(self):
        for rows in [swatch([232, 224, 201], 12), swatch([28, 33, 54], 900),
                     swatch([106, 175, 225], 700)]:
            self.assertIsNone(estimate(np.array(rows), False)[0])

    def test_enu_winding_uv_and_degenerate_faces(self):
        origin = np.array([25497000, 6673000, 5])
        xyz = origin + np.array([[[0,0,0],[10,0,0],[0,10,0]],
                                 [[0,0,0],[10,0,0],[0,0,10]],
                                 [[0,0,0],[0,10,0],[10,0,0]],
                                 [[0,0,0],[0,0,0],[0,0,0]]])
        uv = np.tile([[5,5],[95,5],[5,95]], (4,1,1))
        uv[1,:,1] += 100
        pixels = np.zeros((200,100,4), np.uint8)
        pixels[:100,:,0] = 170
        pixels[100:,:,1] = 120
        rows, area, _ = sample(xyz, uv, pixels, np.arange(4), np.random.default_rng(12))
        self.assertEqual(area.tolist(), [50,50,0,0])
        self.assertEqual(set(rows[:,0]), {0,1})
        self.assertTrue(np.all(rows[rows[:,1]==1,5] == 170))
        self.assertTrue(np.all(rows[rows[:,1]==0,6] == 120))


if __name__ == '__main__':
    unittest.main()
