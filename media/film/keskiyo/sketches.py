"""Play the sketches a and b, and the whole of c: python media/film/keskiyo/sketches.py [a b c]. Four processes, one to three minutes."""
import multiprocessing
import sys
import time

import form
import kello
import kipina
import yovuoro
from desk import OUT, master, perform

SKETCHES = dict(a=kipina, b=kello, c=yovuoro)

if __name__ == '__main__':
    began = time.time()
    sheets = [SKETCHES[name].compose() for name in sys.argv[1:] or SKETCHES]
    for sheet in sheets:
        (OUT/sheet.name).mkdir(parents=True, exist_ok=True)
        idle = set(sheet.parts)-{e['part'] for e in sheet.events}
        assert not idle, (sheet.name, idle)
    count = lambda job: sum(e['hold']+.3 for e in job[0].events if e['part'] == job[1])
    jobs = sorted(((sheet, name) for sheet in sheets for name in sheet.parts), key=count, reverse=True)
    with multiprocessing.Pool(4) as pool:
        for _ in pool.imap_unordered(perform, jobs, 1):
            pass
        print('played', round(time.time()-began), 's', flush=True)
        for result in pool.imap_unordered(master, sheets):
            print(result, flush=True)
    for sheet in sheets:
        if hasattr(sheet, 'accents'):
            form.write(OUT/'cues.json', sheet.accents)
    print(round(time.time()-began), 's')
