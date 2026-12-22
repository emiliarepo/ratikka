"""Render line 15 exteriors against fitted X54 poses without loading city globals."""
import base64
import gzip
import json

import numpy as np
from shapely import Point, Polygon

from compiler import jokeri, jokeri_grade, jokeri_platforms
from qa.browser import OUT, ROOT, chromium, hardware, serve

# Owner cell, facade target and eye on the street, in the compiler's local XZ frame.
VIEWS = {
    'maunula': ('-4_-36', [-675, -6865], [-662, -6876]),
    'korona': ('19_-34', [3688, -6399], [3663, -6381]),
    'sello': ('-39_-29', [-7326, -5402], [-7346, -5484]),
    'vare': ('-36_-10', [-6640, -1657], [-6627, -1668]),
}


# Exterior edge index and threshold height in N2000 metres.
DOORS = {
    'maunula': [(1, 28.22)],
    'korona': [(25, 8.17), (17, 8.17)],
    'sello': [(4, 9.25), (38, 10.08)],
    'vare': [(26, 3.23), (38, 7.53)],
}


def check_doors(name, shell, tiles, profile):
    ring = np.asarray(shell['rings'][0][0])
    walls = [Polygon(p[0], p[1:]) for tile in tiles.values()
             for ident, p in tile['walls'] if ident != shell['id']]
    for index, threshold in DOORS[name]:
        a, b = ring[index:index+2]
        along = (b-a)/np.linalg.norm(b-a)
        normal = np.array([along[1], -along[0]])
        center = (a+b)/2
        apron = Polygon([center+along*u+normal*v for u, v in
                         [(-2.2, .05), (2.2, .05), (2.2, 1.8), (-2.2, 1.8)]])
        assert all(not apron.intersects(wall) for wall in walls), (name, index)
        assert all(route.line.distance(apron) > 1.9 for route in profile.routes.values())
        x, z = center+normal*1.5
        tile = tiles[int(x//192), int(z//192)]
        assert not tile.get('steps'), (name, 'check new stairs')
        heights = np.frombuffer(base64.b64decode(tile['h']), '<i2').reshape(193, 193)
        assert abs(heights[round(z % 192), round(x % 192)]*.01-threshold) < .25, (name, index)


def fixtures(profile):
    for name, (cell, target, street) in VIEWS.items():
        path = ROOT/'web/city/tiles'/f'{cell}.rc'
        with gzip.open(path) as stream:
            buildings = json.load(stream)['buildings']
        routes = []
        context = []
        tiles = {}
        i, k = map(int, cell.split('_'))
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                nearby = path.with_name(f'{i+dx}_{k+dz}.rc')
                if not nearby.exists():
                    continue
                with gzip.open(nearby) as stream:
                    tile = json.load(stream)
                tiles[i+dx, k+dz] = tile
                context.append(dict(x=tile['i']*192, z=tile['k']*192, h=tile['h'],
                                    shells=[[b['id'], b['base'], b['top'], b['rings'][0][0]]
                                            for b in tile['buildings']]))
        for key, route in profile.routes.items():
            route.finish()
            s = route.line.project(Point(target))
            assert 135 < s < route.line.length-135
            points = route.pose(s+np.arange(-135, 136))[:, :3]
            routes.append(dict(key=key, points=points.tolist()))
        shell = min(buildings, key=lambda b: Polygon(b['rings'][0][0]).distance(Point(target)))
        check_doors(name, shell, tiles, profile)
        outline = Polygon(shell['rings'][0][0])
        assert min(route.line.distance(outline) for route in profile.routes.values()) > 2.4
        yield dict(name=name, target=target, street=street, routes=routes, context=context,
                   shell={k: shell[k] for k in ('id', 'base', 'top')}, ring=shell['rings'][0][0])


RENDER = """async ([fixtures,phone])=>{
  const T=await import('three')
  const {createJokeriSites}=await import('/landmarks/jokeri/index.js')
  const {sites}=await import('/landmarks/jokeri/sites.js')
  const {Cab,FixedClock}=await import('/core/drive.js')
  const {Route}=await import('/core/route.js')
  const {makeCar,cameraInCar}=await import('/view/fleet.js')
  const renderer=new T.WebGLRenderer({antialias:!phone})
  const [w,h]=phone?[390,680]:[900,510]
  renderer.setSize(w,h)
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(64,w/h,.05,480)
  scene.background=new T.Color(0xc3deef)
  const sun=new T.DirectionalLight(0xffeed9,1.9)
  sun.position.set(1,2,-1)
  const sitesKit=createJokeriSites(true)
  scene.add(sitesKit.group,new T.HemisphereLight(0xfafaff,0xffedde,1.92),sun)
  const {masonry}=await import('/landmarks/skyline/masonry.js')
  const {elevation,bytes}=await import('/core/spatial.js')
  const images={}
  function take(label){
    renderer.render(scene,eye)
    if(renderer.getContext().getError())throw Error(label)
    images[label]=renderer.domElement.toDataURL('image/jpeg',.91).split(',')[1]
  }
  for(const {name,target,street,routes,shell,ring,context} of fixtures){
    const {base,top,id}=sites[name]
    if(shell.id!==id||base!==shell.base||top!==shell.top||JSON.stringify(ring)!==JSON.stringify(sites[name].ring))throw Error('Shell drift '+name+' '+shell.id)
    const [x,z]=target
    const local=new T.Group(),blocks=masonry(local,'neighbours')
    scene.add(local)
    let streetY
    for(const tile of context){
      const grid=bytes(tile.h,Int16Array)
      const geometry=new T.PlaneGeometry(192,192,192,192).rotateX(-Math.PI/2)
      const pos=geometry.attributes.position
      for(let i=0;i<grid.length;i++)pos.setY(i,grid[i]*.01)
      geometry.computeVertexNormals()
      const terrain=new T.Mesh(geometry,new T.MeshLambertMaterial({color:0x878887}))
      terrain.position.set(tile.x+96,0,tile.z+96)
      local.add(terrain)
      const u=street[0]-tile.x,v=street[1]-tile.z
      if(u>=0&&u<192&&v>=0&&v<192)streetY=elevation(grid,u,v)
      for(const [other,low,high,outline] of tile.shells)
        if(other!==id)blocks.foundation(outline,low-1.6,high,0xbfb8ae)
    }
    blocks.finish()
    if(!Number.isFinite(streetY))throw Error('Missing street cell '+name)
    eye.position.set(street[0],streetY+1.65,street[1])
    if(name==='sello')eye.lookAt(-7356,14.7,-5469)
    else eye.lookAt(x,(base+top)/2,z)
    take(name+'-street')
    for(const {key,points} of routes){
      const route=new Route(key,{points,length:270,speed:points.map(()=>12),first:0,last:270,
        stops:[{s:0,name:'A'},{s:270,name:'B'}],line:'15',destination:'Viikki'})
      const tram=makeCar(route,'high',611)
      scene.add(tram.group)
      const p=route.pose(135),side=Math.sign((z-p.z)*p.tx-(x-p.x)*p.tz)
      const seat=tram.seats.findIndex(s=>s.x*side>.7&&s.facing===1)
      if(seat<0)throw Error('Missing window seat')
      const approach=name==='maunula'?87:44
      let previous
      for(const hz of [15,60]){
        const clock=new FixedClock()
        const train=new Cab(route,44,{speed:8,holding:false})
        for(let i=0;i<10*hz;i++)clock.add(1/hz,dt=>train.step(dt,{power:.15}))
        if(clock.ticks!==1200||train.s<=100)throw Error('Missing drive ticks')
        if(previous!==undefined&&train.s!==previous)throw Error('Clock divergence')
        previous=train.s
      }
      for(const view of ['cab','saloon']){
        const s=view==='cab'?approach:previous-(name==='maunula'?15:0)
        const parts=route.sections(s,tram.sections.map(t=>t.length))
        tram.sections.forEach(({group},i)=>{
          const a=parts[i]
          group.position.set(a.x,a.y,a.z)
          group.rotation.set(a.pitch,a.yaw,0,'YXZ')
        })
        tram.group.updateMatrixWorld()
        const yaw=phone&&view==='cab'&&name==='maunula'?-side*.54:0
        cameraInCar(eye,tram,view,{yaw,pitch:0},false,seat,phone)
        take(name+'-'+key+'-'+view)
      }
      scene.remove(tram.group)
      tram.dispose()
    }
    scene.remove(local)
    local.children.forEach(o=>{o.geometry.dispose();o.material.dispose()})
  }
  sitesKit.dispose()
  renderer.dispose()
  return images
}"""


def render(profile):
    folder = OUT/'jokeri-sites'
    folder.mkdir(exist_ok=True, parents=True)
    data = list(fixtures(profile))
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page()
        page.route(url+'/', lambda request: request.fulfill(
            content_type='text/html', body='<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'))
        page.goto(url)
        print(hardware(page))
        for phone in (False, True):
            for label, pixels in page.evaluate(RENDER, [data, phone]).items():
                (folder/(label+('-phone' if phone else '')+'.jpg')).write_bytes(base64.b64decode(pixels))


if __name__ == '__main__':
    profile = jokeri.load()
    jokeri_grade.fit(profile)
    jokeri_platforms.fit(profile)
    render(profile)
