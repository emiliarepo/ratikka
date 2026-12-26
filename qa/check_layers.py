"""Check that each folder of src/ imports only from the folders before it.

    python3 qa/check_layers.py

EXCEPTIONS holds the imports that broke the order when the folders were made.
The list may only shrink: move the shared part to an earlier folder instead.
"""
from pathlib import Path
import posixpath
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ORDER = 'core render vehicles travel town stations life audio ui scene screensaver landing'.split()
IMPORT = re.compile(r"""\b(?:from|import)\s*\(?\s*['"](\.[^'"]+)\.js['"]""")
EXCEPTIONS = '''
life/sketches/index.ts audio/index.ts
life/sketches/staging.ts audio/index.ts
life/traffic/flow/roads.ts ui/map/atlas.ts
life/winter/index.ts audio/index.ts
life/winter/index.ts scene/street.ts
life/winter/index.ts ui/prompt.ts
render/land.ts town/ground/spatial.ts
render/lighting.ts town/ground/spatial.ts
render/lighting.ts town/places/junatie/surface.ts
scene/metro-client.ts main.ts
stations/rail/waiting.ts life/people/index.ts
town/bridges/metro/east.ts stations/metro/east/track-bounds.ts
town/bridges/metro/east.ts stations/metro/kulosaari/rail-aperture.ts
town/bridges/metro/east.ts stations/tunnel/alignment.ts
town/buildings/decoration.ts scene/street.ts
town/landmarks/yard/index.ts stations/rail/central-passage.ts
travel/metro/data.ts stations/metro/admission/lead-receipt.ts
travel/metro/data.ts stations/parts/platforms/frame.ts
travel/metro/data.ts stations/parts/platforms/index.ts
travel/metro/data.ts stations/tunnel/alignment.ts
travel/metro/journey.ts stations/metro/admission/geometry.ts
travel/metro/journey.ts stations/metro/admission/native-passenger-aperture.ts
travel/metro/journey.ts stations/metro/central/mapped-bank.ts
travel/metro/journey.ts stations/metro/hakaniemi/access.ts
travel/metro/journey.ts stations/metro/west/layout.ts
travel/metro/journey.ts stations/parts/access/walk-surface.ts
travel/metro/journey.ts stations/parts/platforms/frame.ts
travel/metro/service.ts stations/metro/east/terminal-tail.ts
travel/metro/service.ts stations/metro/hakaniemi/access.ts
travel/metro/service.ts stations/parts/platforms/frame.ts
travel/metro/service.ts stations/tunnel/alignment.ts
travel/metro/tapiola-service.ts stations/rail/turnouts.ts
travel/metro/tapiola-service.ts stations/tunnel/alignment.ts
travel/session.ts town/ground/solids.ts
travel/session.ts town/ground/spatial.ts
travel/step-aside.ts life/traffic/clearance.ts
ui/gamepad/index.ts scene/lens.ts
ui/hud.ts scene/metro-world.ts
ui/inspect.ts scene/lens.ts
ui/journey-command.ts scene/metro-world.ts
ui/pages.ts scene/lens.ts
ui/pages.ts scene/metro-client.ts
ui/photo/flight.ts scene/clearance.ts
ui/photo/index.ts scene/lens.ts
ui/trip/index.ts scene/metro-client.ts
vehicles/artic/index.ts travel/session.ts
vehicles/artic/interior.ts travel/duties.ts
vehicles/desk/index.ts scene/lens.ts
vehicles/desk/index.ts travel/drive.ts
vehicles/desk/index.ts travel/session.ts
vehicles/stock.ts travel/duties.ts
vehicles/valmet/kahva.ts travel/session.ts
vehicles/workcars/index.ts life/winter/puffs.ts
vehicles/workcars/index.ts travel/session.ts
vehicles/workcars/index.ts travel/workcars.ts
vehicles/workcars/models.ts travel/workcars.ts
vehicles/workcars/parts.ts travel/workcars.ts
vehicles/workcars/spec.ts travel/duties.ts
'''


def imports(src):
    """Every import that goes to a later folder, as `importing file, imported file`."""
    found, strays = set(), set()
    for path in sorted(src.rglob('*.ts')):
        name = path.relative_to(src).as_posix()
        if name in ('main.ts', 'app.ts'):
            continue
        folder = name.split('/')[0]
        if '/' not in name or folder not in ORDER:
            strays.add(name)
            continue
        for link in IMPORT.findall(path.read_text()):
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), link)) + '.ts'
            to = target.split('/')[0]
            if to not in ORDER or ORDER.index(to) > ORDER.index(folder):
                found.add((name, target))
    return found, strays


def check(src, exceptions):
    found, strays = imports(src)
    known = {tuple(line.split()) for line in exceptions.strip().splitlines()}
    order = ', '.join(ORDER)
    return [f'src/{name} is in none of the folders {order}.' for name in sorted(strays)] + [
        f'src/{a} imports {b}, but {b.split("/")[0]}/ comes after {a.split("/")[0]}/.' for a, b in sorted(found - known)] + [
        f'Remove "{a} {b}" from EXCEPTIONS: it is gone.' for a, b in sorted(known - found)]


if __name__ == '__main__':
    problems = check(ROOT/'src', EXCEPTIONS)
    print('\n'.join(problems) or f'Every folder of src/ imports in order: {", ".join(ORDER)}.')
    sys.exit(bool(problems))
