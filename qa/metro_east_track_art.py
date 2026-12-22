"""Use the exact private railway-study bytes to check native visible track art.

This measures only running rails, ballast ribs and sleepers. It does not
claim a private playable pack or native bridge and terrain support.
"""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
from qa.browser import ROOT, chromium, serve
from qa.metro_east_dock_art import STUDIES

TAPIOLA='ba06425b4070e213e52fc7480f7cab57cc8a4b04ee9acbc956ce9e8554435612'
SHELL='<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'
PROBE=r"""async({dirs,quality})=>{
  const T=await import('three')
  const {createEastTracks}=await import('/metro/east/tracks.js')
  const {eastTrackOwnership}=await import('/metro/east/track-bounds.js')
  const scene=new T.Scene(),render=new T.WebGLRenderer({antialias:true})
  const camera=new T.PerspectiveCamera(54,1.6,.035,900)
  scene.background=new T.Color(0x9ca9b1)
  scene.add(new T.HemisphereLight(0xffefd7,0x90979b,1.7))
  const track=createEastTracks(dirs,[],quality==='high')
  scene.add(track.group);render.setSize(912,570)
  const beds=track.group.children.filter(x=>x.name.startsWith('Metro rails'))
  const ties=track.group.children.filter(x=>x.name.startsWith('Metro sleepers'))
  let drawn=0,poses=0
  for(const d of dirs){
    const owner=eastTrackOwnership(d)
    if(d.id===0?owner.a<d.bridge[1]:owner.b>d.bridge[0])throw Error('Legacy bridge has two mesh authors')
    const bounds=d.corridorSections.map(r=>Math.max(0,Math.min(owner.b,r.toS)-Math.max(owner.a,r.fromS)))
    if(Math.abs(bounds.reduce((a,b)=>a+b,0)-owner.b+owner.a)>.003)throw Error('Gap in source section ownership')
    // Several true study stations and open/covered segments, not a mock track.
    for(const s of [owner.a+2,...d.checks.filter(s=>owner.a<s&&owner.b>s),owner.b-2]){
      const nearest=d.points.reduce((best,p)=>Math.abs(p[0]-s)<Math.abs(best[0]-s)?p:best)
      const [_,x,y,z]=nearest
      track.update({x,y,z})
      const active=beds.filter(x=>x.visible)
      if(!active.length||active.length===beds.length)throw Error('Broken section streaming')
      camera.position.set(x+4,y+2.08,z+9);camera.lookAt(x,y+.10,z)
      render.render(scene,camera)
      if(render.getContext().getError()||!render.info.render.calls)throw Error('No track in native renderer')
      drawn+=render.info.render.calls;poses++
    }
  }
  track.update({x:0,y:10000,z:0})
  if(track.group.children.some(x=>x.visible))throw Error('Track LOD visible outside its tier')
  track.dispose()
  if(track.group.parent||track.group.children.length)throw Error('Track geometry not released')
  render.dispose()
  return {quality,railChunks:beds.length,sleeperChunks:ties.length,poses,drawn,
    boundaries:dirs.map(eastTrackOwnership)}
}"""

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('study',type=Path)
    parser.add_argument('old_metro',type=Path)
    args=parser.parse_args()
    raw=args.study.read_bytes()
    old=args.old_metro.read_bytes()
    assert sha256(raw).hexdigest() in STUDIES and sha256(old).hexdigest()==TAPIOLA
    study,base=map(lambda b:json.loads(gzip.decompress(b)),[raw,old])
    dirs=[]
    for group,d in zip(study['renderRoutes'],base['directions']):
        r=group[0]; points=r['centresWithQualifiedProfile']
        assert r['direction']==d['id']
        sections=[dict(s,fromS=max(s['fromS'],points[0][0]),toS=min(s['toS'],points[-1][0])) for s in r['sourceSurfaceSegments']]
        sections=[s for s in sections if s['toS']>s['fromS']]
        shift=r['exactLegacyTransform']['sAdd']
        dirs.append(dict(id=d['id'],points=points,stops=[],corridorSections=sections,
               bridge=[x+shift for x in d['bridge']],underpass=[x+shift for x in d['underpass']],
               checks=[e['s'] for e in r['newBoardingEdges']]))
    with serve(ROOT/'web') as base_url,chromium() as c:
        for quality in ('light','high'):
            p=c.new_page()
            p.route(base_url+'/',lambda r:r.fulfill(content_type='text/html',body=SHELL))
            p.goto(base_url+'/')
            print(json.dumps(p.evaluate(PROBE,dict(dirs=dirs,quality=quality))),flush=True)
            p.close()

if __name__=='__main__':
    main()
