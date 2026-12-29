"""Measure and mark projected landmarks from a Blender people study."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    folder = parser.parse_args().folder
    sheet = cv2.imread(str(folder / 'study.png'))
    for name, points in json.loads((folder / 'landmarks.json').read_text()).items():
        xy = {key: np.array(p, np.float32) for key, p in points.items()}
        height = cv2.norm(xy['crown'], xy['chin'])
        pupil = (xy['pupil-1'] + xy['pupil1']) / 2
        eyes = (pupil[1] - xy['crown'][1]) / height
        space = cv2.norm(xy['inner-1'], xy['inner1'])
        width = np.mean([cv2.norm(xy[f'outer{i}'], xy[f'inner{i}']) for i in [-1, 1]])
        offsets = [(xy[f'pupil{i}'][0] - xy[f'mouth{i}'][0])*i/width for i in [-1, 1]]
        print(f'{name} eyes {eyes:.1%} down the head, inner corners {space/width:.2f} eye widths apart, '
              f'mouth corners {np.mean(offsets):.2f} eye widths inside the pupils')
        for side in (-1, 1):
            x, y = xy[f'pupil{side}']
            cv2.line(sheet, (round(x), round(y)), (round(x), round(xy[f'mouth{side}'][1])),
                     (223, 167, 80), 1, cv2.LINE_AA)
        for point in xy.values():
            cv2.circle(sheet, tuple(np.rint(point).astype(int)), 2, (85, 200, 245), -1, cv2.LINE_AA)
    cv2.imwrite(str(folder / 'proportions.png'), sheet)


if __name__ == '__main__':
    main()
