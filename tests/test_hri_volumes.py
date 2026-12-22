import pytest

from compiler.sources.hri.volumes import (
    DEMAND_BOUNDS,
    METADATA,
    calibrate_edge_demand,
    normalize_count_stations,
    write_stations,
)

ORIGIN = (25496500.0, 6673000.0)


def test_normalize_count_stations_metadata_and_dedup(tmp_path):
    records = [
        {'id': 'man_1', 'name': 'Mannerheimintie', 'easting': 25496500.0, 'northing': 6673100.0, 'adt': 28500},
        {'id': 'man_1', 'name': 'Mannerheimintie', 'easting': 25496500.0, 'northing': 6673100.0, 'adt': 28500},
        {'id': 'side_1', 'name': 'Quiet St', 'x': 25497000.0, 'y': 6673200.0, 'daily_volume': 900},
    ]
    payload = normalize_count_stations(records, 'motor', ORIGIN)
    assert payload['metadata']['licence'] == 'CC BY 4.0'
    assert payload['metadata']['crs'] == 'EPSG:3879'
    assert len(payload['stations']) == 2
    assert payload['stations'][0]['id'] == 'motor:man_1'
    assert payload['stations'][0]['x'] == 0.0
    assert payload['stations'][0]['z'] == -100.0

    rec = write_stations(tmp_path / 'motor.json', payload)
    assert rec['count'] == 2
    assert len(rec['sha256']) == 64


def test_normalize_rejects_conflicting_station_id():
    records = [
        {'id': 'dup', 'easting': 25496500.0, 'northing': 6673100.0, 'adt': 10000},
        {'id': 'dup', 'easting': 25496500.0, 'northing': 6673100.0, 'adt': 20000},
    ]
    with pytest.raises(ValueError, match='Conflicting HRI count station ID'):
        normalize_count_stations(records, 'motor', ORIGIN)


def test_busy_arterial_and_quiet_side_street_remain_distinct():
    stations = [
        {'id': 'motor:arterial', 'kind': 'motor', 'x': 100.0, 'z': 0.0, 'daily': 32000.0},
        {'id': 'motor:quiet', 'kind': 'motor', 'x': 1000.0, 'z': 0.0, 'daily': 750.0},
        {'id': 'cycle:baana', 'kind': 'cycle', 'x': 100.0, 'z': 0.0, 'daily': 6800.0},
    ]
    edges = [
        {'w': 1, 'highway': 'primary', 'p': [(80.0, 0.0), (120.0, 0.0)]},
        {'w': 2, 'highway': 'residential', 'p': [(80.0, 20.0), (120.0, 20.0)]},
        {'w': 3, 'highway': 'living_street', 'p': [(980.0, 0.0), (1020.0, 0.0)]},
    ]
    car_demand = calibrate_edge_demand(edges, 'car', stations=stations)
    assert car_demand[0] > 1.35
    assert car_demand[0] > car_demand[1] * 1.5
    assert car_demand[2] < 0.5
    for d in car_demand:
        assert DEMAND_BOUNDS[0] <= d <= DEMAND_BOUNDS[1]

    cycle_edges = [
        {'w': 10, 'highway': 'cycleway', 'p': [(90.0, 0.0), (110.0, 0.0)]},
        {'w': 11, 'highway': 'residential', 'p': [(980.0, 0.0), (1020.0, 0.0)]},
    ]
    cycle_demand = calibrate_edge_demand(cycle_edges, 'cycle', stations=stations)
    assert cycle_demand[0] > 1.25
    assert cycle_demand[0] > cycle_demand[1] * 2.0
    assert METADATA['cyclist_counts']['licence'] == 'CC BY 4.0'
