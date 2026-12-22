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

from qa.browser import OUT, ROOT, sync_playwright
from qa.regional_selector import pinned_city

LIBC = ctypes.CDLL('/usr/lib/libSystem.dylib')

# Counts what the page asks WebGL to hold. Drivers add padding and copies.
COUNT = """(()=>{
  const total={buffer:0,texture:0,target:0,peak:0,sent:0},big=[]
  window.__gpu=total;window.__gpuBig=big
  window.__shaders={count:0,ms:0,worst:0};window.__long=[];window.__lost=0
  addEventListener('webglcontextlost',()=>__lost++,true)
  const sizes=new WeakMap(),bound=new WeakMap()
  const set=(o,kind,n)=>{
    if(!o)return
    total.sent+=n;total[kind]+=n-(sizes.get(o)?.[1]??0);sizes.set(o,[kind,n])
    total.peak=Math.max(total.peak,total.buffer+total.texture+total.target)
    if(n>8e6)big.push([kind,Math.round(n/1e5)/10,Math.round(performance.now())])
  }
  const drop=o=>{const s=o&&sizes.get(o);if(s){total[s[0]]-=s[1];sizes.delete(o)}}
  const P=WebGL2RenderingContext.prototype
  const wrap=(name,fn)=>{const old=P[name];P[name]=function(...a){const r=old.apply(this,a);fn.call(this,a,r);return r}}
  const state=gl=>{let s=bound.get(gl);if(!s)bound.set(gl,s={unit:0,buffer:{},tex:{}});return s}
  wrap('activeTexture',function([u]){state(this).unit=u})
  wrap('bindBuffer',function([t,b]){state(this).buffer[t]=b})
  wrap('bindTexture',function([t,o]){const s=state(this);s.tex[s.unit+':'+t]=o})
  wrap('bufferData',function([t,d]){
    const b=t===this.ELEMENT_ARRAY_BUFFER?this.getParameter(this.ELEMENT_ARRAY_BUFFER_BINDING):state(this).buffer[t]
    set(b,'buffer',typeof d==='number'?d:d?.byteLength??0)})
  const bytes=(gl,f)=>({[gl.RGBA16F]:8,[gl.RGBA32F]:16,[gl.RGB16F]:6,[gl.RG16F]:4,[gl.R8]:1,[gl.RED]:1,[gl.RG]:2,[gl.RG8]:2,[gl.R16F]:2,[gl.R32F]:4,[gl.RG32F]:8})[f]??4
  const texture=(gl,t)=>{const s=state(gl);return s.tex[s.unit+':'+(t>=0x8515&&t<=0x851A?0x8513:t)]}
  wrap('texStorage2D',function([t,l,f,w,h]){set(texture(this,t),'texture',w*h*bytes(this,f)*(l>1?4/3:1)*(t===0x8513?6:1))})
  wrap('texStorage3D',function([t,l,f,w,h,d]){set(texture(this,t),'texture',w*h*d*bytes(this,f)*(l>1?4/3:1))})
  wrap('texImage2D',function(a){if(a[1])return
    const s=a.length>6?[a[3],a[4]]:[a[5]?.width,a[5]?.height]
    if(s[0])set(texture(this,a[0]),'texture',s[0]*s[1]*bytes(this,a[2]))})
  wrap('texImage3D',function(a){if(!a[1])set(texture(this,a[0]),'texture',a[3]*a[4]*a[5]*bytes(this,a[2]))})
  wrap('renderbufferStorage',function([,f,w,h]){set(this.getParameter(this.RENDERBUFFER_BINDING),'target',w*h*bytes(this,f))})
  wrap('renderbufferStorageMultisample',function([,n,f,w,h]){set(this.getParameter(this.RENDERBUFFER_BINDING),'target',Math.max(1,n)*w*h*bytes(this,f))})
  for(const n of ['deleteBuffer','deleteTexture','deleteRenderbuffer'])wrap(n,function([o]){drop(o)})
  for(const n of ['linkProgram','getProgramParameter','getProgramInfoLog']){const old=P[n]
    P[n]=function(...a){const t=performance.now(),r=old.apply(this,a),d=performance.now()-t
      __shaders.ms+=d;__shaders.worst=Math.max(__shaders.worst,d);if(n==='linkProgram')__shaders.count++;return r}}
  let last=performance.now();const beat=()=>{const n=performance.now();if(n-last>250)__long.push([Math.round(last),Math.round(n-last)]);last=n;setTimeout(beat,20)};beat()
  // Every frame with what it compiled and uploaded, for the first seconds of a ride.
  window.__beats=[];let mark=performance.now(),old=[0,0,0]
  const each=()=>{const n=performance.now(),now=[__shaders.count,__shaders.ms,total.sent]
    __beats.push([Math.round(n),Math.round(n-mark),now[0]-old[0],Math.round(now[1]-old[1]),Math.round((now[2]-old[2])/1e4)/100]);mark=n;old=now;requestAnimationFrame(each)};requestAnimationFrame(each)
})()"""

# Frame costs over a few seconds. Reading one pixel back makes the page wait for
# the graphics chip, so `chip` is the wait left after the page has submitted.
FRAMES = """async([seconds,sync])=>{
  const stage=ratikka.stage,display=stage.display,gl=stage.gl,rows=[],passes={},pixel=new Uint8Array(4)
  const frame=stage.frame,render=display.render,play=ratikka.step
  let shadowed=0,count=0
  display.render=function(scene,camera){
    const t=this.getRenderTarget(),k=t?`${t.width}x${t.height}`:'screen',before=this.info.render.calls,tri=this.info.render.triangles,at=performance.now()
    render.call(this,scene,camera)
    const r=passes[k]??={n:0,calls:0,triangles:0,ms:0};r.n++;r.calls+=this.info.render.calls-before;r.triangles+=this.info.render.triangles-tri;r.ms+=performance.now()-at}
  let last=0
  stage.frame=function(...a){
    const t=performance.now()
    frame.apply(this,a)
    const cpu=performance.now()-t
    if(sync)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    rows.push([last?t-last:0,cpu,performance.now()-t-cpu,display.info.render.calls,display.info.render.triangles]);last=t}
  await new Promise(r=>setTimeout(r,seconds*1000))
  stage.frame=frame;display.render=render
  const col=i=>rows.slice(1).map(r=>r[i]).sort((a,b)=>a-b),q=(a,f)=>Math.round((a[Math.floor((a.length-1)*f)]??0)*10)/10
  const say=i=>[q(col(i),.5),q(col(i),.95),q(col(i),1)]
  return {fps:Math.round(rows.length/seconds*10)/10,gap:say(0),page:say(1),chip:say(2),calls:say(3),triangles:say(4),
    passes:Object.fromEntries(Object.entries(passes).map(([k,r])=>[k,{'per frame':Math.round(r.n/rows.length*100)/100,calls:Math.round(r.calls/r.n),triangles:Math.round(r.triangles/r.n),ms:Math.round(r.ms/r.n*10)/10}])),
    pixels:[display.domElement.width,display.domElement.height],programs:display.info.programs.length}
}"""

# A Mac keeps compiled shaders between runs. A new constant in each makes them
# as new to it as they are to a phone on its first ride.
COLD = """(()=>{
  const P=WebGL2RenderingContext.prototype,old=P.shaderSource,n=(Math.random()*1e-9).toExponential(6)
  P.shaderSource=function(s,text){
    const out=text.includes('pc_fragColor')?'pc_fragColor.a':text.includes('gl_Position')?'gl_Position.x':'',end=text.lastIndexOf('}')
    return old.call(this,s,out&&end>0?text.slice(0,end)+out+'+='+n+';'+text.slice(end):text)}
})()"""

LAYERS = """()=>{
  const {scene,city,display}=ratikka.stage,seen=new Set(),rows={},images=new Map()
  const add=(k,kind,b,n)=>{if(!b||seen.has(b))return;seen.add(b);(rows[k]??={mesh:0,texture:0})[kind]+=n}
  const walk=(o,k)=>{
    const g=o.geometry
    if(g)for(const a of [...Object.values(g.attributes),g.index,o.instanceMatrix,o.instanceColor])if(a){
      const x=a.isInterleavedBufferAttribute?a.data.array:a.array;add(k,'mesh',x?.buffer,x?.buffer.byteLength??0)}
    for(const m of [o.material].flat())if(m)for(const v of Object.values(m))if(v?.isTexture&&v.image?.width)
      add(k,'texture',v.image,v.image.width*v.image.height*(v.image.depth??1)*4)
    for(const c of o.children)walk(c,k)
  }
  scene.children.forEach((c,i)=>{
    const deep=c.children.length&&c.children.length<40
    if(deep)for(const [j,d] of c.children.entries())walk(d,(c.name||i)+'/'+(d.name||j))
    walk(c,c.name||String(i))
  })
  const live=[],known=new Set(),path=o=>{const p=[];for(;o&&o!==scene;o=o.parent)if(o.name)p.unshift(o.name.slice(0,34));return p.join(' / ')}
  scene.traverse(o=>{for(const m of [o.material].flat())if(m)for(const v of Object.values(m))
    if(v?.isTexture&&!known.has(v.source)&&v.image?.width&&display.properties.get(v).__webglTexture){
      known.add(v.source);live.push([Math.round(v.image.width*v.image.height*(v.image.depth??1)*4/1e5)/10,v.image.width,v.image.height,path(o)])}})
  const mb=n=>Math.round(n/1e5)/10
  return {rows:Object.entries(rows).map(([k,v])=>[k,mb(v.mesh),mb(v.texture)]).filter(r=>r[1]+r[2]>1.5).sort((a,b)=>b[1]+b[2]-a[1]-a[2]),
    mesh:mb(Object.values(rows).reduce((n,r)=>n+r.mesh,0)),texture:mb(Object.values(rows).reduce((n,r)=>n+r.texture,0)),
    uploaded:live.sort((a,b)=>b[0]-a[0]).slice(0,40),tiles:city.active.size,geometries:display.info.memory.geometries,textures:display.info.memory.textures,
    pixels:[display.domElement.width,display.domElement.height],programs:display.info.programs.length,gl:ratikka.stage.gl.getError()}
}"""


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
        browser = getattr(pw, engine).launch(**options)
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
            page.add_init_script(COUNT)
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

            def note(name):
                pids = {k: p for p, k in sampler.pids.items() if (footprint(p) or [0])[0] > 5e7}
                result[name] = {'gpu': page.evaluate('({...__gpu,shaders:{...__shaders}})'), 'scene': page.evaluate(LAYERS)}
                if detail:
                    result[name]['split'] = {k: split(p) for k, p in pids.items()}
            note('at menu')
            page.evaluate('__gpu.peak=0;__gpuBig.length=0;__long.length=0;__beats.length=0')
            page.locator('#menu [data-do=ride]').tap()
            page.locator('#route-dir').wait_for()
            page.locator('#route-dir').tap()
            page.locator(f'.line-list [data-line="{key.split("-")[0]}"]:visible').first.tap()
            if page.evaluate('ratikka.pages.form.key') != key:
                page.locator('[data-do=swap]:visible').first.tap()
            assert page.evaluate('ratikka.pages.form.key') == key
            page.locator('#station').select_option(label=stop)
            sampler.phase = 'start'
            began = time.monotonic()
            page.locator('[data-do=launch]:visible').first.tap()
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
                    result['frames'][name] = [page.evaluate(FRAMES, [frames, sync]) for sync in (False, True)]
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
            note('after ride')
            result.update(stalls=page.evaluate('__long'), big=page.evaluate('__gpuBig'), beats=page.evaluate('__beats'), lost=page.evaluate('__lost'),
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
    parser.add_argument('--detail', action='store_true', help='split each process by kind of memory')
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
