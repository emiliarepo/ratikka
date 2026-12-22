"""Check M300 tunnel lighting, apertures and GPU resource lifetime in headless WebGL."""
from browser import ROOT, chromium, serve


def main():
    with serve(ROOT / 'web') as host, chromium() as client:
        page = client.new_page()
        errors = []
        page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
        page.route('**/m300.html', lambda route: route.fulfill(content_type='text/html', body="""
          <script type="importmap">{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>
        """))
        page.goto(host + '/m300.html')
        rows = page.evaluate("""async () => {
          const T = await import('three')
          const {createM300, M300_DOORS} = await import('/metro/m300/index.js')
          const renderer = new T.WebGLRenderer()
          renderer.setSize(480, 270)
          const camera = new T.PerspectiveCamera(66, 480/270, .03, 200)
          const scene = new T.Scene()
          const track = {pose:s=>({x:0,y:0,z:-s,tx:0,tz:-1})}
          function draw() {
            renderer.render(scene,camera)
            const {memory, programs, render} = renderer.info
            return {...memory, programs:programs.length, calls:render.calls, triangles:render.triangles}
          }
          const results = []
          for(const detail of ['near','far']) for(let i=0;i<3;i++){
            const train = createM300({detail})
            scene.add(train.group)
            train.update(track,0,1,'left')
            const p = train.seat('left')
            camera.position.set(p.x,p.y,p.z)
            camera.rotation.y = .47
            const base = draw()
            train.saloonLight(1)
            const lit = draw()
            for(const s of M300_DOORS) for(const offset of [-.63,0,.63]) {
              const ray = new T.Raycaster(new T.Vector3(-2,1.54,-s+offset),new T.Vector3(1,0,0),0,.68)
              if(ray.intersectObject(train.group).length) throw Error('Blocked aperture at '+s)
            }
            const pixels = renderer.domElement.toDataURL()
            train.saloonLight(0)
            draw()
            train.saloonLight(1)
            draw()
            if(renderer.domElement.toDataURL()!==pixels) throw Error('Unstable lighting')
            if(i%2) train.saloonLight(0)
            train.dispose()
            results.push({detail,base,lit,empty:draw()})
          }
          renderer.dispose()
          return results
        }""")
        assert not errors, errors
        for row in rows:
            base, lit = row['base'], row['lit']
            assert lit == {**base, 'programs': base['programs'] + (2 if row['detail'] == 'near' else 0)}, row
            assert not any(row['empty'].values()), row
        print(len(rows), 'cycles released all programs, geometries and textures', rows[0], rows[-1])


if __name__ == '__main__':
    main()
