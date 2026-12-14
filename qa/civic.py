"""Civic landmarks from the live game cab, passenger window and street."""
import gzip
import json

from browser import ROOT, OUT, chromium, serve, hardware
from stage import INIT, PAGE

# Distance along track in metres. Aim from the actual seat or cab (-1) eye.
VIEWS = [
    ('oodi', '10-0', 1745, 19, [-443, 15, -418]),
    ('oodi-in', '4-1', 5286, 20, [-443, 15, -418]),
    ('music', '4-0', 2714, -1, [-608, 14, -433]),
    ('music-in', '10-1', 4968, 24, [-619, 16, -439]),
    ('opera', '8-0', 264, 23, [-913, 13, -1314]),
    ('opera-in', '1-1', 6190, -1, [-910, 13, -1330]),
    ('library', '9-0', 5342, -1, [426, 29, -1530]),
    ('library-in', '3-1', 3851, 24, [426, 29, -1530]),
    ('paavali', '6-0', 6451, 24, [782, 35, -3066]),
    ('paavali-in', '8-1', 1720, 23, [774, 33, -3065]),
]
STREET = {
    'square': ([-536, 5.4, -351], [-444, 12, -422], 58, 11.5),
    'arch': ([-456, 5.4, -395], [-443, 13, -453], 65, 16),
    'hall': ([-545, 7, -377], [-596, 11, -449], 62, 22),
    'opera-west': ([-1028, 39, -1380], [-893, 14, -1290], 61, 13.2),
    'kallio': ([398, 23.8, -1500], [427, 27, -1530], 55, 11),
    'vallila': ([855, 48, -3081], [778, 32, -3071], 57, 14.5),
}
PREPARE = """async routes=>{
  const {scene,eye,city}=r
  const {Route}=await import('./core/route.js')
  const {makeCar,cameraInCar}=await import('./view/fleet.js')
  const {decorate}=await import('./view/decoration.js')
  const {file}=await import('./core/files.js')
  const {createTrack}=await import('./view/track.js')
  const {DutyTable,dutyRoutes}=await import('./core/duties.js')
  const table=new DutyTable(dutyRoutes(r.routes,r.paths.turns),await file('timetable.rc'),r.paths.turns)
  const track=createTrack(r.routes,r.paths,table)
  scene.add(track.railLayer,track.wireLayer,track.stops)
  const decor=decorate(city,await file('fronts.json'))
  const first=Object.keys(routes)[0]
  const tram=makeCar(new Route(first,routes[first]))
  scene.add(tram.group)
  window.hook=ctx=>{
    ctx.clock=ctx.hour*3600
    decor.update(ctx)
    track.update(eye,ctx)
  }
  window.ride=async ([name,key,s,seat,target])=>{
    tram.setRoute(new Route(key,routes[key]))
    tram.pose(s,{doors:0,doorSide:1,speed:8},{night:0,clock:46800,time:80,weather:'clear'})
    cameraInCar(eye,tram,seat<0?'cab':'saloon',{yaw:0,pitch:0},false,seat)
    await capture([eye.position.toArray(),target,56,13,'summer','clear'])
  }
  window.street=async view=>{
    tram.group.visible=false
    await capture([...view,'summer','clear'])
  }
}"""


def capture(folder, views, street):
    with gzip.open(ROOT/'web/city/paths.rc') as stream:
        routes = json.load(stream)['routes']
    out = OUT/folder
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 1152, 'height': 696})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route(url+'/kit', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        page.goto(url+'/kit')
        print(hardware(page), flush=True)
        page.evaluate(INIT)
        page.evaluate(PREPARE, {v[1]: routes[v[1]] for v in views})
        for view in views:
            page.evaluate('v=>ride(v)', view)
            page.screenshot(path=out/(view[0]+'.jpg'), quality=94)
        for key, view in street.items():
            page.evaluate('v=>street(v)', view)
            page.screenshot(path=out/(key+'.jpg'), quality=94)
        if errors:
            raise RuntimeError(errors)
        print('Saved', len(views)+len(street), 'views in', out)


if __name__ == '__main__':
    capture('civic', VIEWS, STREET)
