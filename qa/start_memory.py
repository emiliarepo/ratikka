"""Record the memory of a journey start on an emulated phone, from the menu into the ride.

The page and graphics processes are sampled with proc_pid_rusage, whose
physical footprint is the figure iOS holds a process to. A Mac has no such
limit, so this compares builds and says nothing certain about a phone.
"""
import argparse
import ctypes
import json
import subprocess
import threading
import time
from pathlib import Path

from qa.browser import OUT, ROOT, asked, sync_playwright
from qa.graphics import COUNT_BYTES, PICTURE, install
from qa.regional_selector import pinned_city
from qa.trip import choose, go

LIBC = ctypes.CDLL('/usr/lib/libSystem.dylib')

# Shaders, long waits, and every frame of the first seconds of a ride with what it compiled and uploaded.
WATCH = """(()=>{
  window.__shaders={count:0,ms:0,worst:0};window.__long=[]
  const time=(owner,names,makes)=>{for(const name of names){const own=owner?.prototype[name]
    if(own)owner.prototype[name]=function(...a){const t=performance.now(),r=own.apply(this,a),d=performance.now()-t
      __shaders.ms+=d;__shaders.worst=Math.max(__shaders.worst,d);if(name.startsWith(makes))__shaders.count++;return r}}}
  time(globalThis.GPUDevice,['createShaderModule','createRenderPipeline','createRenderPipelineAsync'],'createRenderPipeline')
  time(globalThis.WebGL2RenderingContext,['linkProgram','getProgramParameter','getProgramInfoLog'],'linkProgram')
  let last=performance.now();const beat=()=>{const n=performance.now();if(n-last>250)__long.push([Math.round(last),Math.round(n-last)]);last=n;setTimeout(beat,20)};beat()
  window.__beats=[];let mark=performance.now(),old=[0,0,0]
  const each=()=>{const n=performance.now(),now=[__shaders.count,__shaders.ms,graphicsBytes.log.made]
    __beats.push([Math.round(n),Math.round(n-mark),now[0]-old[0],Math.round(now[1]-old[1]),Math.round((now[2]-old[2])/1e4)/100]);mark=n;old=now;requestAnimationFrame(each)};requestAnimationFrame(each)
})()"""

# Frame costs over a few seconds. `chip` is graphics time.
FRAMES = """async seconds=>{
  const stage=ratikka.stage,{display}=stage,rows=[],passes={},{frame}=stage,render=display.render
  display.render=function(scene,camera){
    const t=this.getRenderTarget(),k=t?`${t.width}x${t.height}`:'screen',before=graphics.counts(this),at=performance.now()
    render.call(this,scene,camera)
    const after=graphics.counts(this),r=passes[k]??={n:0,draws:0,triangles:0,ms:0}
    r.n++;r.draws+=after.draws-before.draws;r.triangles+=after.triangles-before.triangles;r.ms+=performance.now()-at}
  let last=0
  stage.frame=function(...a){
    const t=performance.now(),spent=graphics.timed(display,()=>{frame.apply(this,a)}),{draws,triangles}=graphics.counts(display)
    rows.push([last?t-last:0,spent.script,spent.graphics,draws,triangles]);last=t}
  await new Promise(r=>setTimeout(r,seconds*1000))
  stage.frame=frame;display.render=render
  for(const row of rows)row[2]=await row[2]
  const col=i=>rows.slice(1).map(r=>r[i]).sort((a,b)=>a-b),q=(a,f)=>Math.round((a[Math.floor((a.length-1)*f)]??0)*10)/10
  const say=i=>[q(col(i),.5),q(col(i),.95),q(col(i),1)]
  return {fps:Math.round(rows.length/seconds*10)/10,gap:say(0),page:say(1),chip:rows[0]?.[2]===null?null:say(2),draws:say(3),triangles:say(4),
    passes:Object.fromEntries(Object.entries(passes).map(([k,r])=>[k,{'per frame':Math.round(r.n/rows.length*100)/100,draws:Math.round(r.draws/r.n),triangles:Math.round(r.triangles/r.n),ms:Math.round(r.ms/r.n*10)/10}])),
    pixels:[display.domElement.width,display.domElement.height],shaders:graphics.counts(display).shaders}
}"""

# A Mac keeps compiled shaders between runs. A new constant in each makes them
# as new to it as they are to a phone on its first ride.
COLD = """(()=>{
  const n=(Math.random()*1e-9).toExponential(6),{GPUDevice:device,WebGL2RenderingContext:gl}=globalThis
  if(device){const old=device.prototype.createShaderModule
    device.prototype.createShaderModule=function({code,...rest}){
      return old.call(this,{...rest,code:code.replace(/return output;/,/color ?: ?vec4/.test(code)?`output.color.a+=${n};return output;`:'$&').replace(/return varyings;/,`varyings.builtinClipSpace.x+=${n};return varyings;`)})}}
  if(gl){const old=gl.prototype.shaderSource
    gl.prototype.shaderSource=function(s,text){
      const out=text.includes('fragColor')?'fragColor.a':text.includes('gl_Position')?'gl_Position.x':'',end=text.lastIndexOf('}')
      return old.call(this,s,out&&end>0?text.slice(0,end)+out+'+='+n+';'+text.slice(end):text)}}
})()"""

LAYERS = """async ()=>{
  const picture=PICTURE
  const {scene,city,display}=ratikka.stage,seen=new Set(),rows={},images=new Map()
  const add=(k,kind,b,n)=>{if(!b||seen.has(b))return;seen.add(b);(rows[k]??={mesh:0,texture:0})[kind]+=n}
  // Reading a packed shape would unpack it, and keep it unpacked. See src/render/held.ts.
  const packed=a=>!!Object.getOwnPropertyDescriptor(a,'array')?.get
  const walk=(o,k)=>{
    const g=o.geometry
    if(g)for(const a of [...Object.values(g.attributes),g.index,o.instanceMatrix,o.instanceColor])if(a&&!packed(a)){
      const x=a.isInterleavedBufferAttribute?a.data.array:a.array;add(k,'mesh',x?.buffer,x?.buffer.byteLength??0)}
    for(const m of [o.material].flat())if(m)for(const v of Object.values(m))if(v?.isTexture){
      const image=picture(v)
      if(image?.width)add(k,'texture',image,image.width*image.height*(image.depth??1)*4)}
    for(const c of o.children)walk(c,k)
  }
  scene.children.forEach((c,i)=>{
    const deep=c.children.length&&c.children.length<40
    if(deep)for(const [j,d] of c.children.entries())walk(d,(c.name||i)+'/'+(d.name||j))
    walk(c,c.name||String(i))
  })
  const live=[],known=new Set(),path=o=>{const p=[];for(;o&&o!==scene;o=o.parent)if(o.name)p.unshift(o.name.slice(0,34));return p.join(' / ')}
  scene.traverse(o=>{for(const m of [o.material].flat())if(m)for(const v of Object.values(m))
    if(v?.isTexture&&!known.has(v.source)&&display.holds(v)){
      const image=picture(v)
      if(!image?.width)continue
      known.add(v.source);live.push([Math.round(image.width*image.height*(image.depth??1)*4/1e5)/10,image.width,image.height,path(o)])}})
  const mb=n=>Math.round(n/1e5)/10
  return {rows:Object.entries(rows).map(([k,v])=>[k,mb(v.mesh),mb(v.texture)]).filter(r=>r[1]+r[2]>1.5).sort((a,b)=>b[1]+b[2]-a[1]-a[2]),
    mesh:mb(Object.values(rows).reduce((n,r)=>n+r.mesh,0)),texture:mb(Object.values(rows).reduce((n,r)=>n+r.texture,0)),
    uploaded:live.sort((a,b)=>b[0]-a[0]).slice(0,40),tiles:city.active.size,geometries:display.info.memory.geometries,textures:display.info.memory.textures,
    pixels:[display.domElement.width,display.domElement.height],shaders:display.info.memory.programs,gl:ratikka.stage.gl.getError()}
}""".replace('PICTURE', PICTURE)


def footprint(pid):
    """Current and highest physical footprint in bytes, or None once it is gone."""
    data = (ctypes.c_uint64 * 64)()
    if LIBC.proc_pid_rusage(pid, 4, ctypes.byref(data)):
        return None
    # rusage_info_v4: a 16-byte uuid, then 64-bit fields.
    return data[9], data[31]


def processes(engine):
    marker = 'webkit-' if engine == 'webkit' else 'chromium'
    found = {}
    for line in subprocess.check_output(['ps', '-axo', 'pid=,command='], text=True).splitlines():
        pid, _, command = line.strip().partition(' ')
        if 'ms-playwright' not in command or marker not in command:
            continue
        if 'WebContent' in command or '--type=renderer' in command:
            found[int(pid)] = 'page'
        elif 'WebKit.GPU' in command or '--type=gpu-process' in command:
            found[int(pid)] = 'graphics'
    return found


class Sampler(threading.Thread):
    def __init__(self, engine, before):
        super().__init__(daemon=True)
        self.engine, self.before, self.rows, self.done = engine, before, [], False
        self.pids, self.phase, self.start_time = {}, 'load', time.monotonic()

    def run(self):
        turn = 0
        while not self.done:
            if turn % 20 == 0:
                self.pids = {p: k for p, k in processes(self.engine).items() if p not in self.before}
            row = {'page': 0, 'graphics': 0}
            for pid, kind in self.pids.items():
                value = footprint(pid)
                if value:
                    row[kind] = max(row[kind], value[0] / 1048576)
            self.rows.append((round(time.monotonic() - self.start_time, 2), self.phase,
                              round(row['page']), round(row['graphics'])))
            turn += 1
            time.sleep(.1)

    def table(self):
        phases = {}
        for _, phase, page, graphics in self.rows:
            entry = phases.setdefault(phase, {'page': [], 'graphics': [], 'both': []})
            entry['page'].append(page)
            entry['graphics'].append(graphics)
            entry['both'].append(page + graphics)
        return {phase: {k: {'peak': max(v), 'last': v[-1]} for k, v in entry.items()} for phase, entry in phases.items()}


def split(pid):
    """Dirty megabytes per kind of memory, the largest first."""
    text = subprocess.run(['footprint', str(pid)], capture_output=True, text=True).stdout
    return [line.strip() for line in text.splitlines()[3:22]]


def run(engine, url, key, stop, seconds, detail, shot, preferences=None, then=(), frames=0, cold=False):
    before = set(processes(engine))
    with sync_playwright() as pw:
        options = dict(channel='chromium', args=['--enable-gpu', '--use-angle=metal']) if engine == 'chromium' else {}
        browser = asked(getattr(pw, engine).launch(**options))
        sampler = Sampler(engine, before)
        sampler.start()
        result = {'engine': engine, 'key': key, 'errors': []}
        try:
            page = browser.new_page(viewport={'width': 420, 'height': 912}, device_scale_factor=3,
                                    is_mobile=True, has_touch=True)
            page.set_default_timeout(120000)
            page.on('crash', lambda _: result['errors'].append('page crashed'))
            page.on('pageerror', lambda e: result['errors'].append(str(e)))
            page.on('console', lambda m: result['errors'].append(m.text[:300]) if m.type in ('error', 'warning') else None)
            page.add_init_script(f'({COUNT_BYTES})()')
            page.add_init_script(WATCH)
            install(page)
            if cold:
                page.add_init_script(COLD)
            if preferences:
                page.add_init_script('localStorage.getItem("ratikka.v1.preferences")||localStorage.setItem('
                                     f'"ratikka.v1.preferences",{json.dumps(json.dumps(preferences))})')
            page.goto(url + '/?qa', wait_until='commit')
            page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")')
            page.wait_for_timeout(3000)
            sampler.phase = 'menu'
            page.wait_for_timeout(4000)

            def note(name, scene=detail):
                # Counting what the scene holds takes over a gigabyte itself, some of it for a while.
                # So it waits until the last reading, unless --detail asks for it.
                phase, sampler.phase = sampler.phase, 'counting'
                pids = {k: p for p, k in sampler.pids.items() if (footprint(p) or [0])[0] > 5e7}
                result[name] = {'gpu': page.evaluate('({...graphicsBytes.log,shaders:{...__shaders}})')}
                if scene:
                    result[name]['scene'] = page.evaluate(LAYERS)
                if detail:
                    result[name]['split'] = {k: split(p) for k, p in pids.items()}
                sampler.phase = phase
            note('at menu')
            sampler.phase = 'choosing'
            page.evaluate('graphicsBytes.log.peak=graphicsBytes.log.total;__long.length=0;__beats.length=0')
            page.locator('#menu [data-do=trip]').tap()
            page.locator('.line-tile').first.wait_for()
            choose(page, key, stop, touch=True)
            sampler.phase = 'start'
            began = time.monotonic()
            go(page, 'ride', touch=True)
            page.wait_for_function('ratikka.playing&&!ratikka.loading&&document.querySelector("#load").hidden')
            result['under way'] = page.evaluate('Math.round(performance.now())')
            result['start seconds'] = round(time.monotonic() - began, 1)
            sampler.phase = 'ride'
            page.wait_for_timeout(2000)
            note('on board')
            if shot:
                page.screenshot(path=shot)
            page.wait_for_timeout(max(0, seconds - 2) * 1000)
            result['frames'] = {}

            def cost(name):
                if frames:
                    result['frames'][name] = page.evaluate(FRAMES, frames)
            cost('ride')
            for change in then:
                # The way a player does it: the page stops the ride and covers the picture.
                name, value = change.split('=')
                sampler.phase = 'settings page'
                page.evaluate("ratikka.open('pause');ratikka.open('settings')")
                page.wait_for_timeout(2500)
                sampler.phase = change
                page.evaluate("([k,v])=>ratikka.setting(k,v)", [name, json.loads(value)])
                page.wait_for_timeout(2500)
                sampler.phase = change + ' riding'
                page.evaluate("ratikka.play()")
                page.wait_for_timeout(9000)
                note(change)
                cost(change)
            sampler.phase = 'settled'
            page.wait_for_timeout(1500)
            note('after ride', scene=True)
            result.update(stalls=page.evaluate('__long'), beats=page.evaluate('__beats'), lost=page.evaluate('ratikka.stage.gl.isContextLost()'),
                          state=page.evaluate('({key:ratikka.game.key,mode:ratikka.game.mode,s:Math.round(ratikka.game.train.s)})'))
        except Exception as error:
            result['failed'] = str(error)[:600]
        finally:
            sampler.done = True
            sampler.join()
            browser.close()
    result['footprint'] = sampler.table()
    result['samples'] = sampler.rows
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--engine', choices=['webkit', 'chromium'], default='webkit')
    parser.add_argument('--key', default='12-0')
    parser.add_argument('--stop', default='Rautatientori')
    parser.add_argument('--seconds', type=int, default=20, help='how long to ride before the last reading')
    parser.add_argument('--set', nargs='*', default=[], metavar='NAME=VALUE',
                        help='saved preferences, such as quality=1 optics=true')
    parser.add_argument('--then', nargs='*', default=[], metavar='NAME=VALUE',
                        help='settings to change one after another during the ride')
    parser.add_argument('--frames', type=int, default=0, metavar='SECONDS',
                        help='measure frame costs for this long at each step')
    parser.add_argument('--cold', action='store_true', help='make every shader new to the machine, as on a first visit')
    parser.add_argument('--detail', action='store_true', help='split each process by kind of memory, and count the scene in every phase')
    parser.add_argument('--out', type=Path, default=OUT / 'start-memory')
    parser.add_argument('--name', default='run')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with pinned_city(args.stage, args.web) as url:
        result = run(args.engine, url, args.key, args.stop, args.seconds, args.detail, args.out / f'{args.name}.png',
                     {k: json.loads(v) for k, v in (pair.split('=') for pair in args.set)}, args.then, args.frames, args.cold)
    (args.out / f'{args.name}.json').write_text(json.dumps(result, indent=1))
    print(args.name, args.engine, args.key, json.dumps(result['footprint']), 'start', result.get('start seconds'),
          'failed', result.get('failed'), 'errors', result['errors'][:3])


if __name__ == '__main__':
    main()
