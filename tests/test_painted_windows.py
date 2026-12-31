"""The wall paints a far window with the measures of its model, or a player sees every window change on the way past."""
from pathlib import Path
import re
import sys

import pytest

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT/'scripts/models'))
SASHES = (ROOT/'src/town/buildings/residential/sashes.ts').read_text()
AGES = re.search(r"AGES=\[(.*?)\]", SASHES)[1].replace("'", '').split(',')


def row(name):
    return [float(v) for v in re.search(rf'\b{name}=\[(.*?)\]', SASHES)[1].split(',')]


@pytest.mark.parametrize('at,age', list(enumerate(AGES)))
def test_a_painted_window_has_the_measures_of_its_model(at, age):
    import windows
    family = windows.FAMILY[age]
    assert row('POSTS')[at] == pytest.approx(family['mullion']*2-1)
    assert row('MOULDINGS')[at] == pytest.approx(windows.MOULDS[age][0][0])
    # The sheet of a modern window ends with its opening.
    assert row('SILLS')[at] == pytest.approx(0 if age == 'modern' else family['extra'])
    # Seen along the wall, a pane that the paint puts nearer to the wall than its model stays lit until the model hides it.
    assert row('DEPTHS')[at] == pytest.approx(family['deep']+.038*.62, abs=.001)
    assert row('LEDGES')[at] == pytest.approx(family['reach']+max(z for _, z in windows.MOULDS[age]), abs=.006)
    assert row('LIPS')[at] == pytest.approx(max(0, *(z-off/4 for off, z in windows.MOULDS[age])), abs=.003)


def test_a_simple_shop_front_has_the_measures_of_its_model():
    import shops
    front = (ROOT/'src/town/buildings/shopfronts/index.ts').read_text()
    sill = re.search(r'sill=timber\?([.\d]+):low\?([.\d]+):([.\d]+)', front)
    assert [float(v) for v in sill.groups()] == [shops.SILL['timber'], shops.LOW, shops.SILL['metal']]
    head = re.search(r'export const HEAD=([.\d]+)', (ROOT/'src/town/buildings/shopfronts/fitout.ts').read_text())
    assert float(head[1]) == shops.HIGH
