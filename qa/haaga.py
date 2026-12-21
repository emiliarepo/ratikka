"""Alight, walk each western branch exit both ways and reboard the same service."""
from argparse import ArgumentParser
from pathlib import Path

from qa.browser import chromium
from qa.metro_east_through import eastern_city


def journeys(side):
    r = side * 10.6
    street = -18 if side < 0 else 21
    yield 'Pohjois-Haaga', (-3453.93, -6747.62, .393), [
        [(side*5, 18), (r, 18), (r, 0), (street, 0)],
        [(side*5, -3), (r, -3), (r, -7, 22.94), (r, -11), (side*14, -11), (side*14, 0), (street, 0)],
    ]
    # The street detour crosses under the railway north of the short stair route.
    west = [(-5, -20), (-15.5, -20.3), (-16.4, 8.8), (-30.2, 32.6), (-35.6, 38.3),
            (-35.5, 42.6), (-34.9, 50.2), (-32.8, 66.8), (-36.5, 102.5), (-36.3, 106),
            (-35.2, 130.6), (-39.8, 143.8), (-43, 152.9), (-41.1, 190.3), (-37.8, 197.2),
            (-24.6, 196.4), (11.4, 193.9), (17, 193.4)]
    east = [(5.65, 43), (6.2, 45.8), (23.9, 45.8), (23.2, 58.9), (13.2, 66.7), (12.9, 83.9),
            (19, 107), (24.4, 137.3), (22.7, 150.5), (17, 193.4)]
    yield 'Kannelmäki', (-3800.71, -7764.3, -.841), [
        west if side < 0 else east,
        [(-5, -20), (-15.5, -20)] if side < 0 else [(5.4, 4.4), (20.7, 4.4)],
        [(-5.3, 42), (-5.32, 121), (-6.3, 123.5), (-6.4, 137.4), (-6.3, 139.4), (11.3, 133)]
        if side < 0 else [(5.65, 43), (6.2, 45.8), (6.3, 85.3), (12.9, 85.4), (13, 117.5), (13, 130.1), (11.3, 133)],
    ]
    yield 'Malminkartano', (-4689.79, -8878.56, -.432), [
        [(side*6.4, 0), (side*7.4, -114), (side*7.4, -141), (side*7.4, -155)],
        [(side*6.4, 0), (side*7.4, 114), (side*7.4, 141), (side*7.4, 155), (side*7.25, 210),
         (-12.2 if side < 0 else 15.1, 251)],
    ]
    yield 'Huopalahti', (-2965.52, -5436.17, -.812), [
        [(side*2, -40), (.3, -36.5), (.4, -18.1), (.4, -12), (-11.7, -12)],
        [(side*2, -40), (side*3, 8), (1.6, 8), (1.6, 0, 17.27), (1.6, -1.8), (-11.7, -1.8)],
        [(side*3, -106), (.2, -112), (.2, -133), (-11.8, -133), (-11.1, -149)],
        [(side*3, -106), (.2, -112), (.2, -133), (29, -133), (32, -149), (38, -164)],
        [(side*3, -111), (3.9, -111), (3.9, -139), (.2, -139), (.2, -135.5, 17.4),
         (.2, -133), (-11.8, -133), (-11.1, -149)],
        [(side*3, -40), (side*3, 111), (.55, 112), (.55, 134.7), (29, 134.7), (41, 134.7)],
        [(side*3, -40), (side*3, 111), (.55, 112), (.55, 134.7), (-10.6, 134.7), (-10.5, 138.8), (-10.3, 150.5)],
    ]


def check(page, key, name, frame, walks, output):
    page.evaluate("""async ([key,name])=>{
        const a=ratikka,g=a.game,index=g.routes[key].stops.findIndex(s=>s.name===name)
        const {run,offset}=g.table.next(key,0,28800)[0]
        await a.start({mode:'ride',key,index,time:run.arrive[index]+3+offset,rideId:run.uid,
            offset,s:g.routes[key].stops[index].s,view:'aisle'})
        const doors=g.interior.portals(g.route,g.train)
        if(doors.length!==6||!doors.every(d=>{
            const p=d.point(2.39),s=g.ground.surface(p.x,p.z,d.y+.55)
            return s.kind==='platform'&&!s.blocked&&Math.abs(s.y-d.y-.55)<.08
        }))throw Error('Door landing failed at '+name)
        if(!g.alight())throw Error('Alighting failed at '+name)
    }""", [key, name])
    page.wait_for_timeout(650)
    start = page.evaluate("""([x,z,t])=>{
        const p=ratikka.game.walker,u=Math.sqrt(1-t*t)
        return {point:[(p.x-x)*u+(p.z-z)*t,(p.x-x)*t-(p.z-z)*u],level:p.y}
    }""", frame)
    for i, walk in enumerate(walks):
        for back in (False, True):
            page.evaluate("""([[x,z,t],walk,back,upper])=>{
                const g=ratikka.game,p=g.walker,u=Math.sqrt(1-t*t)
                const move=(a,b)=>{
                    const n=Math.ceil(Math.hypot(a-p.x,b-p.z)/.08)
                    if(!n)return
                    const dx=(a-p.x)/n,dz=(b-p.z)/n
                    for(let i=0;i<n;i++)if(!g.ground.move(p,dx,dz))
                        throw Error(JSON.stringify({x:p.x,y:p.y,z:p.z,a,b}))
                    p.bearing=Math.atan2(-dx,dz)
                }
                for(const [r,s,lower] of back?walk.reverse():walk){
                    move(x+r*u+s*t,z+r*t-s*u)
                    if(lower==null)continue
                    if(!g.railLift(true)?.handled)throw Error('Lift unavailable')
                    for(let i=0;i<480;i++)g.stride(1/60,{})
                    if(Math.abs(p.y-(back?upper:lower))>.01)throw Error('Wrong landing '+p.y)
                }
            }""", [frame, [start['point'], *walk], back, start['level']])
            if not back and output:
                page.wait_for_timeout(700)
                page.screenshot(path=output / f'{key}-{name}-{i}.jpg')
    assert page.evaluate("""key=>{
        const g=ratikka.game
        return (g.board()||g.wait()&&g.board())&&g.key===key&&g.mode==='ride'
    }""", key), (key, name)
    print(key, name, len(walks), 'round trips and reboarding', flush=True)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    with eastern_city(args.candidate, 'kivenlahti') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 880, 'height': 540})
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.ratikka?.game?.routes', timeout=90000)
        for key in ('12-0', '12-1'):
            for mode in ('drive', 'ride'):
                page.evaluate("""async ([key,mode])=>{
                    const a=ratikka,g=a.game,{run,offset}=g.table.next(key,0,28800)[0]
                    await a.start({key,mode,time:run.arrive[0]+2+offset,rideId:run.uid,offset,
                        index:0,s:g.routes[key].stops[0].s,number:36})
                    for(const hz of [15,60]){
                        for(let i=0;i<5;i++)a.stage.frame(1/hz,{})
                        if(g.key!==key||g.mode!==mode||!Number.isFinite(g.train.s))throw Error(key+' '+mode)
                    }
                }""", [key, mode])
                print(key, mode, '15 and 60 Hz', flush=True)
        for key, side in [('I-0', 1), ('P-0', -1)]:
            for name, frame, walks in journeys(side):
                check(page, key, name, frame, walks, args.output)
