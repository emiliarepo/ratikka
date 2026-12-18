"""Same recorded High camera inside the Lauttis B upper shaft (art comparison only).

This directly seats the ordinary Stage camera at a measured gameplay pose in a
private browser. It is intentionally not an input, continuity or access proof.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready

pose={
    'x':-3640.8853441785363,'y':4.577706111469411,'z':1129.054981479342,
    'bearing':-1.9423333333333204,'pitch':-.048,
}
parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('shot',type=Path)
parser.add_argument('--require-skirt',action='store_true')
parser.add_argument('--require-head-air',action='store_true')
args=parser.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
args.shot.parent.mkdir(parents=True,exist_ok=True)
with chromium() as c:
    page=c.new_page(viewport=dict(width=1280,height=820))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(v in m.text.lower() for v in ('shader','webgl','validate_status')) else None)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
    page.goto(args.base+'/?qa&lauttasaari-street&lauttis-upper-qa',wait_until='domcontentloaded')
    ready(page);page.wait_for_function('ratikka.subway?.data.stations.length===16')
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option('n4709018766')
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    page.locator('#load').wait_for(state='hidden')
    result=page.evaluate("""async p=>{
      const a=ratikka,s=a.stage,g=a.game
      // Match recorded pitch, bearing and a fixed original Stage eye, with no
      // inertia/bob carried from the test's title camera or spawn.
      a.playing=false;a.stale=false;g.paused=true;g.view='walk'
      await s.city.prepare({x:p.x,z:p.z,tx:Math.sin(p.bearing),tz:-Math.cos(p.bearing)})
      s.lens.reset()
      if(!s.frameSharedWalk(0,g.clock,p,{x:0,z:0}))throw Error('No original Stage frame')
      const gl=s.display.getContext()
      const skirts=Object.fromEntries(['-20_5','-19_5'].map(key=>{
        const m=s.city.active.get(key)?.field.material
        const program=m&&s.display.properties.get(m)?.currentProgram?.program
        return [key,{selected:m?.customProgramCacheKey().includes('bSkirtN')??false,air:m?.customProgramCacheKey().includes('bShaftAir')??false,
          linked:!!program&&gl.getProgramParameter(program,gl.LINK_STATUS)}]
      }))
      return {camera:s.camera.position.toArray(),quaternion:s.camera.quaternion.toArray(),clock:g.clock,
        terrain:s.city.ground.surface(p.x,p.z,p.y),skirts,
        fitted:s.city.ground.surface(-3646.9,1131.3),
        originalVerge:s.city.ground.surface(-3650.57,1135.56),
        renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
    }""",pose)
    page.locator('#world').screenshot(path=args.shot)
    print(json.dumps(dict(pose=pose,result=result,errors=errors)),flush=True)
    assert not errors and 'Metal' in result['renderer'],(errors,result)
    if args.require_skirt:
        assert all(v['selected'] for v in result['skirts'].values()),result
        assert result['skirts']['-20_5']['linked'],result
    if args.require_head_air:
        assert all(v['air'] and v['linked'] for v in result['skirts'].values()),result
        assert result['fitted']['blocked'] and result['fitted']['kind']=='metro-structure' and not result['originalVerge']['blocked'],result
