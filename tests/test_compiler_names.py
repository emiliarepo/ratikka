"""Most city fixtures skip the full build, so check its names without running it."""
import builtins
from pathlib import Path
import symtable

import pytest

ROOT = Path(__file__).resolve().parents[1]


def undefined(source, name='module'):
    table = symtable.symtable(source, name, 'exec')
    known = {s.get_name() for s in table.get_symbols() if s.is_assigned() or s.is_imported() or s.is_namespace()}

    def scopes(scope):
        yield scope
        for child in scope.get_children():
            yield from scopes(child)
    known |= {s.get_name() for scope in scopes(table) for s in scope.get_symbols() if s.is_declared_global()}
    return sorted({s.get_name() for scope in scopes(table) for s in scope.get_symbols()
                   if s.is_referenced() and s.is_global() and s.get_name() not in known
                   and not hasattr(builtins, s.get_name()) and not s.get_name().startswith('__')})


def test_finds_a_missing_import():
    assert undefined('import os\ndef f(a):\n    return os.path, a, X0') == ['X0']


@pytest.mark.parametrize('path', sorted((ROOT/'compiler').glob('*.py')), ids=lambda p: p.stem)
def test_compiler_modules_define_every_name(path):
    assert undefined(path.read_text(), str(path)) == []
