"""Walk station routes and ride through lifts on a prepared regional city."""
from argparse import ArgumentParser
from pathlib import Path

from qa.metro_east_through import chromium, eastern_city


# Coordinates are metres across and along the tracks. Each route starts at
# the first height and must reach the second without resetting the walker.
STATIONS = {
    'Ilmala': (
        [-1383.35, -4221.3, -.695],
        [[25.13, 23.88, [2.38, -125.3], [2.19, -152.05], [2.18, -155.37], [32.3, -153.73], [32.3, -58.6]],
         [25.13, 33.62, [2.38, -125.3], [2.19, -152.05], [2.18, -155.37], [-12.2, -155.5]],
         [25.6, 35.05, [.3, -36], [.3, -5.3], [2.8, -2.3], [3, 5.7]],
         [25.58, 19.96, [.3, -26], [.3, -5], [.3, -3.2], [2.65, -3.2], [2.65, 3], [0, 3], [0, 12.6]]],
        [[0, 0, 1, 35.05, 19.96, 25.53]]),
    'Puistola north': (
        [5063.823, -11963.769, .224],
        [[18.98, 13.6, [.12, -2], [.12, 19.5], [-2.35, 19.5], [-2.35, 1.2], [21, -3.2]]], []),
    'Puistola': (
        [5005, -11695.6, .215],
        [[18.98, 17.8, [-3.63, 14], [-3.63, -14.8], [-24.95, -14.8], [-24.95, 10.2]],
         [18.98, 17.76, [-3.63, 14], [-3.63, -14.8], [-47.4, -14.8], [-47.4, 5.3]],
         [13.65, 13.45, [0, -2], [0, -14.8], [15, -14.8]]],
        [[-1.17, 0, 1, 18.98, 13.65], [1.17, 0, 1, 18.98, 13.65]]),
    'Tikkurila': (
        [5485.475, -13714.488, .2240284],
        [[31.02, 20.22, [-20, 1.52], [-23.1, 1.52], [-42.17, 1.45], [-42.17, 8.13], [-42.17, 33.87], [-36.5, 35]],
         [31.02, 19.55, [30, -.21], [42.9, -.2], [55.22, -5.84], [63, -5.84]],
         [31.02, 31.02, [-20, 8.67], [-46.2, 8.54]],
         [19.89, 15.15, [-2.55, -116], [-2.55, -130.8], [20, -130.8]],
         [19.89, 19.89, [-20, -117], [-20, -130.8], [-36.4, -130.8], [-36.4, -118.1]],
         [20.4, 14.95, [-3.65, 129], [-3.65, 191.55], [20, 191.68]],
         [20.4, 19.75, [-21.88, 129], [-21.88, 191.55], [-46.5, 191.55], [-46.26, 168.42]]],
        [[-19.93, -133.65, -1, 19.84, 15.15], [-2.61, -133.65, -1, 19.84, 15.15],
         [-21.51, 22.03, -1, 31.02, 20.22], [-3.13, 22.56, -1, 31.02, 20.22],
         [15.47, -23.16, 1, 31.02, 20.1], [31.52, -23.54, 1, 31.02, 19.65]]),
    'Hiekkaharju': (
        [5742, -14905, .224],
        [[25.99, 24.94, [-1.3, -97], [-1.3, -125], [-23.2, -125], [-23.21, -143.06]],
         [26.64, 21.32, [.8, 110], [.8, 127], [1.3, 132], [-39.73, 132.26]],
         [19.74, 20.3, [-1.3, -125], [20, -125]]],
        [[-1.3, -136, -1, 25.73, 19.74], [1.75, 138, 1, 26.6, 20.61]]),
    'Tapanila': (
        [4593, -10337, .51],
        [[21.73, 27.45, [-1.04, -60], [-1.04, -92], [-18, -92], [-36, -94], [-41.37, -94.61]],
         [21.58, 17.5, [-.8, 83], [-4.5, 150.8], [22, 151], [22.03, 128.31]]],
        [[1.25, -87.3, -1, 27.15, 21.73]]),
}

CHECK = """async ([key,name,[X,Z,t],routes,cars])=>{
    const a=ratikka,g=a.game,u=Math.sqrt(1-t*t)
    const index=g.routes[key].stops.findIndex(stop=>stop.name===name)
    if(index<0)throw Error(key+' missing '+name)
    await a.start({key,index,mode:'walk',time:28800})
    const bank=g.ground.rata
    const point=([r,s])=>({x:X+r*u+s*t,z:Z+r*t-s*u})
    function walk(p,pt){
        const {x,z}=point(pt),n=Math.max(1,Math.ceil(Math.hypot(x-p.x,z-p.z)/.1))
        const dx=(x-p.x)/n,dz=(z-p.z)/n
        for(let i=0;i<n;i++)if(!g.ground.move(p,dx,dz))
            throw Error(JSON.stringify({name,key,p,pt}))
    }
    for(const [start,end,...points] of routes){
        const p={...point(points[0]),y:start}
        for(const target of [end,start]){
            for(const pt of points)walk(p,pt)
            if(Math.abs(p.y-target)>.2)throw Error(JSON.stringify({name,p,target}))
            points.reverse()
        }
    }
    for(const [r,s,side,top,bottom,middle] of cars){
        const door=d=>[r,s+side*d]
        const p={...point(door(1.9)),y:top}
        if(middle){
            for(const hz of [15,60])for(const [target,exit] of [[middle,-1],[bottom,1],[top,1]]){
                walk(p,door(0))
                const cue=bank.lift(p)
                if(!cue?.alternate)throw Error('Missing floor control at '+JSON.stringify(p))
                if(!(target===top?bank.lift(p,true)?.handled:cue.alternate.action()))throw Error(name+' selection')
                for(let i=0;i<hz*12;i++)bank.advanceStreetLifts(p,1/hz)
                if(Math.abs(p.y-target)>.1)throw Error(name+' landing '+p.y)
                walk(p,door(exit*1.9))
            }
            continue
        }
        for(const hz of [15,60])for(const direction of [-1,1]){
            walk(p,door(0))
            if(!bank.lift(p,true)?.handled)throw Error(name+' lift '+r)
            for(let i=0;i<hz*9;i++)bank.advanceStreetLifts(p,1/hz)
            if(Math.abs(p.y-(direction===1?top:bottom))>.1)throw Error(name+' landing '+r)
            walk(p,door(direction*1.9))
        }
    }
}"""


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    with eastern_city(parser.parse_args().city, 'kivenlahti') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 800, 'height': 450})
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.__ratikkaSmoke', timeout=120000)
        for key in ('I-0', 'P-0'):
            for name, station in STATIONS.items():
                page.evaluate(CHECK, [key, name.removesuffix(' north'), *station])
                print(key, name, 'walks and lifts passed', flush=True)


if __name__ == '__main__':
    main()
