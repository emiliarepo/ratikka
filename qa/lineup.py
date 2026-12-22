"""Draw a row of people without a city. It takes a few seconds.

.venv/bin/python -m qa.lineup --out FILE.png [--ids 20 --first 100] [--season winter]
[--pose sit] [--from 1.2 for a portrait of each] [--level 0|1|2] [--back]
Several pictures in one start: put "+" between their options, each with its own --out.
"""
import argparse
import base64
import json
import sys
from pathlib import Path

from qa.browser import ROOT, chromium, serve

PAGE = """<!doctype html><meta charset=utf-8><script type=importmap>%s</script><canvas id=c></canvas>"""
DRAW = """async o=>{
  const T=await import('three'),{createLife}=await import('/life/people/index.js'),{lookOf}=await import('/life/people/body/look.js').catch(()=>({lookOf:()=>({height:1})}))
  const r=window.shared??=new T.WebGLRenderer({canvas:document.querySelector('#c'),antialias:true,preserveDrawingBuffer:true})
  r.setSize(o.width,o.height);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFShadowMap;r.setScissorTest(true)
  const s=new T.Scene();s.background=new T.Color(0xb9c3c9)
  const sun=new T.DirectionalLight(0xfff0dc,2.6);sun.position.set(-6,9,-10);sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-14,right:14,top:8,bottom:-8});sun.shadow.normalBias=.02
  s.add(sun,new T.HemisphereLight(0xdfe9f2,0x8a8378,1.5))
  const floor=new T.Mesh(new T.PlaneGeometry(80,80).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0x9b9a96}));floor.receiveShadow=true;s.add(floor)
  const life=createLife(),{group}=life;life.setShadows(true);s.add(group)
  const rows=o.rows,per=Math.ceil(o.ids.length/rows),people=o.ids.map((id,i)=>{
    const row=Math.floor(i/per),k=i%%per
    return {id,x:(k-(per-1)/2)*-o.gap,y:0,z:row*o.deep,yaw:(o.back?Math.PI:0)+o.turn,speed:o.pose==='walk'?1.4:0,pose:o.pose,...o.more}
  })
  const eyes=[4.5,.5,.5]
  const view=(eye,time)=>life.update({time,season:o.season,people,eye})
  const cam=new T.PerspectiveCamera(o.fov,1,.05,100)
  const shots=o.close?people.map(p=>[p]):[people],cols=o.close?Math.ceil(Math.sqrt(shots.length*1.6)):1,lines=Math.ceil(shots.length/cols)
  const w=o.width/cols,h=o.height/lines
  for(const [i,shot] of shots.entries()){
    const p=shot[0],tall=lookOf(p.id,o.season,o.more).height,y=o.close?(o.pose==='sit'?.56+.62*tall:o.aim*tall):.95
    if(o.close){
      cam.position.set(p.x+Math.sin(o.side)*o.close,y+.05,p.z-Math.cos(o.side)*o.close*(o.back?1:1));cam.lookAt(p.x,y,p.z)
    }else{cam.position.set(0,1.62+(rows-1)*.45,-o.away);cam.lookAt(0,y,o.deep*(rows-1)/2)}
    cam.aspect=w/h;cam.updateProjectionMatrix()
    const eye=o.level===2?{...p,z:p.z}:o.level===1?{x:p.x,y:12,z:p.z}:o.level===0?{x:p.x,y:60,z:p.z}:cam.position
    for(let k=0;k<(o.close?12:30);k++)view(eye,o.time+k/30)
    r.setViewport(i%%cols*w,(lines-1-Math.floor(i/cols))*h,w,h);r.setScissor(i%%cols*w,(lines-1-Math.floor(i/cols))*h,w,h)
    r.render(s,cam)
  }
  const {calls,triangles}=r.info.render
  const pixels=r.domElement.toDataURL('image/png').split(',')[1]
  life.dispose()
  return {calls,triangles,pixels}
}""".replace('%%', '%')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/people/lineup.png')
    parser.add_argument('--ids', type=int, default=20)
    parser.add_argument('--only', type=lambda s: [int(v) for v in s.split(',')], help='These ids')
    parser.add_argument('--first', type=int, default=100)
    parser.add_argument('--season', default='autumn')
    parser.add_argument('--pose', default='stand')
    parser.add_argument('--rows', type=int, default=2)
    parser.add_argument('--gap', type=float, default=.85)
    parser.add_argument('--deep', type=float, default=1.5)
    parser.add_argument('--away', type=float, default=7.5)
    parser.add_argument('--fov', type=float, default=36)
    parser.add_argument('--from', dest='close', type=float, default=0, help='A picture of each person from this many metres')
    parser.add_argument('--aim', type=float, default=1.56)
    parser.add_argument('--side', type=float, default=.35)
    parser.add_argument('--turn', type=float, default=0)
    parser.add_argument('--time', type=float, default=20)
    parser.add_argument('--level', type=int)
    parser.add_argument('--back', action='store_true')
    parser.add_argument('--more', type=json.loads, default={}, help='JSON for every person, such as {"officer":true}')
    parser.add_argument('--size', default='1600x900')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    shots, words = [], sys.argv[1:]
    while words:
        cut = words.index('+') if '+' in words else len(words)
        shots.append(parser.parse_args(words[:cut]))
        words = words[cut+1:]
    errors = []
    maps = json.dumps({'imports': {'three': '/vendor/build/three.module.js'}})
    with serve(shots[0].web) as url, chromium() as browser:
        page = browser.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') else None)
        page.route('**/lineup.html', lambda route: route.fulfill(body=PAGE % maps, content_type='text/html'))
        page.goto(url.rstrip('/')+'/lineup.html')
        for args in shots:
            width, height = map(int, args.size.split('x'))
            options = vars(args) | dict(ids=args.only or [args.first+i*37 for i in range(args.ids)], width=width, height=height)
            for key in ('out', 'web', 'size', 'first', 'only'):
                options.pop(key)
            data = page.evaluate(DRAW, options)
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_bytes(base64.b64decode(data.pop('pixels')))
            print(args.out, data, flush=True)
    print(*errors[:4], sep='\n')


if __name__ == '__main__':
    main()
