"""Emit the reproducible render-only witness for the selected local city."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import json

EXPECTED = {
    'metro-east-preview.rc': '7ce1eb8d8147b5ef4843a95297652e5a001216a3b93fa2cd3b06ec88557c8a54',
    'city.json': '8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1',
    'itis-west-trench-study.rc': '7b2f1381c8e7b7957345dfdc5d08221a973f9431441465d019e4edd45117ecf1',
}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    for name, digest in EXPECTED.items():
        if sha256((args.city / name).read_bytes()).hexdigest() != digest:
            parser.error('Unreviewed source: ' + name)
    receipt = dict(
        schema='ratikka:itis-west-formation-view:v1', private=True,
        notDeployable=True, surveyedUnderside=False, pack=EXPECTED['metro-east-preview.rc'],
        city=EXPECTED['city.json'], trench=EXPECTED['itis-west-trench-study.rc'],
        low=4.65, high=8.65, firstCoveredPanel=24, apronTop=5.78,
        apronFallbackOnly=True, fineLip=[0.1, 4.1],
    )
    encoded = json.dumps(receipt, separators=(',', ':')).encode()
    with args.output.open('xb') as f:
        f.write(encoded)
    print(sha256(encoded).hexdigest())


if __name__ == '__main__':
    main()
