import json

from qa.jam_watch import classify_result, update_summary


def test_classify_result_detects_jams_timeouts_and_passes():
    assert classify_result({'longest': 12}, 0, False) == ('pass', None)
    assert classify_result({'failure': 'empty street replay'}, 1, False) == ('skip', 'empty street replay')
    assert classify_result({'failure': 'duty clock frozen'}, 1, False) == ('jam', 'duty clock frozen')
    assert classify_result({'stalledLoop': {'cycle': [1, 2]}}, 0, False) == ('jam', 'stalled wait-for loop')
    assert classify_result({'roadStall': {'road': 42}}, 0, False) == ('jam', 'road blocked for 30 seconds')
    assert classify_result(None, 124, True) == ('timeout', 'case timed out')
    assert classify_result(None, 2, False)[0] == 'error'


def test_update_summary_deduplicates_findings(tmp_path):
    summary_path = tmp_path / 'summary.json'
    records = [
        {'ts': '2026-12-16T01:00:00+00:00', 'id': '9-0,1,08:00,0,1', 'hz': 15, 'status': 'pass', 'reason': None, 'command': 'c1'},
        {'ts': '2026-12-16T01:00:30+00:00', 'id': '11-1,4,06:03,3,4', 'hz': 60, 'status': 'skip', 'reason': 'empty street replay', 'command': 'c0'},
        {'ts': '2026-12-16T01:01:00+00:00', 'id': '9-0,1,08:15,2,5', 'hz': 15, 'status': 'jam', 'reason': 'road blocked for 30 seconds', 'command': 'c2'},
        {'ts': '2026-12-16T01:02:00+00:00', 'id': '9-0,1,08:15,2,5', 'hz': 15, 'status': 'jam', 'reason': 'road blocked for 30 seconds', 'command': 'c2'},
    ]
    summary = update_summary(summary_path, records)
    assert summary['counts'] == {'total': 4, 'pass': 1, 'skip': 1, 'jam': 2, 'timeout': 0, 'error': 0}
    assert summary['uniqueFindings'] == 1
    assert summary['findings'][0]['occurrences'] == 2
    saved = json.loads(summary_path.read_text())
    assert saved['uniqueFindings'] == 1
