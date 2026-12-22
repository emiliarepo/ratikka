"""Weigh the minimap's worker alone, on an empty page.

    .venv/bin/python -m qa.minimap_memory STAGE [--web WEB] [--engine webkit]

WEB is web/ or a bundled copy of it. Prints the footprint that macOS charges the page's
process, in MB more than the empty page: once loaded, at its peak and after a ride.
"""
import argparse
from ctypes import CDLL, c_uint64
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import threading
import time

from playwright.sync_api import sync_playwright

from qa.regional_selector import ROOT, pinned_city

LIB = CDLL('/usr/lib/libproc.dylib')


def footprint(pid):
    """phys_footprint and its lifetime peak, from rusage_info_v4."""
    words = (c_uint64*40)()
    assert not LIB.proc_pid_rusage(pid, 4, words), 'Process has gone'
    return words[2+7]/2**20, words[2+28]/2**20


def webkit_pages():
    """WebKit's page processes belong to launchd, so nothing ties them to their browser."""
    out = subprocess.run(['ps', '-axo', 'pid,command'], capture_output=True, text=True).stdout.splitlines()
    return {int(line.split()[0]) for line in out if 'WebKit.WebContent' in line}


def page_process(browser, page, before):
    """The page's own process: other browsers may run on this computer."""
    if before is None:
        info = browser.new_browser_cdp_session().send('SystemInfo.getProcessInfo')['processInfo']
        found = [p['id'] for p in info if p['type'] == 'renderer']
    else:
        found = list(webkit_pages()-before)
    if len(found) > 1:
        # Whichever one works while the page does.
        used = {p: cpu(p) for p in found}
        page.evaluate('{const end=performance.now()+1500;while(performance.now()<end);}')
        found.sort(key=lambda p: cpu(p)-used[p])
    return found[-1]


def cpu(pid):
    words = (c_uint64*40)()
    return 0 if LIB.proc_pid_rusage(pid, 4, words) else words[2]


START = """({worker,rows,base,streets,file})=>{
  const w=window.worker=new Worker(worker,{type:'module'})
  window.ready=0;window.pictures=0
  w.onmessage=({data})=>{if('ready' in data)ready++;else{data.picture.close();pictures++}}
  w.postMessage({setup:{atlas:base+file,streets,network:base+'network.rc',rows,services:[],entrances:[],platforms:[]}})
}"""
DRAW = """async ([x,z,k])=>{
  const n=pictures
  worker.postMessage({frame:{x,z,k,size:432,dpr:2,dark:false,under:false,hero:''}})
  for(let i=0;pictures===n&&i<500;i++)await new Promise(r=>setTimeout(r,20))
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    parser.add_argument('--coast', action='store_true', help='without the streets, as on a tablet')
    parser.add_argument('--small', type=Path, help='a minimap.rc from compiler.minimap, before a city has it')
    args = parser.parse_args()
    network = json.loads(gzip.decompress((args.stage/'city/network.rc').read_bytes()))['routes']
    # The game's rows: no depot runs, and trains apart from the trams.
    rows = list({r['line']: dict(key=key, line=r['line'], vehicle='train' if r['line'] in 'PI' else None)
                 for key, r in network.items() if 'H' not in r['line']}.values())
    with pinned_city(args.stage, args.web, args.small) as url, sync_playwright() as pw:
        before = webkit_pages() if args.engine == 'webkit' else None
        browser = getattr(pw, args.engine).launch(**(dict(channel='chromium') if args.engine == 'chromium' else {}))
        page = browser.new_page()
        page.route('**/empty.html', lambda r: r.fulfill(content_type='text/html', body='<!doctype html><title>Empty</title>'))
        page.goto(url+'/empty.html')
        page.evaluate("new OffscreenCanvas(9,9).getContext('2d').fillRect(0,0,9,9)")
        time.sleep(1.5)
        pid = page_process(browser, page, before)
        empty, _ = footprint(pid)
        seen, stop = [empty], threading.Event()

        def sample():
            while not stop.wait(.01):
                seen.append(footprint(pid)[0])
        thread = threading.Thread(target=sample)
        thread.start()
        try:
            folder = args.web/'app'
            worker = '/app/'+next(folder.glob('mini-worker-*.js')).name if folder.exists() else '/ui/map/mini-worker.js'
            city = '/city/r/'+sha256((args.stage/'release.json').read_bytes()).hexdigest()+'/'
            began = time.perf_counter()
            page.evaluate(START, dict(worker=worker, rows=rows, base=url+city, streets=not args.coast,
                                      file='minimap.rc' if args.small else 'kartta.rc'))
            page.wait_for_function('ready===2', timeout=120000)
            took = time.perf_counter()-began
            peak = max(seen)
            time.sleep(2)
            print(f'loading took {took:.1f} s · peak +{peak-empty:.0f} MB · loaded +{footprint(pid)[0]-empty:.0f} MB', flush=True)
            # Line 12 end to end on foot, by tram and as a train would see it.
            shape = network['12-0']['shape']
            for k in (.42, .18, .08):
                spots, began = shape[::max(1, len(shape)//25)], time.perf_counter()
                for x, z in spots:
                    page.evaluate(DRAW, [x, z, k])
                print(f'{(time.perf_counter()-began)/len(spots)*1000:.0f} ms a picture at {k} px a metre', flush=True)
            time.sleep(5)
            print(f'after 78 pictures +{footprint(pid)[0]-empty:.0f} MB · highest +{max(seen)-empty:.0f} MB', flush=True)
        finally:
            stop.set()
            thread.join()
            browser.close()


if __name__ == '__main__':
    main()
