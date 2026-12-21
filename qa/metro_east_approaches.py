"""Walk the street decks of the eastern surface stations in a pinned regional city.

Run PYTHONPATH=.:qa python -m qa.metro_east_approaches STAGE.
Each route runs from packed ground to a door and back at 15 and 60 Hz. Points
are metres along and across the island, on axes through its platform ends.
A route must cross the door inwards and return to its first point.
"""
import argparse
import json
from pathlib import Path

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

# "door" stands for the along or across position of the door itself.
ROUTES = {
    'Myllypuro': {'A': [
        [[-60, -2], [-42, -2]],
        [[-36.5, -28], [-37, -13], [-40, -11]],
        [[-38, 18.4], [-38, 10], [-42, 3]],
    ]},
    'Kontula': {
        'A': [
            [[174.5, -46], [176.5, -33], [177, -20], [175, -5]],
            [[176, 20], [177, 7], [175, 0]],
        ],
        'B': [[[144.3, -52], [144.4, -45], ['door', -36]]],
        'C': [[[66, -38], ['door', -26]]],
        'D': [
            [[24.5, -39], [22.5, -28.5], [17, -23], [13, -18.5], [11.2, -4], [11.2, 0]],
            [[14.5, 30], [13.6, 24], [11.2, 0]],
        ],
    },
    'Mellunmäki': {'A': [[[-46, 0]]], 'B': [[[180, 0]], [[172, 14], [173, 3]]]},
    'Puotila': {'A': [[[167, 32], [167, 22]]], 'B': [[[-46, -1.5]], [[-36, 9.5], [-36, 2]]]},
    'Rastila': {
        'A': [
            [[1, -32], [1, -28], [1.4, -18], [2.2, -11], [3.5, -8], [3.5, 6], [0, 8]],
            [[2, 25], [2, 10]],
        ],
        'B': [[[-39, -34], [-39, -10], [-38, -2]], [[-36, 26], [-38.5, 10], [-38, 0]]],
        'C': [
            [[164, -34], [165, -28.5], [166, -22], [169.3, -3.5], [169.3, 0]],
            [[172.5, 24], [172, 18.5], [171, 12], [169.3, 3.5], [169.3, 0]],
        ],
    },
    'Vuosaari': {
        'A': [
            [[202.5, 50], [201.5, 45.5], [197.3, 34], [191.2, 9], [189, 2], [186, -1]],
            [[158, 12.1], [164.2, 12.1], [181.5, 12.1], [182, 0]],
        ],
        'B': [[[159, -26], [160, -19]]],
        'C': [
            [[-8, -51], [-7.4, -46.8], [-4, -13], [-2.1, -3.5], [-2, 0]],
            [[4.5, 60], [4, 55.5], [2, 36], [0, 21], [-2.1, 3.5], [-2, 0]],
        ],
    },
}
WALK = """async routes=>{
  const s=player.stage,ground=s.city.ground,portals=s.streetAccess.portals,rows=[]
  player.loading=true
  player.playing=false
  const half=(p,q)=>[(p[0]+q[0])/2,p[1],(p[2]+q[2])/2]
  for(const [name,doors] of Object.entries(routes)){
    const [a,b,c,d]=s.metro.stations.find(t=>t.fi===name).platform
    const o=half(d,a),e=half(c,b),length=Math.hypot(e[0]-o[0],e[2]-o[2])
    const x=(e[0]-o[0])/length,z=(e[2]-o[2])/length
    const world=(u,v)=>[o[0]+u*x-v*z,o[2]+u*z+v*x]
    const local=(p,q)=>[(p-o[0])*x+(q-o[2])*z,(q-o[2])*x-(p-o[0])*z]
    for(const door of portals.doors.filter(p=>p.roomName===name)){
      const {point:[dx,dy,dz],outward:t}=door.threshold,[along]=local(dx,dz)
      const near=k=>[dx+k*Math.sin(t),dz-k*Math.cos(t)]
      await s.prepareEmergence({x:dx,z:dz,tx:Math.sin(t),tz:-Math.cos(t)})
      if(!doors[door.label])throw Error('No route to '+name+' '+door.label)
      for(const [i,route] of doors[door.label].entries()){
        const path=route.map(([u,v])=>world(u==='door'?along:u,v))
        for(const hz of [15,60])for(const inbound of [true,false]){
          const points=inbound?[...path,near(1.6),near(-.4)]:[near(.35),near(1.6),...path.toReversed()]
          const [sx,sz]=points[0],start=ground.surface(sx,sz)
          const p={x:sx,y:inbound?start.y:dy,z:sz,bearing:0,pitch:0}
          let fail=inbound&&start.blocked?'Start is blocked':'',crossed=false,rise=0
          for(const [tx,tz] of points.slice(1)){
            while(!fail&&!crossed){
              const u=tx-p.x,v=tz-p.z,left=Math.hypot(u,v)
              if(left<.05)break
              const from=[p.x,p.y,p.z],k=Math.min(1.45/hz,left)/left
              if(!ground.move(p,u*k,v*k)){
                fail='Blocked at '+[...local(p.x,p.z),p.y-o[1]].map(n=>n.toFixed(2))
                break
              }
              rise=Math.max(rise,Math.abs(p.y-from[1]))
              crossed=inbound&&portals.crossing(from,p,true)===door
            }
          }
          if(inbound&&!fail&&!crossed)fail='Missed the door'
          rows.push({door:name+' '+door.label,route:i,hz,inbound,step:+rise.toFixed(2),fail})
        }
      }
    }
  }
  return rows
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    args = parser.parse_args()
    with pinned_city(args.stage, ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 640, 'height': 400})
        page.set_default_timeout(180000)
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        rows = page.evaluate(WALK, ROUTES)
    for row in rows:
        print(json.dumps(row, ensure_ascii=False))
    failed = [r for r in rows if r['fail']]
    print(f'{len(rows)-len(failed)} of {len(rows)} walks passed')
    if failed or not rows:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
