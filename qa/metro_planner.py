"""Use the public route picker for Metro journeys in the real client."""
from qa.trip import choose, go, set_time


def select_metro(page, mode, station, direction=None, line='M1', *, time='12:00', touch=False):
    """Choose one physical station by its west-to-east position."""
    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    size = page.evaluate('ratikka.subway.data.stations.length')
    assert 0 <= station < size
    if direction is None:
        direction = int(station == size - 1)
    if not page.locator('#page .line-tile').count():
        click(f'#menu [data-do={mode}]')
    # The two branches share a station inventory, but each line lists just its own stops.
    name = page.evaluate('i=>ratikka.subway.data.stations[i].fi', station)
    choose(page, f'{line}-{direction}', name, touch=touch)
    assert page.inner_text('[data-sub=from] b') == name
    set_time(page, time, 0, touch=touch)
    fleet = ('M300',) if line == 'M2' else ('M100', 'M200', 'M300')
    assert any(model in page.inner_text('#trip-next') for model in fleet)


def launch_metro(page, mode='ride', line='M1', touch=False):
    go(page, mode, touch=touch)
    page.wait_for_function('m=>ratikka.playing&&ratikka.metro?.journey.mode===m', arg=mode)
    if mode != 'walk':
        assert page.evaluate('ratikka.metro.journey.train.run.trip.line') == line
