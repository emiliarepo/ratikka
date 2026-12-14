"""Run with PYTHONPATH=qa after building the web client and installing the city."""
import base64
import json
import subprocess

from browser import ROOT, OUT, chromium, serve
from linjat3 import SETUP

SHOTS = {
    'railway0': [-527.48,-1725.14,-477.57,4,-1739.73,65,'8-0',-1],
    'railway1': [-451.24,-1750.44,-501.43,4,-1736.83,65,'8-1',-1],
    'velodromi0': [35.04,-3264.01,4.8,15.2,-3306.32,65,'1T-0',-1],
    'velodromi1': [-14.19,-3327.11,16.04,16,-3284.8,65,'1T-1',-1],
    'kamp0': [-869.91,380.48,-850.73,13.3,370.46,65,'5T-0',-1],
    'kamp1': [-844.11,344.58,-851.4,13.5,365.29,65,'5T-1',-1],
    'simon0': [-655.24,112.34,-642.36,17.4,130.14,65,'5-0',-1],
    'simon1': [-643.37,118.09,-657.46,16.5,101.34,65,'5-1',-1],
    'bridge0': [-2087.8,1066.93,-2100.57,8,1035.42,65,'5-0',6],
    'bridge1': [-2097.96,1050.05,-2085.12,8,1081.54,65,'5-1',8],
    'west': [-1677,2123.9,-1660.93,4.2,2093.94,65,'5T-1',-1],
    'east0': [777.97,244.79,807.27,6,261.92,65,'5-0',-1],
    'east1': [818.93,266.25,790.38,7,247.8,65,'5-1',-1],
    'saukonkatu': [-1919.66,1323.09,-1931.15,3.8,1306.71,65],
    'kamp-side': [-853.36,353.86,-855.77,13.5,381.71,65],
}
WALKS = {
    'bridge0': [-2086.74,1053.55,-2094.26,1035.02],
    'bridge1': [-2098.98,1063.43,-2091.43,1081.95],
    'west': [-1666.06,2116.16,-1656.6,2098.55],
    'saukonkatu': [-1919.66,1323.09,-1931.15,1306.71],
    'kamp-side': [-853.36,353.86,-861.83,366.6],
}


def directory(page, field):
    page.locator(field).click()
    rows = page.locator('.line-book[open] .line-list button')
    rows.first.wait_for()
    labels = rows.evaluate_all("""rows=>rows.map(b=>[b.dataset.line,b.innerText,!!b.querySelector('.line-beta')])""")
    page.keyboard.press('Escape')
    return {line: (text, beta) for line, text, beta in labels}


def main():
    report = subprocess.check_output(['node', 'qa/service_acceptance.mjs', 'web/city', '--list'], cwd=ROOT, text=True)
    records = [json.loads(row) for row in report.splitlines()]
    assert records
    output = OUT / 'service'
    output.mkdir(exist_ok=True, parents=True)
    with serve(ROOT / 'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=1200, height=800))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url + '/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        page.locator('[data-do=drive]:visible').first.click()
        menu = directory(page, '#route-dir')
        for action in ('back', 'walk', 'launch', 'map'):
            page.locator(f'[data-do={action}]:visible').first.click()
        atlas = directory(page, '#find-dir')
        for row in records:
            line = row['key'].rsplit('-', 1)[0]
            assert menu[line] == atlas[line], (line, menu[line], atlas[line])
            assert menu[line][1] == row['beta'], line
        print(len(records), 'service samples, matching labels', menu['5'], menu['5T'], flush=True)
        page.reload()
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        page.evaluate(SETUP, dict(low=False, skip=False))
        for name, camera in SHOTS.items():
            shot = page.evaluate('q=>window.shoot(q)', camera)
            (output / (name + '.png')).write_bytes(base64.b64decode(shot.pop('pixels')))
            print(name, shot, flush=True)
            assert not shot['blocked'], name
        for name, path in WALKS.items():
            for points in (path, path[2:] + path[:2]):
                result = page.evaluate('q=>window.walk(q)', points)
                print(name, result, flush=True)
                assert result['i'] == result['n'], name
        assert not errors, errors


if __name__ == '__main__':
    main()
