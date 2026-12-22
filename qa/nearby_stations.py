"""Compare each distant Metro entrance with and without station culling.

Run PYTHONPATH=.:qa python -m qa.nearby_stations STAGE. Both renders share one
page, camera and scene state, so every differing pixel comes from the culling.
The eye stands just outside each limit, in front of and beside every entrance
component, at 1.7 m and 25 m above the ground. With --phone the page is a touch
page with its shorter limits, including those that hold aboard a tram.
"""
import argparse
from pathlib import Path

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

COMPARE = """async ([index,distance,turn,up,aboard])=>{
  const s=player.stage,p=s.streetAccess.portals,door=p.components[index],gl=s.gl
  player.loading=true
  const [x,y,z]=door.threshold.point,t=door.threshold.outward+turn
  const ex=x+Math.sin(t)*distance,ez=z-Math.cos(t)*distance
  await s.prepareEmergence({x:ex,z:ez,tx:-Math.sin(t),tz:Math.cos(t)})
  const ground=s.city.ground.surface(ex,ez,y)?.y??y
  player.game.startOnFoot(43200,{x:ex,y:ground,z:ez,bearing:0,pitch:0})
  s.camera.position.set(ex,ground+up,ez)
  for(let i=0;i<3;i++)s.frame(1/60,{})
  s.camera.position.set(ex,ground+up,ez)
  s.camera.lookAt(x,y+1,z)
  s.camera.updateMatrixWorld(true)
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,info=s.display.info
  const shot=draw=>{
    info.reset()
    const pixels=new Uint8Array(w*h*4)
    draw(()=>s.display.render(s.scene,s.camera))
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    return [pixels,info.render.calls,info.render.triangles]
  }
  const [all,calls,triangles]=shot(render=>render())
  const [near,nearCalls,nearTriangles]=shot(render=>stationCulling(s.camera.position,render,false,aboard))
  let changed=0
  for(let i=0;i<all.length;i+=4)
    if(Math.max(Math.abs(all[i]-near[i]),Math.abs(all[i+1]-near[i+1]),Math.abs(all[i+2]-near[i+2]))>8)changed++
  return {name:door.group.name||door.label,changed,calls,nearCalls,triangles,nearTriangles,error:gl.getError()}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--limit', type=int, default=150, help='Largest accepted pixel difference at 960 x 600')
    parser.add_argument('--part', type=int, nargs=2, default=(0, 1), help='Index and total for parallel runs')
    parser.add_argument('--phone', action='store_true')
    args = parser.parse_args()
    cases = [(distance, up, False) for distance in (210, 910) for up in (1.7, 25)]
    if args.phone:
        cases = [(65, 1.7, False), (410, 1.7, False), (410, 25, False), (28, 3.4, True)]
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 960, 'height': 600}, has_touch=args.phone, is_mobile=args.phone)
        page.set_default_timeout(180000)

        def expose(route):
            response = route.fetch()
            source = response.text()
            needle = 'return function draw('
            assert source.count(needle) == 1
            route.fulfill(response=response, body=source.replace(needle, 'return window.stationCulling = function draw('))

        page.route('**/scene/nearby.js*', expose)
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        count = page.evaluate('player.stage.streetAccess.portals.components.length')
        worst = 0
        for index in range(args.part[0], count, args.part[1]):
            for distance, up, aboard in cases:
                for turn in (0, 1.6):
                    row = page.evaluate(COMPARE, [index, distance, turn, up, aboard])
                    assert not row['error'], row
                    worst = max(worst, row['changed'])
                    if row['changed'] or up == 25 and not turn:
                        print(distance, turn, up, row, flush=True)
        print('largest difference', worst, 'pixels')
        assert worst <= args.limit


if __name__ == '__main__':
    main()
