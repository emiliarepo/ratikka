"""Ensure adjacent glazing blocks normal Explore visits outside the usable lane."""
import json
from argparse import ArgumentParser
from urllib.parse import urlparse
from datetime import datetime,timezone
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import CENTRAL,INSTALL,wait_key

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
base=parser.parse_args().base.rstrip('/')
url=urlparse(base)
assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and not url.path
with chromium() as c:
 for width in [1320,390]:
    p=c.new_page(viewport=dict(width=width,height=820),has_touch=width<500,is_mobile=width<500)
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
    p.goto(base+'/?qa&central-street',wait_until='domcontentloaded')
    ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
    p.get_by_role('button',name='Explore on foot').click()
    p.locator('#station').select_option(CENTRAL)
    p.get_by_role('button',name='Start walking').click()
    p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    p.evaluate(INSTALL,CENTRAL)
    p.locator('#world').focus()
    wait_key(p,'w','streetQA.snapshot().offset>2.65')
    wait_key(p,'a',"""()=>{const {e}=streetQA,p=streetQA.snapshot().pose;
      return (p.x-e.x)*Math.cos(e.bearing)+(p.z-e.z)*Math.sin(e.bearing)<-2.27}""")
    wait_key(p,'ArrowRight',"""()=>{const {e}=streetQA,p=streetQA.snapshot().pose;
      return Math.cos(e.bearing-p.bearing)<-.9995}""")
    # Keep ordinary movement held long enough to attempt to walk through.
    p.keyboard.down('w')
    try:
        p.wait_for_function('streetQA.snapshot().offset<.27')
        p.wait_for_timeout(1700)
    finally:p.keyboard.up('w')
    blocked=p.evaluate('streetQA.snapshot()')
    assert not blocked['metro'] and -.16<blocked['offset']<.16,blocked
    wait_key(p,'s','streetQA.snapshot().offset>2.5')
    print(json.dumps(dict(width=width,blocked=blocked,returned=p.evaluate('streetQA.snapshot()'))),flush=True)
    p.close()
