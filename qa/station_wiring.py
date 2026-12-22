"""Record everything the stations put into the city, and compare two builds.

    PYTHONPATH=.:qa .venv/bin/python -m qa.station_wiring STAGE --web ../base/web --out .local/wiring/before.json
    PYTHONPATH=.:qa .venv/bin/python -m qa.station_wiring STAGE --out .local/wiring/after.json --against .local/wiring/before.json

The page stands on the platform of every Metro station in turn. It loads all
ground there and hashes what is within 400 m: meshes, places, materials with
the shader code each one asks for, ground levels and replaced buildings. So a
changed cut, a lost door or a moved room shows up without a picture. Street
traffic and the people outdoors move and are left out. `--phone` and `--quality` choose the rest.
"""
from argparse import ArgumentParser
import json
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

RECORD = r"""async()=>{
  const T=await import('three'),{works}=await import('./core/works.js')
  await (await import('./scene/fleet.js')).loadValmet()
  const a=window.player,s=a.stage,b=a.subway,j=b.cityJourney,city=s.city,network=b.network
  a.loading=true
  const text=new TextEncoder(),bytes=new WeakMap(),shaders=new WeakMap()
  const hash=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-1',data))].slice(0,8).map(v=>v.toString(16).padStart(2,'0')).join('')
  const words=value=>hash(text.encode(typeof value==='string'?value:JSON.stringify(value)))
  function array(attribute){
    const data=(attribute.data??attribute).array
    if(!bytes.has(data))bytes.set(data,hash(data))
    return bytes.get(data)
  }
  const library={MeshStandardMaterial:'physical',MeshPhysicalMaterial:'physical',MeshPhongMaterial:'phong',MeshLambertMaterial:'lambert',
    MeshBasicMaterial:'basic',PointsMaterial:'points',LineBasicMaterial:'basic',SpriteMaterial:'sprite',MeshDepthMaterial:'depth'}
  function shader(m){
    if(!shaders.has(m)){
      const base=T.ShaderLib[library[m.type]],code={uniforms:{},defines:{...m.defines},
        vertexShader:m.vertexShader??base?.vertexShader??'',fragmentShader:m.fragmentShader??base?.fragmentShader??''}
      try{m.onBeforeCompile(code,s.display)}catch(error){code.error=String(error)}
      const planes=(m.clippingPlanes??[]).map(p=>[...p.normal,p.constant])
      // The order in which the stations open the ground does not matter.
      const pieces=code.fragmentShader.split(/discard;[\s}]*|(?=if ?\()/).map(piece=>piece.trim()).sort()
      shaders.set(m,words([m.type,code.vertexShader,pieces,code.defines,code.error,m.customProgramCacheKey(),
        m.color?.getHex(),m.side,m.transparent,m.opacity,m.depthWrite,m.polygonOffsetFactor,planes]))
    }
    return shaders.get(m)
  }
  const moving=new Set([s.life.group,s.fleet.group,s.yard.group,s.marine.group,s.signals.group,...s.shadows.moving])
  const label=o=>{const names=[];for(let p=o;p&&p!==s.scene;p=p.parent)if(p.name)names.unshift(p.name);return names.join(' / ')}
  const sphere=new T.Sphere(),lines=async(x,z)=>{
    const work=[]
    const visit=o=>{
      // People walk about, so no two runs find them in the same place.
      if(moving.has(o)||o.name==='Metro people')return
      if((o.isMesh||o.isLine||o.isPoints)&&o.geometry.getAttribute('position')){
        if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
        sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)
        if(o.isInstancedMesh||Math.hypot(sphere.center.x-x,sphere.center.z-z)-sphere.radius<400)work.push((async()=>{
          const g=o.geometry,parts=[]
          for(const name of Object.keys(g.attributes).sort())parts.push(name+await array(g.attributes[name]))
          if(g.index)parts.push('i'+await array(g.index))
          if(o.isInstancedMesh)parts.push('m'+await array(o.instanceMatrix),o.count)
          const materials=await Promise.all([o.material].flat().map(shader))
          return label(o)+' | '+await words([o.type,parts,g.drawRange.start,Number.isFinite(g.drawRange.count)?g.drawRange.count:'all',o.renderOrder,
            o.matrixWorld.elements.map(v=>Math.round(v*1e3)),materials])
        })())
      }
      for(const child of o.children)visit(child)
    }
    s.scene.updateMatrixWorld(true)
    visit(s.scene)
    return (await Promise.all(work)).sort()
  }
  const data=s.metro,out={}
  out.city={stations:data.stations.map(st=>st.id),
    replaced:[...city.replacements].sort(),suppressed:[...city.suppressed].sort(),
    failed:[...s.nativeRoomFailures],west:s.westRooms.map(r=>[r.station,r.points]).sort((p,q)=>p[0]-q[0]),
    doors:s.streetAccess?.doors.map(d=>[d.station,d.entrance,d.label,d.surfaceKey,d.threshold,s.streetAccess.portals.canEnter(d.entrance)]),
    gates:s.sourceEast?.gates.map(d=>[d.station,d.entrance,d.threshold]),
    rooms:data.stations.map(st=>[st.id,j.hasRoom(st.id)]),
    joined:[...s.joinedDoors].map(d=>d.entrance),
    map:a.pages.map.metroApproaches??null}
  for(const station of data.stations){
    const pair=b.service.corridors.findIndex(p=>p[0].stations.some(st=>st.id===station.id))
    const route=b.service.corridors[pair][0],index=route.stations.findIndex(st=>st.id===station.id)
    j.selected=b.service.corridors[pair]
    j.start({mode:'walk',time:30600,index,direction:0})
    const {x,y,z,bearing}=j.person
    for(let pass=0;pass<2;pass++)await city.prepare({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)},undefined,true)
    b.occupy(false)
    a.loading=true
    await b.settle()
    a.loading=true
    for(let i=0;i<400;i++){
      network.render(s.display,0,true)
      // The skyline is built a few blocks at a time, more slowly on a phone.
      const skyline=city.horizon.pump(20,24)
      city.horizon.flush(city.mobile)
      if(!skyline&&works.idle&&!city.renderQueue.length&&!city.loadQueue.length&&!city.pending.size&&!city.unready.size)break
      await new Promise(done=>setTimeout(done,4))
    }
    // Streets, stairs and platforms around the station, and who may step on them.
    const levels=[],mouths=station.entrances.length?station.entrances:[{x,y,z}]
    for(const e of mouths)for(let u=-12;u<=12;u+=3)for(let v=-12;v<=12;v+=3){
      const p=city.ground.surface(e.x+u,e.z+v,e.y),to={x:e.x+u,y:p.y,z:e.z+v,bearing:0,pitch:0}
      levels.push(Math.round(p.y*1e3),p.kind,!!p.blocked,city.ground.move(to,.4,.3))
    }
    const tiles={}
    for(const [key,row] of [...city.active].sort(([p],[q])=>p<q?-1:1))
      tiles[key]=[row.level,await words([row.tile.buildings.map(o=>o.id),row.tile.plants.length,row.tile.props.length]),await array({array:row.tile.h})]
    out[station.id+' '+station.fi]={walk:[x,y,z].map(v=>Math.round(v*1e3)),levels:await words(levels),
      obstacles:await words(network.stations.obstacles.map(String)),tiles,meshes:await lines(x,z)}
    b.world=undefined
  }
  out.city.sea=await shader(s.sky.water.material)
  out.city.error=s.display.getContext().getError()
  out.city.missing=[...city.failed]
  return out
}"""


def record(stage, web, quality, phone):
    with pinned_city(stage.resolve(), web.resolve()) as url, chromium() as browser:
        context = browser.new_context(viewport=dict(width=390, height=844) if phone else dict(width=900, height=600),
                                      is_mobile=phone, has_touch=phone)
        page = context.new_page()
        page.set_default_timeout(240000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') else None)
        preferences = json.dumps(dict(quality=quality, ultra=False, muted=True, shadows=False, reflections=False, optics=False,
                                      season='summer', weather='clear', time=36000, live=False))
        page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences',{json.dumps(preferences)})")
        expose_player(page)
        # The crowd on the platforms is drawn by lot. Give every run the same lot.
        def fixed(route):
            code = route.fetch().text()
            assert 'Math.random()' in code
            route.fulfill(body=code.replace('Math.random()', '.5'), content_type='text/javascript')
        page.route('**/scene/metro-client.js', fixed)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        found = page.evaluate(RECORD)
    found['city']['messages'] = sorted(set(errors))
    return json.loads(json.dumps(found))


def compare(before, after):
    faults = []
    for place in sorted(before.keys() | after.keys()):
        a, b = before.get(place, {}), after.get(place, {})
        for key in sorted(a.keys() | b.keys()):
            x, y = a.get(key), b.get(key)
            if x == y:
                continue
            if key == 'meshes':
                from collections import Counter
                old, new = Counter(x), Counter(y)
                gone, come = old - new, new - old
                faults.append(f'{place}: {sum(gone.values())} meshes gone, {sum(come.values())} new')
                faults += [f'    - {line}' for line in sorted(gone)[:6]] + [f'    + {line}' for line in sorted(come)[:6]]
            else:
                faults.append(f'{place}: {key} differs\n    - {str(x)[:300]}\n    + {str(y)[:300]}')
    return faults


def main():
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--against', type=Path)
    parser.add_argument('--quality', type=int, default=2, choices=(0, 1, 2))
    parser.add_argument('--phone', action='store_true')
    args = parser.parse_args()
    found = record(args.stage, args.web, args.quality, args.phone)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(found, indent=1, ensure_ascii=False))
    print(len(found)-1, 'stations,', sum(len(v['meshes']) for k, v in found.items() if k != 'city'), 'meshes,',
          len(found['city']['messages']), 'messages')
    if args.against:
        faults = compare(json.loads(args.against.read_text()), found)
        print('\n'.join(faults) or 'Nothing differs.')
        return bool(faults)


if __name__ == '__main__':
    raise SystemExit(main())
