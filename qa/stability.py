"""Line 12 motion crops. Run with the compiled city and the hardware browser harness."""
import base64
from io import BytesIO
import sys

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, hardware, serve
from stock import PAGE, STAGE, SETUP

INIT = """async () => {
  const {T,eye,display,scene,sky,fleet,track,paths}=r
  const {cameraInCar}=await import('./view/fleet.js')
  eye.near=.065
  const gl=display.getContext()
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
  function crop(x,y,w,h){
    canvas.width=w;canvas.height=h
    ctx.drawImage(display.domElement,x,y,w,h,0,0,w,h)
    return canvas.toDataURL().split(',')[1]
  }
  const light={time:80,hour:14,season:'summer',weather:'clouds',wind:.4,clock:50400}
  function render(){
    light.night=sky.update(light,eye,eye.getWorldDirection(new T.Vector3()))
    display.render(scene,eye)
  }
  window.shelf=()=>{
    // Probe through a gap between the first two boots on the right.
    const section=fleet.player.sections[0]
    const ray=new T.Raycaster(new T.Vector3(.421,1.21,.99-section.length/2),new T.Vector3(0,-1,0),0,.014)
    ray.ray.applyMatrix4(section.group.matrixWorld)
    return ray.intersectObject(section.group,true).length
  }
  window.cab=([direction,s,speed,offset=0])=>{
    eye.fov=offset?90:60
    eye.setViewOffset(1440,900,offset,0,1440,900)
    fleet.setRoute('12-'+direction)
    const car=fleet.player
    if(fleet.group.children.filter(o=>o.name.startsWith('X54')).length!==1)throw Error('duplicate car')
    car.pose(s,{speed,direction:1,doors:0,doorSide:1},light)
    fleet.passengers.length=0;fleet.addPassengers(car,3)
    fleet.carriages.update({...light,people:fleet.passengers,cars:[]})
    // Hold LCD data fixed so distance and clock changes don't enter the residual.
    car.update({...light,speed,doors:0,doorSide:1,limit:50,nextStop:'Reiherintie',distance:128})
    cameraInCar(eye,car,'cab',{pitch:-.65,yaw:-.31})
    render()
    if(offset)return [crop(817,440,231,157),crop(723,297,113,61)]
    return [crop(882,437,410,268),crop(716,171,210,113)]
  }
  window.flag=([code,side,d])=>{
    const f=track.stops.children.find(o=>o.name.startsWith('Pysäkki '+code+' '))
    const g=f.getObjectByName('print').geometry.attributes.position
    const centre=new T.Vector3().fromBufferAttribute(g,0).lerp(new T.Vector3().fromBufferAttribute(g,2),.5)
    centre.z=(g.getZ(0)+g.getZ(4))/2
    // Look over the shelter fascia on the obstructed approach.
    const height=code==='H0888' && side===1 ? .4*d : -1.55
    eye.clearViewOffset()
    eye.position.copy(f.localToWorld(centre.clone().add(new T.Vector3(-(1.4+.33*d),height,d*side))))
    eye.lookAt(f.localToWorld(centre))
    eye.fov=28;eye.updateProjectionMatrix()
    fleet.group.visible=false
    f.visible=true
    const width=Math.floor(900*.235/(2*d*Math.tan(14*Math.PI/180)))
    const sample=()=>{render();return crop(720-width,450-width,2*width,2*width)}
    const actual=sample()
    const body=f.getObjectByName('body')
    body.visible=false
    const reference=sample()
    body.visible=true
    return [actual,reference]
  }
  const signs=track.stops.children.filter(o=>o.name.startsWith('Pysäkki '))
  if(signs.length!==paths.platforms.length||new Set(signs.map(o=>o.name)).size!==signs.length)
    throw Error('missing or duplicate fixture')
  return {bits:gl.getParameter(gl.DEPTH_BITS),platforms:paths.platforms.length,signs:signs.length}
}"""


def frame(data):
    return np.asarray(Image.open(BytesIO(base64.b64decode(data))).convert('RGB'), dtype=np.int16)


def report(name, diffs):
    a = np.concatenate([d.ravel() for d in diffs])
    print(name, 'MAE %.3f, >24 %.4f%%, max %d' %
          (a.mean(), 100*(a > 24).mean(), a.max()), flush=True)
    return a.mean()


def main():
    out = OUT/'stability'/(sys.argv[1] if len(sys.argv)>1 else 'current')
    failures = []
    out.mkdir(parents=True, exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page(viewport={'width': 1440, 'height': 900})
        p.on('pageerror', lambda error: failures.append(str(error)))
        p.on('console', lambda message: failures.append(message.text) if message.type=='error' else None)
        p.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        p.goto(url+'/kit')
        print(hardware(p))
        p.evaluate(STAGE)
        p.evaluate(SETUP)
        print(p.evaluate(INIT), flush=True)
        p.evaluate('capture([7620,0,0,2,20,0,2,60,14,"cab"])')
        if p.evaluate('shelf()') != 1:
            failures.append('overlapping or missing shelf top')
        for direction, start in enumerate([7610, 65]):
            for hz, speed in [(15, 3), (60, 9)]:
                label = f'{direction}-{hz}'
                keys, lcd = [], []
                for i in range(hz//2+1):
                    a,b = p.evaluate('cab', [direction, start+speed*i/hz, speed, 0])
                    keys.append(frame(a))
                    lcd.append(frame(b))
                for kind, frames in [('keys', keys), ('lcd', lcd)]:
                    diffs = np.abs(np.diff(frames, axis=0))
                    err = report(label+' '+kind, diffs)
                    if frames[0].std() < 10 or err > (0.7 if kind=='keys' else 0.1):
                        failures.append(label+' '+kind)
                    Image.fromarray(np.vstack([*frames[:3],diffs.max(axis=0)]).astype('uint8')).save(out/f'{label}-{kind}.png')
            # Shift the principal point in half-pixel steps across the same features.
            # Compare halfway samples against interpolation of their neighbours.
            samples = [p.evaluate('cab', [direction,start,3,1+i*.5]) for i in range(9)]
            for j, kind in enumerate(['keys','lcd']):
                frames = [frame(pair[j]) for pair in samples]
                diffs = [abs(2*b-a-c)/2 for a,b,c in zip(frames,frames[1:],frames[2:])]
                err = report(f'{direction} pan {kind}', diffs)
                if kind=='lcd' and err > 6:
                    failures.append(f'{direction} pan LCD')
                Image.fromarray(np.vstack(frames[:4]).astype('uint8')).save(out/f'{direction}-pan-{kind}.png')
        for code, s in [('H0888',7657),('H0342',41)]:
            p.evaluate('s=>capture([s,0,0,2,20,0,2,60,14])',s)
            for side in [-1,1]:
                for start in [5,24,46]:
                    diffs = []
                    for i in range(10):
                        a,b = map(frame,p.evaluate('flag',[code,side,start-i*.2]))
                        diffs.append(abs(a-b))
                        if i==0:
                            Image.fromarray(np.hstack([a,b]).astype('uint8')).save(out/f'{code}-{side}-{start}.png')
                    label = f'{code} {side} {start}'
                    if report(label,diffs) > .05 or b.std() < 10:
                        failures.append(label)
    if failures:
        raise SystemExit('Inspect motion crops for '+', '.join(failures))


if __name__ == '__main__':
    main()
