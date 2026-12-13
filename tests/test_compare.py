import pytest
from qa.compare import measure, verify_pose


def test_skip_warmup_and_track_missing_gpu_queries():
    sample = measure([[900, 600]] * 60 + [[6, None], [8, 2], [12, 0], [52, 4]], 4)
    assert sample['frames'] == 4 and sample['samples'] == 2
    assert (sample['median'], sample['gpu95'], sample['worst']) == (8, 4, 52)
    assert sample['over50'] == 1
    with pytest.raises(ValueError):
        measure([[5, 6]] * 60 + [[0, 3]], 1)


def test_same_sun_and_camera():
    scene = dict(sun=[1, 0, 0], eye=[0, 0, 2], forward=[0, 0, -1], fov=56)
    run = dict(**scene, size=[1440, 900], warmup=60, measurement='offscreen_gpu_wait')
    verify_pose(scene, run)
    for k in ['sun', 'eye', 'forward']:
        with pytest.raises(ValueError, match=k):
            verify_pose(scene, dict(run, **{k: [0, 1, 0]}))
