"""Walk the four northern Helsinki stations in a prepared Ring Rail city."""
from argparse import ArgumentParser
from pathlib import Path

from qa.main_line_access import CHECK, chromium, eastern_city

STATIONS = {
    'Käpylä': (
        [35.87, -5597.59, .77657024],
        [[27.24, 34.2, [-8, 120], [-8, 135], [-5.4, 135], [-5.4, 123], [14, 120]],
         [27.25, 34.2, [9, 104], [9, 120], [14, 120]],
         [26.94, 31.55, [-7.5, -122], [-6.2, -147.7], [20, -147.7]]],
        [[-5.4, 142.2, 1, 34.2, 27.26], [14, 140.4, 1, 34.2, 27.26]]),
    'Oulunkylä': (
        [1092.58, -6436.15, .69930172],
        [[22.45, 18.2, [-.2, -57], [-.2, -115], [22, -115]],
         [18.2, 18.2, [-33, -115], [22, -115]]], [[2.3, 137.8, -1, 22.108, 17.1]]),
    'Pukinmäki': (
        [2650.51, -8054.95, .68837551],
        [[15.45, 8.35, [.8, -82], [.8, -94], [-27, -94]],
         [16.04, 7.6, [1.2, 26], [1.2, 4.5], [8, 1.5], [23, 1.5]],
         [16.4, 10.15, [1.35, 93], [1.35, 107], [22, 107]]],
        [[-1, 100.9, -1, 16.4, 10.15]]),
    'Malmi': (
        [3585.39, -9021.2, .67504241],
        [[18.46, 23.66, [-.6, -59], [-.8, -73.3], [-.8, -76.5], [2.05, -76.5], [2.05, -81]],
         [18.25, 17.4, [1.9, 59], [1.9, 92.2], [-2.8, 92.2], [-2.8, 80.2], [-25, 80.2], [-25, 93], [-32.6, 93], [-32.6, 72]],
         [18.25, 17.15, [0, 60], [0, 92.2], [4.9, 92.2], [4.9, 80.2], [11.3, 80.2], [11.3, 96]]],
        [[-3.9, -73.5, -1, 23.66, 18.46], [-2.3, 101.5, -1, 26, 18.25], [2.3, 101.5, -1, 26, 18.25],
         [-48, 86, -1, 26, 17.65], [46, 86, -1, 26, 16.55], [-3.7, -124.2, 1, 23.9, 17.7]]),
}

# The outer lane stays clear of the shelter columns before the turn to the stairs.
DOOR_ROUTES = {
    'Käpylä': ((0, [[-8, 70]]), (1, [[5, 15], [6.8, 75]])),
    'Oulunkylä': ((0, [[-3, 92], [-3, -57]]), (0, [[3, 40], [3, -57]])),
    'Pukinmäki': ((1, [[-2, 36], [-2, 27]]), (1, [[3.5, -12], [3.5, 27]])),
    'Malmi': ((1, [[-3, 45], [-3, 59]]), (1, [[3, -10], [3, 59]])),
}

RETURN = """async ([key,name,[x,z,t],path,height])=>{
    const a=ratikka,g=a.game,u=Math.sqrt(1-t*t)
    const index=g.routes[key].stops.findIndex(s=>s.name===name)
    const {run,offset}=g.table.next(key,0,28800)[0]
    await a.start({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,
        offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
    if(!g.alight())throw Error(key+' could not alight at '+name)
    const p=g.walker,door=[p.x,p.z]
    const points=path.map(([r,s])=>[x+u*r+t*s,z+t*r-u*s])
    function walk([a,b]){
        if(!g.ground.move(p,a-p.x,b-p.z))throw Error(JSON.stringify({key,name,p,a,b}))
    }
    points.forEach(walk)
    if(Math.abs(p.y-height)>.2)throw Error(key+' missed the exit at '+name)
    points.reverse().slice(1).forEach(walk)
    walk(door)
    if(!g.board())throw Error(key+' could not reboard at '+name)
}"""


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    with eastern_city(parser.parse_args().city, 'kivenlahti') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 800, 'height': 450})
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.__ratikkaSmoke', timeout=120000)
        for side, key in enumerate(('I-0', 'P-0')):
            for name, (pose, paths, lifts) in STATIONS.items():
                page.evaluate(CHECK, [key, name, pose, paths, lifts])
                exit_index, approach = DOOR_ROUTES[name][side]
                _, height, *exit_path = paths[exit_index]
                page.evaluate(RETURN, [key, name, pose, approach + exit_path, height])
                print(key, name, 'walks, lifts and reboarding passed', flush=True)


if __name__ == '__main__':
    main()
