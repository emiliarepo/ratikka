"""Tests for Väylävirasto maritime navigation mark normalization."""
from compiler.sources.hri.maritime import classify_mark, normalize_maritime_collection


def test_classify_mark_categories():
    assert classify_mark({'turvalaitetyyppifi': 'Vasen reunamerkki'}) == 'port'
    assert classify_mark({'turvalaitetyyppifi': 'Oikea reunamerkki'}) == 'starboard'
    assert classify_mark({'turvalaitetyyppifi': 'Pohjoisviitta'}) == 'cardinal_n'
    assert classify_mark({'turvalaitetyyppifi': 'Linjamerkki'}) == 'leading'
    assert classify_mark({'laatu': 'Pääloisto'}) == 'beacon'
    assert classify_mark({}) == 'buoy'


def test_normalize_maritime_collection_flattens_multipoints_deterministically():
    raw = {
        'type': 'FeatureCollection',
        'features': [
            {
                'id': 'b',
                'properties': {'turvalaitenumero': '11445', 'nimifi': 'Valkosaari alempi', 'nimisv': 'Blekholm nedre',
                               'turvalaitetyyppifi': 'Linjamerkki', 'valaistu': 'K'},
                'geometry': {'type': 'MultiPoint', 'coordinates': [[25498166.7299, 6671842.2948]]},
            },
            {
                'id': 'a',
                'properties': {'turvalaitenumero': '10001', 'nimifi': 'Kruunuvuorenselkä', 'nimisv': 'Kronbergsfjärden',
                               'turvalaitetyyppifi': 'Vasen reunamerkki', 'valaistu': 'E'},
                'geometry': {'type': 'Point', 'coordinates': [25499100.1234, 6672500.5678]},
            },
        ],
    }
    norm = normalize_maritime_collection(raw, 'vesivaylatiedot:turvalaitteet_uusi')
    assert norm['metadata']['licence'] == 'CC BY 4.0'
    assert norm['crs']['properties']['name'] == 'EPSG:3879'
    ids = [f['id'] for f in norm['features']]
    assert ids == ['turvalaitteet_uusi/10001', 'turvalaitteet_uusi/11445']
    assert norm['features'][0]['properties']['kind'] == 'port'
    assert norm['features'][0]['properties']['lit'] is False
    assert norm['features'][1]['properties']['kind'] == 'leading'
    assert norm['features'][1]['properties']['lit'] is True
    assert norm['features'][1]['geometry'] == {'type': 'Point', 'coordinates': [25498166.73, 6671842.295]}
