import pytest

from qa.check_powers import unsafe


@pytest.mark.parametrize('code', [
    'h.div(38).pow(2)', 'pow(away,2)', 'one.sub(abs(dot(n,v))).pow(3)', 'pow(one.sub(max(0,dot(n,v))),4)',
    'face.max(0).oneMinus().pow(4)', 'mix(a,ray.y.abs().oneMinus().pow(5),b)', 'one.sub(abs(dot(normalView, eye))).pow(3)',
])
def test_a_base_that_can_fall_below_zero_is_reported(code):
    assert len(unsafe(code)) == 1


@pytest.mark.parametrize('code', [
    'h.pow2()', 'Math.pow(a,2)', 'one.sub(abs(dot(n,v)).min(1)).pow(3)', 'pow(one.sub(clamp(dot(n,v),0,1)),4)',
    'face.clamp(0,1).oneMinus().pow(4)', 'max(0,dot(a,b)).pow(7)',
])
def test_a_base_with_limits_passes(code):
    assert unsafe(code) == []
