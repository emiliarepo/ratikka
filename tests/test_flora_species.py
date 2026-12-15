"""Helsinki tree register genera map onto the nine client species."""
import pytest

from compiler.space import TREE_KINDS, tree_kind
from compiler.bake import DISTANT_CLASS, DISTANT_KINDS


class Row(dict):
    pass


@pytest.mark.parametrize('genus,kind',[
    ('Pinus sylvestris','pine'),('Picea abies','spruce'),('Larix decidua','spruce'),
    ('Betula pendula','birch'),('Populus tremula','birch'),('Alnus glutinosa','birch'),
    ('Tilia cordata','linden'),('Fraxinus excelsior','linden'),('',"linden"),
    ('Acer platanoides','maple'),('Quercus robur','oak'),('Sorbus aucuparia','rowan'),
    ('Salix alba','willow'),('Prunus padus','cherry'),('Malus domestica','cherry'),
    ('ACER PLATANOIDES','maple'),
])
def test_genus_classification(genus,kind):
    assert tree_kind(Row(suku=genus))==kind


def test_fallbacks_and_needleleaf():
    assert tree_kind(Row(genus='Quercus rubra'))=='oak'
    assert tree_kind(Row(leaf_type='needleleaved'))=='spruce'
    assert tree_kind(Row())=='linden'
    assert tree_kind(Row(suku=None,genus=None))=='linden'


def test_all_nine_kinds_are_produced_and_have_a_distant_class():
    found={tree_kind(Row(suku=g)) for g in
           ('Pinus','Picea','Betula','Tilia','Acer','Quercus','Sorbus','Salix','Prunus')}
    assert found==set(TREE_KINDS) and len(found)==9
    for kind in TREE_KINDS:
        assert DISTANT_CLASS.get(kind,kind) in DISTANT_KINDS
