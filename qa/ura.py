"""Matched WebGL inspection of operating rails. See docs/rails.md."""
import argparse
import base64
import json
from pathlib import Path

from browser import ROOT, OUT, chromium, serve, hardware
from stage import INIT, PAGE

# Route, station of eye (tram centre for cab), view, hour, season, weather.
CASES = {
    'kaivokatu': ('12-0', 81.7, 'walk', 14, 'summer', 'clouds'),
    'kaisa-cab': ('12-0', 525, 'cab', 12, 'summer', 'clear'),
    'hakaniemi': ('12-1', 6651, 'walk', 19, 'summer', 'rain'),
    'hakaniemi-cab': ('12-1', 6621, 'cab', 22, 'summer', 'clouds'),
    'polaris': ('13-0', 749, 'walk', 14, 'summer', 'clear'),
    'polaris-cab': ('13-1', 5193, 'cab', 12, 'winter', 'snow'),
    'koirasaaret': ('11-0', 86.7, 'walk', 12, 'winter', 'clouds'),
    'pasila': ('11-1', 1317.8, 'walk', 17, 'summer', 'clear'),
    'bogie': ('12-0', 178, 'under', 13, 'summer', 'clouds'),
    'street': ('12-0', 180, 'walk', 14, 'summer', 'clear'),
    'deck': ('12-0', 3780, 'walk', 13, 'summer', 'clouds'),
}

SETUP = """async ([mobile,depth])=>{
  const {T,city,display,scene,eye,paths,routes,sky}=r
  const {file}=await import('./town/ground/files.js')
  const {decorate}=await import('./town/buildings/decoration.js')
  const {createTrack}=await import('./town/track/index.js')
  const {makeCar,loadOperatorMark,cameraInCar}=await import('./scene/fleet.js')
  await loadOperatorMark()
  const track=createTrack(routes,paths,{nextAt:()=>[]},{mobile})
  const detail=decorate(city,await file('fronts.json'))
  scene.add(track.railLayer,track.wireLayer,track.stops)
  // Optional diagnostic pass. Pack the 24-bit single-sample depth texture
  // into RGB bytes, then compare the entire image independently of shading.
  function depthReader(){
    const buffer=new T.WebGLRenderTarget(innerWidth,innerHeight)
    buffer.depthTexture=new T.DepthTexture(innerWidth,innerHeight,T.UnsignedIntType)
    const packed=new T.WebGLRenderTarget(innerWidth,innerHeight,{depthBuffer:false})
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{zMap:{value:buffer.depthTexture}},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        uniform highp sampler2D zMap;
        void main(){
          float z=round(texelFetch(zMap,ivec2(gl_FragCoord.xy),0).r*16777215.);
          gl_FragColor=vec4(mod(floor(z/vec3(65536.,256.,1.)),256.)/255.,1.);
        }`
    }))
    quad.frustumCulled=false
    const pixels=new Uint8Array(innerWidth*innerHeight*4)
    return async()=>{
      display.setRenderTarget(buffer)
      display.render(scene,eye)
      display.setRenderTarget(packed)
      display.render(quad,eye)
      display.readRenderTargetPixels(packed,0,0,innerWidth,innerHeight,pixels)
      display.setRenderTarget(null)
      if(!pixels.some((v,i)=>i%4!==3 && v!==255 && v!==0))throw Error('empty depth buffer')
      const hash=await crypto.subtle.digest('SHA-256',pixels)
      return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
    }
  }
  const readDepth=depth?depthReader():null
  let car
  window.run=async([key,s,view,hour,season,weather],hz,frames)=>{
    const route=routes[key], start=route.pose(s)
    if(car){car.group.removeFromParent();car.dispose();car=null}
    if(view!=='walk'){
      car=makeCar(route)
      scene.add(car.group)
    }
    await city.prepare(start,()=>{},true)
    // Locate the actual zero-width switch toes from the packed tile. Trace
    // fixed points on each running face as the eye approaches the contact.
    const toes=[]
    for(const {tile} of city.active.values())for(const [way,pts] of tile.rails){
      for(const q of [pts[0],pts.at(-1)]){
        if(q[7]!==0)continue
        const hit=route.nearest(q[0],q[2],s,s+60)
        if(hit.distance<.01)toes.push([way,hit.s])
      }
    }
    const centre=view==='walk'?(toes.find(([,d])=>d-s<4)?.[1]??s+2.45):s+27
    const result=[]
    for(let i=0;i<frames;i++){
      const time=i/hz, at=s+time*(view==='cab'?8:1.55)
      const ctx={clock:hour*3600,time:80+time,hour,season,weather,wind:.4,night:sky.u.night.value}
      if(car)car.pose(at,{doors:0,doorSide:1,speed:8},ctx)
      if(view==='cab')cameraInCar(eye,car,'cab',{pitch:-.085,yaw:0})
      else {
        const under=view==='under'
        const a=route.pose(at,under?1.66:1.35), b=route.pose(at+(under?.8:2.45),under?.38:.22)
        eye.position.set(a.x,a.y+(under?.19:1.64),a.z)
        eye.lookAt(b.x,b.y+(under?.12:.03),b.z)
      }
      eye.fov=view==='cab'?64:55
      eye.updateProjectionMatrix()
      const forward=eye.getWorldDirection(new T.Vector3)
      ctx.night=sky.update(ctx,eye,forward)
      city.update(eye,forward,ctx)
      detail.update(ctx)
      track.update(eye,ctx)
      display.render(scene,eye)
      const {calls,triangles}=display.info.render
      const meshes=track.railLayer.children
      let bytes=0,railTriangles=0
      for(const {geometry:g} of meshes){
        bytes+=g.index.array.byteLength
        for(const a of Object.values(g.attributes))bytes+=a.array.byteLength
        railTriangles+=g.index.count/3
      }
      const probes=[]
      if(view!=='under')for(let j=-12;j<=12;j++)for(const side of [-1,1]){
        for(const [x,y] of [[.534,.001],[.484,-.011]]){
          const pt=route.pose(centre+j*.08,side*x)
          const u=new T.Vector3(pt.x,pt.y+y,pt.z).project(eye)
          probes.push([Math.floor((1+u.x)*innerWidth/2),Math.floor((1-u.y)*innerHeight/2)])
        }
      }
      result.push({calls,triangles,bytes,railTriangles,position:eye.position.toArray(),toes,centre,probes,
        depth:readDepth?await readDepth():undefined,
        image:display.domElement.toDataURL('image/png').split(',')[1]})
    }
    return result
  }
}"""


def compare(before, after, cases, motion):
    import numpy as np
    from PIL import Image

    for name in cases:
        for hz in ([15, 60] if motion else [60]):
            label = name + (f'-{hz}' if motion else '')
            frames = json.loads((after/f'{label}.json').read_text())
            # Camera, scene draws, triangle counts, rail bytes and projected marks.
            assert frames == json.loads((before/f'{label}.json').read_text()), label
            if name in ('kaivokatu', 'hakaniemi', 'koirasaaret', 'pasila'):
                assert any(d == frames[0]['centre'] for _, d in frames[0]['toes']), label
            if motion and 'depth' in frames[0]:
                depths = [frame['depth'] for frame in frames]
                assert len(set(depths)) == len(depths), label
                if hz == 15:
                    slow_depths = depths
                else:
                    assert depths[::4] == slow_depths, label
            samples = []
            for i, frame in enumerate(frames):
                filename = label + (f'-{i:02}' if motion else '') + '.png'
                if name == 'deck':
                    assert (before/filename).read_bytes() == (after/filename).read_bytes(), filename
                if not frame['probes']:
                    continue
                x, y = np.array(frame['probes']).T
                pair = []
                for root in (before, after):
                    with Image.open(root/filename) as image:
                        pixels = np.asarray(image.convert('L'))
                    keep = (x >= 0) & (y >= 0) & (x < pixels.shape[1]) & (y < pixels.shape[0])
                    values = np.full(len(x), np.nan)
                    values[keep] = pixels[y[keep], x[keep]]
                    pair.append(values)
                samples.append(pair)
            if not samples:
                continue
            lum = np.asarray(samples)
            crown = np.nanmedian(lum[:, :, ::2], axis=(0, 2))
            groove = np.nanmedian(lum[:, :, 1::2], axis=(0, 2))
            assert crown[1] > groove[1], label
            if motion:
                if hz == 15:
                    slow = lum
                else:
                    np.testing.assert_allclose(lum[::4], slow, atol=1, equal_nan=True)
                delta = np.abs(np.diff(lum, axis=0))
                print(label, 'steps above 24', (delta > 24).sum(axis=(0, 2)),
                      'peak', np.nanmax(delta, axis=(0, 2)))
            print(label, 'median crown', crown, 'groove', groove)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--output', type=Path, default=OUT/'ura')
    parser.add_argument('--compare', type=Path, help='Compare existing --output to this baseline')
    parser.add_argument('--mobile', action='store_true')
    parser.add_argument('--depth', action='store_true')
    parser.add_argument('--motion', action='store_true')
    parser.add_argument('cases', nargs='*')
    args = parser.parse_args()
    if args.compare:
        compare(args.compare, args.output, args.cases or CASES, args.motion)
        return
    args.output.mkdir(parents=True, exist_ok=True)
    with serve(args.web) as url, chromium() as browser:
        p = browser.new_page(viewport={'width': 960 if args.mobile else 1280,
                                       'height': 600 if args.mobile else 800})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        p.route(url+'/kit', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
        p.goto(url+'/kit')
        print(hardware(p), flush=True)
        init = INIT.replace('sky,1)', 'sky,0,true)').replace('shadowMap.enabled=true', 'shadowMap.enabled=false') if args.mobile else INIT
        p.evaluate(init.replace('.07,8000', '.065,8000'))
        p.evaluate(SETUP, [args.mobile, args.depth])
        for name in args.cases or CASES:
            for hz, count in ([(15, 4), (60, 13)] if args.motion else [(60, 1)]):
                frames = p.evaluate('args=>run(...args)', [CASES[name], hz, count])
                assert not errors, errors
                label = name + (f'-{hz}' if args.motion else '')
                for i, frame in enumerate(frames):
                    suffix = f'-{i:02}' if args.motion else ''
                    (args.output/f'{label}{suffix}.png').write_bytes(base64.b64decode(frame.pop('image')))
                print(label, {k: v for k, v in frames[0].items() if k != 'probes'}, flush=True)
                (args.output/f'{label}.json').write_text(json.dumps(frames, indent=2))


if __name__ == '__main__':
    main()
