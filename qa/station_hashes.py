"""Hash everything each station draws, to compare two builds of the client.

    python -m qa.station_hashes CITY --against OLD_WEB
"""
import json
from argparse import ArgumentParser
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.graphics import PICTURE, install
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

# Vertices that follow the clock. They differ between two runs of the same client as well.
MOVING = {'east 90 Mesh ', 'east 120 Mesh Siilitie · Igelkottsvägen', 'east 181 Mesh Herttoniemi · architecture study',
          'kalasatama 1 Mesh Kalasatama'}

HASH = """async sliced=>{
  const a=player,s=a.stage,j=a.subway.cityJourney,out={}
  a.loading=true
  const {works}=await import('/core/works.js').catch(()=>({}))
  const {paintPending}=await import('/stations/parts/platforms/frame.js')
  const picture=PICTURE
  const digest=async parts=>{
    const all=await new Blob(parts).arrayBuffer()
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',all))].slice(0,8).map(v=>v.toString(16).padStart(2,'0')).join('')
  }
  async function hash(group,still=true){
    group.updateWorldMatrix(true,true)
    const parts=[];let shapes=0
    const list=[];group.traverse(o=>list.push(o))
    for(const o of list){
      parts.push(o.type+o.name+(still?[...o.matrixWorld.elements].map(v=>v.toFixed(4)):''))
      if(!o.geometry)continue
      shapes++
      const {attributes,index}=o.geometry
      for(const k of Object.keys(attributes).sort())parts.push(k,attributes[k].array)
      if(index)parts.push('index',index.array)
      for(const m of [o.material].flat()){
        parts.push([m.type,m.color?.getHex(),m.opacity,m.transparent,m.side,m.depthWrite,await graphics.shader(s.display,s.scene,s.camera,o,m)].join())
        if(!m.map)continue
        paintPending?.(m.map)
        const image=picture(m.map)
        if(image instanceof HTMLCanvasElement)parts.push(image.getContext('2d').getImageData(0,0,image.width,image.height).data)
        else if(image?.data)parts.push(image.data)
      }
    }
    return shapes+' '+await digest(parts)
  }
  // Give the builder many small turns, as a ride does, or make it finish at once.
  async function until(visit){
    if(!works||!sliced)return visit(0)
    for(let i=0;i<20000;i++){
      visit(300)
      if(works.idle)return
      works.run(1)
      if(i%50===0)await new Promise(done=>setTimeout(done,0))
    }
    throw Error('Still building')
  }
  if(works)works.prepare=undefined
  const root=s.metroNetwork.root,seen=new Set()
  for(const [st,island] of j.islands){
    if(seen.has(st.id))continue
    seen.add(st.id)
    const host=root.children.flatMap(g=>g.children).find(g=>g.userData.stationId===st.id)
    if(!host)continue
    const [x,,z]=st.platform[0]
    if(sliced&&works){
      for(let i=0;!i||!works.idle;i++){
        a.subway.network.stations.update({x:x+300,y:st.platform[0][1],z})
        works.run(1)
        if(i%50===0)await new Promise(done=>setTimeout(done,0))
        if(i>20000)throw Error('Still building '+st.fi)
      }
    }
    const blocks=island.obstacles
    if(!host.children.length)continue
    out['platform '+st.fi]=await hash(host)+' '+await digest([JSON.stringify(blocks.map(o=>[o.x,o.z,o.radius]))])
  }
  const doors=s.streetAccess.portals.components.filter(d=>d.residency)
  for(const d of doors){
    const [x,,z]=d.threshold.point
    await until(off=>d.residency({x:x+off,z},36000))
    out['door '+d.station+' '+d.entrance]=await hash(d.group)
  }
  for(const r of s.westRooms){
    const st=s.metro.stations.find(v=>v.id===r.station),[x,,z]=st.platform[0]
    if(r.residency)await until(off=>r.residency({x:x+off,z},36000))
    out['west '+st.fi]=await hash(r.group)
  }
  const place=id=>s.city.scenery.find(p=>p.station===id)
  for(const [name,g] of Object.entries({tapiola:place('2000103')?.room,east:s.city.east?.group,kalasatama:place('1000107')?.group,
    kulosaari:place('1000108')?.group,central:s.halls.find(h=>h.station==='1000103')?.group})){
    if(!g)continue
    if(name!=='east'&&name!=='kalasatama')out[name]=await hash(g)
    // Lifts and escalators move with the clock here, so look at each shape alone.
    else{
      const shapes=[];g.traverse(o=>o.geometry&&shapes.push(o))
      for(const [i,o] of shapes.entries()){
        const keep=o.children;o.children=[]
        out[name+' '+i+' '+o.type+' '+(o.name||o.parent.name)]=await hash(o,false)
        o.children=keep
      }
    }
  }
  return out
}""".replace('PICTURE', PICTURE)


def hashes(stage, web, sliced=False):
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 480, 'height': 320})
        page.set_default_timeout(240000)
        # The graphics chip rounds a painted sign differently from one run to the next. The CPU does not.
        page.add_init_script('''Math.random=()=>.4242
          const own=HTMLCanvasElement.prototype.getContext
          HTMLCanvasElement.prototype.getContext=function(kind,options){
            return own.call(this,kind,kind==='2d'?{...options,willReadFrequently:true}:options)
          }''')
        expose_player(page)
        install(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.locator('#load').wait_for(state='hidden')
        return page.evaluate(HASH, sliced)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--against', type=Path, required=True, action='append', help='The compiled client to compare with, or hashes saved from one. Repeat it to accept either')
    parser.add_argument('--save', type=Path, help='Keep the hashes of the old client here')
    parser.add_argument('--only', choices=('once', 'steps'))
    args = parser.parse_args()
    known = [json.loads(path.read_text()) if path.is_file() else hashes(args.stage, path) for path in args.against]
    if args.save:
        args.save.write_text(json.dumps(known[0]))
    for sliced in {'once': (False,), 'steps': (True,), None: (False, True)}[args.only]:
        new = hashes(args.stage, args.web, sliced)
        wrong = [name for name in known[0].keys() | new.keys()
                 if name not in MOVING and all(old.get(name) != new.get(name) for old in known)]
        print('in steps' if sliced else 'at once', len(new), 'rooms,', len(wrong), 'differ')
        for name in sorted(wrong):
            print(' ', name, *(old.get(name) for old in known), new.get(name))
        assert new and not wrong
