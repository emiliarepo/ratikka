"""Use the public route picker for Metro journeys in the real client."""


def select_metro(page, mode, station, direction=None, line='M1', *, time='12:00', touch=False):
    """Choose one physical station by its west-to-east position."""
    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    size = page.evaluate('ratikka.subway.data.stations.length')
    assert 0 <= station < size
    if direction is None:
        direction = int(station == size - 1)
    if not page.locator('#route-dir').is_visible():
        click(f'#menu [data-do={mode}]')
    click('#route-dir')
    for code in ('M1', 'M2'):
        assert page.locator(f'.line-list [data-line={code}]').count() == 1
    click(f'.line-list [data-line={line}]')
    selected = page.locator('#route-dir')
    if selected.evaluate('b=>b.value') != f'{line}-{direction}':
        click('#route-bar [data-do=swap]')
    assert selected.evaluate('b=>b.value') == f'{line}-{direction}'
    index = size - 1 - station if direction else station
    if page.evaluate('ratikka.stage.metro?.easternBranch === "both"'):
        # The two branches share a station inventory but each picker lists just its own stops.
        name = page.evaluate('i=>ratikka.subway.data.stations[i].fi', station)
        index = page.locator('#station option', has_text=name).get_attribute('value')
    page.select_option('#station', str(index))
    assert page.input_value('#station') == str(index)
    if page.locator('[data-setting=real]').is_checked():
        page.locator('[data-setting=real]').uncheck()
    page.select_option('#day', '0')
    page.fill('#time', time)
    page.locator('#time').blur()
    if mode != 'walk':
        fleet = ('M300',) if line == 'M2' else ('M100', 'M200', 'M300')
        assert any(model in page.inner_text('.plan') for model in fleet)
        assert line in page.inner_text('.departure')
    assert not page.locator('.line-book[open]').count()


def launch_metro(page, mode='ride', line='M1', touch=False):
    button = page.locator('#screen [data-do=launch]')
    button.tap() if touch else button.click()
    page.wait_for_function('m=>ratikka.playing&&ratikka.metro?.journey.mode===m', arg=mode)
    if mode != 'walk':
        assert page.evaluate('ratikka.metro.journey.train.run.trip.line') == line
