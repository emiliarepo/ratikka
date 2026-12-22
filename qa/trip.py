"""Choose a trip in the real client the way a player does. Import this from a check that opens the page itself."""


def press(page, selector, touch=False):
    item = page.locator('#page '+selector).first
    item.tap() if touch else item.click()


def chosen(page):
    return page.evaluate('ratikka.pages.form.key')


def choose(page, key, stop=None, *, touch=False):
    """Pick a line and direction such as 12-1, and optionally a stop by its index or part of its name."""
    press(page, f'.line-tile[data-line="{key.split("-")[0]}"]', touch)
    if chosen(page) != key:
        press(page, f'[data-do=way][data-value="{key}"]', touch)
    assert chosen(page) == key, (chosen(page), key)
    if stop is not None:
        press(page, '[data-sub=from]', touch)
        press(page, f'[data-do=stop][data-value="{stop}"]' if isinstance(stop, int) else f'[data-do=stop]:has-text("{stop}")', touch)
        assert page.locator('#page.deep').count() == 0


def set_time(page, time, day=None, *, touch=False):
    """Turn off the live time and set a clock time, and optionally a day from 0 for Monday."""
    press(page, '[data-sub=when]', touch)
    if page.locator('#real').is_checked():
        page.locator('#page .switch').click()
    page.fill('#time', time)
    page.locator('#time').blur()
    if day is not None:
        press(page, f'[data-do=day][data-value="{day}"]', touch)
    press(page, '[data-do=back]', touch)


def go(page, mode=None, *, touch=False):
    """Start with Drive, Ride or Walk, or with the button the page suggests."""
    press(page, f'[data-do=launch][data-mode={mode}]' if mode else '[data-main]', touch)
