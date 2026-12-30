"""Measure and mark projected landmarks from a Blender people study."""
import argparse
import json
from math import radians, tan
from pathlib import Path

import cv2
import numpy as np


def at_distance(sheet):
    """The angular size of the bust in a 1080p view with the game's default 66 degree vertical lens."""
    width, height = 220, 196
    out = np.full((2*height+42, width*3, 3), 52, dtype=np.uint8)
    cell = sheet.shape[1]//3
    for i, metres in enumerate((2, 5, 12)):
        size = round(1080*.390/(2*metres*tan(radians(33))))
        cv2.putText(out, f'{metres} m', (width*i+94, 29), cv2.FONT_HERSHEY_SIMPLEX, .58, (204, 204, 204), 1, cv2.LINE_AA)
        for j in range(2):
            box = sheet[j*cell:(j+1)*cell, :cell]
            small = cv2.resize(box, (size, size), interpolation=cv2.INTER_AREA)
            x, y = width*i+(width-size)//2, 42+height*j+(height-size)//2
            out[y:y+size, x:x+size] = small
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    folder = parser.parse_args().folder
    sheet = cv2.imread(str(folder / 'study.png'))
    cv2.imwrite(str(folder / 'distances.png'), at_distance(sheet))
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
