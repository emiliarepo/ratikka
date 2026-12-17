"""Actual private app Explore -> eastern entrance -> stable Continue.
No rail/walk service fixture, invented pose, or global scene mutation.
"""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
from browser import ROOT, chromium
from fleet_menu import ready
from metro_checkpoint import action, test_site
from metro_east_live import START, SLOT, boot
from metro_tapiola_h_acceptance import click

ENTRANCES={
 'n418089230':'Herttoniemi A','n418089231':'Herttoniemi B',
 'n11665735058':'Herttoniemi C1','n11665735059':'Herttoniemi C2',
 'n2118430349':'Siilitie A','n13070295133':'Siilitie B',
 'n663817612':'Itäkeskus A','n663817610':'Itäkeskus B',
 'n664811218':'Itäkeskus C','n11947656005':'Itäkeskus D',
}

STATE="""()=>{const a=ratikka,j=a.metro?.journey,w=j?.eastWalk,g=a.game.walker
return {person:j?.person??g,entrance:w?.route.id,station:j?.station.id,deck:j?.direction,
  available:w?.lift?.state().available,loading:a.loading,game:a.game.mode,play:a.playing,
  msg:document.querySelector('#load')?.textContent}}
"""

def capture(p):
    return p.evaluate(STATE)


def comparable(a,b):
    assert a['entrance']==b['entrance'] and a['station']==b['station'] and a['deck']==b['deck'],(a,b)
    diff=math.dist([a['person'][k] for k in ('x','y','z')],[b['person'][k] for k in ('x','y','z')])
    assert diff<.02,(diff,a,b)
    assert a['person']['bearing']==b['person']['bearing'] and a['person']['pitch']==b['person']['pitch']
    return diff


def exercise(client,base,door,hz,resume):
    touch=hz==60
    p=client.new_page(viewport=dict(width=390 if touch else 1320,height=844 if touch else 820),
                      has_touch=touch,is_mobile=touch)
    notes=[];errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda e: notes.append(e.text) if e.type in ['error','warning'] else None)
    # Store only in this isolated browser context.
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%(0 if touch else 2))
    p.set_default_timeout(30000)
    try:
        boot(p,base)
        click(p,'#menu [data-do=walk]',touch)
        p.locator('#station').select_option(door)
        click(p,'#screen [data-do=launch]',touch)
        p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        p.wait_for_selector('#load',state='hidden')
        start=capture(p)
        assert not start.get('entrance'),start
        # The real game receives the same WASD input. Mobile widths use a
        # touch planner and UI plus keyboard movement to hold one exact key.
        p.locator('#world').focus()
        p.keyboard.down('w')
        try: p.wait_for_function('x=>ratikka.metro?.journey.eastWalk?.route.id===x',arg=door,timeout=20000)
        finally: p.keyboard.up('w')
        through=capture(p)
        assert through['entrance']==door,through
        if resume:
            action(p,'pause')
            paused=capture(p)
            checkpoint=p.evaluate('k=>JSON.parse(localStorage.getItem(k))',SLOT)
            assert checkpoint['eastAccess']['entrance']==door and checkpoint['mode']=='walk',checkpoint
            action(p,'home')
            ready(p)
            p.reload(wait_until='domcontentloaded')
            ready(p)
            p.wait_for_function('!!ratikka.subway')
            p.evaluate("""()=>{const s=ratikka.subway,r=s.restore.bind(s);s.restore=v=>{
                const ok=r(v)
                if(ok)window.restoredPoint={...ratikka.metro.journey.person}
                return ok
            }}""")
            action(p,'continue')
            p.wait_for_function('x=>ratikka.metro?.journey.eastWalk?.route.id===x&&!!window.restoredPoint',arg=door)
            restored=capture(p)
            restored['person']=p.evaluate('window.restoredPoint')
            drift=comparable(paused,restored)
        else:
            drift=None
        assert p.evaluate('localStorage.getItem("ratikka.v1.session")') is None
        assert not errors,errors
        print(json.dumps(dict(entrance=ENTRANCES[door],door=door,width=390 if touch else 1320,
            viewportReference=hz,start=start['person'],through=through['person'],resumeDrift=drift)),flush=True)
    except Exception:
        print(json.dumps(dict(door=door,state=capture(p),notes=notes[-12:],errors=errors[-12:])),flush=True)
        raise
    finally:
        p.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('metro_sha')
    parser.add_argument('--door',action='append',choices=ENTRANCES)
    parser.add_argument('--hz',type=int,choices=(15,60))
    parser.add_argument('--resume',action='store_true')
    args=parser.parse_args()
    assert sha256((args.city/'metro-east-preview.rc').read_bytes()).hexdigest()==args.metro_sha
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(args.city)
        for hz in ([args.hz] if args.hz else [15,60]):
            for door in args.door or ENTRANCES:
                exercise(c,base,door,hz,args.resume)

if __name__=='__main__':
    main()
