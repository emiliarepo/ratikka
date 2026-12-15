"""Compare complete qa/ground.py runs. Pixel changes include real travel."""
import argparse
import json
from statistics import mean

from PIL import Image, ImageChops, ImageStat

from browser import OUT

# 960 x 600 moving cameras. Keep clear of the crossing, rail and tram body.
CROPS = {
    'square': (460, 315, 780, 375),
    'road': (540, 430, 770, 570),
}


def sample(folder, key, box):
    frames = []
    for i in range(6):
        with Image.open(folder/f'{key}-{i}.png') as image:
            assert image.size == (960, 600)
            frames.append(image.crop(box).convert('L'))
    contrast = mean(ImageStat.Stat(frame).stddev[0] for frame in frames)
    change = mean(ImageStat.Stat(ImageChops.difference(a, b)).mean[0]
                  for a, b in zip(frames, frames[1:]))
    assert contrast > 0 and change > 0, (folder, key, contrast, change)
    return round(contrast, 2), round(change, 2)


def main(before, after):
    folders = [OUT/'ground'/label for label in (before, after)]
    names = [set(p.name for p in folder.glob('*.json')) for folder in folders]
    assert names[0] == names[1] and names[0], names[0] ^ names[1]
    for name in sorted(names[0]):
        a, b = [json.loads((folder/name).read_text()) for folder in folders]
        assert all(a[k] == b[k] for k in ('x', 'y', 'z', 'key', 'distance')), name
        print(name, {k: (a[k], b[k]) for k in ('calls', 'triangles', 'vertices', 'textures')})
    print('Moving crops, (luma standard deviation, mean absolute frame change)')
    for view, box in CROPS.items():
        for quality in (2, 0):
            for hz in (15, 60):
                key = f'{quality}-{view}-clear-{hz}'
                print(key, *(sample(folder, key, box) for folder in folders))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before')
    parser.add_argument('after')
    main(**vars(parser.parse_args()))
