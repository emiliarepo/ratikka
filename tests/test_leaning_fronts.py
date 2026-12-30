"""Two reports of qa/leaning_fronts.mts, small enough to read."""
import json

from qa import leaning_fronts


def house(name, drawn):
    return dict(id=name, address='', survey=drawn, drawn=drawn, x=0, z=0)


def test_only_a_house_that_leans_more_fails(tmp_path, capsys):
    old, better, worse = (tmp_path/name for name in ('old.json', 'better.json', 'worse.json'))
    old.write_text(json.dumps([house('b1', 40), house('b2', 5)]))
    better.write_text(json.dumps([house('b2', 5.9)]))
    worse.write_text(json.dumps([house('b2', 5), house('b3', 3)]))
    assert not leaning_fronts.main(better, old)
    assert '1 houses lean less, 0 lean more' in capsys.readouterr().out
    assert leaning_fronts.main(worse, old)
    assert 'b3 : 0.0 before, 3.0 now' in capsys.readouterr().out
