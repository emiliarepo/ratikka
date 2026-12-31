"""One build and one browser for the pictures of all agents: .venv/bin/python qa/studio.py [--loop] [TOPIC...]

Put a list into .local/studio/in/TOPIC.json beside the shared .git:
{"topic", "branch", "commit", "by": "HH:MM", "thread": "who hears of the result", "look": "what to look for",
 "views": [{"name", "levels": [5], "width": 1600, "height": 1000, "png": false, "view": {...}}],
 "films": [{"name", "seconds", "level": 5, "width": 1280, "view": {...}}, {"name", "script": "FILE", "args": "STAGE OUT --web WEB"}]}
"fresh": true beside "view" takes it first on a new page, where no other scene can have left anything behind.
A `view` is what fly() and ride() in qa/immersion.py give. A `day` in it, or beside "views", sets the date.
"pan": [6, 0.3] in a film turns the eye by 6 degrees and slides it by 30 cm. The view needs `eye` and `aim` then.
A script is for what no view can say. It writes pictures or films into OUT and runs once for each build, whose name
is BUILD. "compare": false in a list or a film leaves "before" out.

A round merges every commit into main (--onto), or into a branch that holds several topics already (--with), builds that
once and takes all pictures, level by level and place by place. A branch in conflict is left out. "Before" is --onto, or
origin/main (--before) if --onto has the commit already. "before": "main" asks for that one. These pictures are kept in
.local/studio/before and never taken twice. A second browser films meanwhile.
Results: .local/studio/out/TOPIC/COMMIT with sheet.jpg and result.json, as soon as a topic is complete. The list moves
there too. `late` in result.json names what a picture still waited for after 300 and 1200 frames. A film with more than
three flashes a second goes into a folder of its own and only to the lead.
With --loop a new round starts as soon as there are lists. The browsers stay open between rounds.
"""
from argparse import ArgumentParser
import base64
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
from time import sleep, strftime, time
import traceback

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from qa import turn
from qa.browser import chromium
from qa.immersion import LOTS, open_game
from qa.regional_selector import pinned_city

SHOP = turn.home().parent / 'studio'
STAGE = turn.home().parent / 'stage'
DAY, WIDTH, FPS = '2026-12-31', 1600, 30
# A browser without work gives its place in the line back after so many seconds.
IDLE = 600
# And a script that takes longer than this hangs.
PATIENCE = 540
PICTURES = {'.mp4', '.jpg', '.png'}
LEAD = 'lead-only-over-flash-limit'
# Ten pictures at a time: a call for each one costs more than the picture.
FRAMES = """async ([v,from,count,steps])=>{
  const s=player.stage,g=s.game,out=[],slide=k=>{
    const [x,,z]=v.eye,[u,w,t]=v.aim,d=Math.hypot(u-x,t-z),[turn,far]=v.pan,y=v.y
    s.lens.fly({x:x+(z-t)/d*k*far,y,z:z-(x-u)/d*k*far,pitch:Math.atan2(w-y,d),yaw:Math.atan2(x-u,z-t)+k*turn*Math.PI/180,fov:v.fov})
  }
  for(let i=0;i<count;i++){
    for(let k=1;k<=steps;k++){
      // The speedometer and the blur follow the speed, which a still picture sets to nothing.
      if(v.speed)Object.assign(g.train,{s:v.at+v.speed*((from+i)*steps+k)/60,speed:v.speed})
      if(v.pan)slide(((from+i)*steps+k)/60/v.seconds-.5)
      s.frame(1/60,{})
    }
    out.push(s.display.domElement.toDataURL('image/jpeg',.93).split(',')[1])
    await new Promise(requestAnimationFrame)
  }
  return out
}"""


def run(*command, cwd=ROOT, check=True):
    done = subprocess.run([str(c) for c in command], cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf8', errors='replace')
    if check and done.returncode:
        raise RuntimeError(f'{" ".join(map(str, command))}\n{done.stdout[-3000:]}')
    return done.stdout.strip()


def git(*command, cwd=ROOT, check=True):
    return run('git', *command, cwd=cwd, check=check)


MISSING = """missing=()=>({frames:waited,streets:s.city.streets?.active??false,streetsOrModels:s.city.changingStreets,tiles:s.city.unready?.size,market:!!s.life?.market?.busy,
    missed:s.display.missed,missedOwn:s.display.missedOwn,kept:s.display.kept?.whole(),hold:s.city.hold.busy,shadow:s.sky.sun.shadow.intensity,failed:s.city.failed.size})"""


def routine(folder):
    """TAKE as it is in the build with all branches, since a branch may teach it a new key."""
    spec = spec_from_file_location('immersion_of_trial', folder / 'qa/immersion.py')
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    take = module.TAKE.replace("toDataURL('image/png')", "toDataURL(v.png?'image/png':'image/jpeg',.93)")
    # What a picture still waits for after a long while, by name.
    for old, new in (('let waited=0\n', 'let waited=0;const late=[],' + MISSING + '\n'),
                     ('waited<3000&&', 'waited<1200&&'), ('waited++){\n', 'waited++){\n    if(waited===300||waited===1199)late.push(missing())\n'),
                     ('settled:waited<3000', 'settled:waited<1200,waited,late')):
        if old not in take:
            raise RuntimeError(f'The routine of qa/immersion.py has no {old!r} any more')
        take = take.replace(old, new, 1)
    return take


def key(*parts):
    return sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()[:16]


def checkout(name, commit):
    """A worktree of the studio's own. Nobody else builds there, so no file changes under an open page."""
    folder = SHOP / name
    if not folder.exists():
        git('worktree', 'add', '--detach', folder, commit)
    git('checkout', '-q', '--force', '--detach', commit, cwd=folder)
    return folder


def build(folder):
    """Compile, unless this very state of the source is there already."""
    state, mark = git('rev-parse', 'HEAD^{tree}', cwd=folder), folder / 'built'
    if mark.exists() and mark.read_text() == state:
        return
    mark.unlink(missing_ok=True)
    npm = shutil.which('npm')
    wanted, had = (folder / 'package-lock.json').read_text(), folder / 'node_modules/.studio'
    if not had.exists() or had.read_text() != wanted:
        run(npm, 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline', cwd=folder)
    said = run(npm, 'run', 'build', cwd=folder, check=False)
    # The compiler writes its files in spite of errors, and npm may still end well.
    if 'error TS' in said or 'ERR!' in said:
        raise RuntimeError(said[-3000:])
    if not had.exists() or had.read_text() != wanted:
        run('node', 'scripts/vendor.mjs', cwd=folder)
        had.write_text(wanted)
    mark.write_text(state)


def merge(folder, jobs):
    """Every commit on top of the other. Gives those that fit, and tells the others why not."""
    fits = []
    for job in jobs:
        said = git('merge', '--no-edit', '-q', job['commit'], cwd=folder, check=False)
        if git('rev-parse', '-q', '--verify', 'MERGE_HEAD', cwd=folder, check=False) or 'fatal' in said or 'not something we can merge' in said:
            job['refused'] = 'Conflict: ' + (', '.join(git('diff', '--name-only', '--diff-filter=U', cwd=folder).split()) or said[-300:])
            git('merge', '--abort', cwd=folder, check=False)
        else:
            fits.append(job)
    return fits


def shots(jobs, after):
    """What a round has to take: one entry for each view, level and build, without the `before` that is there."""
    out = []
    for job in jobs:
        before = job['old']
        for entry in job.get('views', ()):
            end = 'png' if entry.get('png', job.get('png')) else 'jpg'
            view = dict(entry['view'], day=entry.get('day') or entry['view'].get('day') or job.get('day') or DAY)
            for level in entry.get('levels', [5]):
                shot = dict(topic=job['topic'], name=f'{entry["name"]}-{level}', view=view, level=level, width=entry.get('width', job.get('width', WIDTH)), height=entry.get('height', job.get('height')), png=end == 'png', fresh=bool(entry.get('fresh')))
                old = SHOP / 'before' / before['tree'][:12] / f'{key(view, level, shot["width"], *filter(None, [shot["height"]]))}.{end}'
                shot['before'] = str(old)
                if not old.exists() and job.get('compare', True):
                    out.append(dict(shot, build='before', web=before['web'], to=str(old)))
                out.append(dict(shot, build='after', web=after['web'], to=str(Path(job['out']) / f'{shot["name"]}-after.{end}')))
    # Streets are built for a place and leaves for a season, so what has them in common comes together.
    place = lambda v: [round(n / 400) for n in (v['eye'][0], v['eye'][2])] if v.get('eye') else [v.get('key', ''), round(v.get('at', 0) / 400)]
    out.sort(key=lambda s: (s['level'], s['width'], s['build'] == 'after', s['web'], not s['fresh'], json.dumps([place(s['view']), s['view'].get('season'), s['view'].get('weather'), s['view'].get('hour')])))
    # Two topics may ask for the same picture.
    return list({s['to']: s for s in out}.values())


class Page:
    """One open page. It stays for all that is taken with the same build, level and size."""
    def __init__(self, browser, log, plan):
        self.routine = routine(Path(plan['after']['web']).parent)
        self.browser, self.log, self.state, self.errors, self.page, self.city = browser, log, None, [], None, None

    def open(self, web, level, width, height):
        if self.state == (web, level, width, height):
            return self.page
        self.close()
        start = time()
        self.city = pinned_city(STAGE, Path(web), trial=True)
        self.page = open_game(self.browser, self.city.__enter__(), self.errors, width, level=level, height=height, day=DAY)
        self.state = web, level, width, height
        self.log(dict(did='open', web=web, level=level, seconds=round(time()-start, 1)))
        return self.page

    def close(self):
        if self.page:
            self.page.close()
            self.city.__exit__(None, None, None)
        self.page = self.state = None

    def take(self, shot):
        page, view, level = self.open(shot['web'], shot['level'], shot['width'], shot.get('height')), dict(shot['view']), shot['level']
        self.errors.clear()
        page.clock.set_fixed_time(view.pop('day') + 'T12:00:00+02:00')
        # The same lots for every picture, whatever was taken before it.
        page.evaluate('()=>' + LOTS)
        start = time()
        data = page.evaluate(self.routine, [dict(view, graphics=level, png=shot.get('png')), max(0, level-2), 60, .5])
        picture = base64.b64decode(data.pop('pixels'))
        self.log(dict(did='view', topic=shot['topic'], name=shot['name'], build=shot['build'], seconds=round(time()-start, 1), errors=[e[:900] for e in self.errors[:3]], **data))
        return picture, data['settled'] and not self.errors, data['y']


def logger(file):
    def log(entry):
        with file.open('a', encoding='utf8') as out:
            out.write(json.dumps(dict(at=strftime('%H:%M:%S'), **entry)) + '\n')
        print(json.dumps(entry)[:240], flush=True)
    return log


def fresh(to, plan):
    """Whether this round has made the file already, before its browser had to start again."""
    return to.exists() and to.stat().st_mtime > plan['start']


def stills(browser, plan, log):
    page, taken = Page(browser, log, plan), {}
    for shot in plan['shots']:
        to = Path(shot['to'])
        # Two topics may ask for the same picture under two names.
        same = key(shot['web'], shot['view'], shot['level'], shot['width'], shot.get('height'), to.suffix)
        if same in taken and not shot.get('fresh') and not fresh(to, plan):
            to.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(taken[same], to)
        for attempt in range(0 if fresh(to, plan) else 2):
            try:
                if shot.get('fresh'):
                    page.close()
                picture, good, _ = page.take(shot)
            except Exception as error:
                log(dict(did='failed', topic=shot['topic'], name=shot['name'], build=shot['build'], why=str(error)[:400], errors=[e[:900] for e in page.errors[:4]]))
                page.close()
                continue
            if not good:
                # A page that waits for something in vain does so at every place after it.
                page.close()
            if good or attempt:
                to.parent.mkdir(parents=True, exist_ok=True)
                # A picture with a fault is shown, but not kept for others.
                (to if good or shot['build'] == 'after' else to.with_suffix('.fault' + to.suffix)).write_bytes(picture)
                if good:
                    taken[same] = to
                break
        log(dict(did='done', to=shot['to']))
    page.close()


def record(page, film, to):
    _, _, y = page.take(film)
    view = dict(film['view'], pan=film.get('pan'), y=y, seconds=film['seconds'])
    coder = 'h264_videotoolbox' if sys.platform == 'darwin' else 'h264_nvenc'
    ffmpeg = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', str(FPS), '-i', '-', '-c:v', coder, '-b:v', '12M', '-pix_fmt', 'yuv420p', str(to)], stdin=subprocess.PIPE)
    count = round(film['seconds']*FPS)
    for first in range(0, count, 10):
        for frame in page.page.evaluate(FRAMES, [view, first, min(10, count-first), 60//FPS]):
            ffmpeg.stdin.write(base64.b64decode(frame))
    ffmpeg.stdin.close()
    if ffmpeg.wait():
        raise RuntimeError('ffmpeg failed')


def script(file, *command):
    """Run a script of an agent. One that hangs must not keep the browser from all others."""
    with file.open('w', encoding='utf8') as out:
        child = subprocess.Popen([sys.executable, *command], cwd=ROOT, stdout=out, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            child.wait(PATIENCE)
        except subprocess.TimeoutExpired:
            # Its browser and its encoder have to go with it.
            if sys.platform == 'win32':
                run('taskkill', '/F', '/T', '/PID', child.pid, check=False)
            else:
                os.killpg(child.pid, signal.SIGKILL)
            child.wait()
            out.write(f'\nStopped after {PATIENCE} seconds')
    return file.read_text(encoding='utf8', errors='replace')


def films(browser, plan, log):
    """Each film gets a folder: its files and flashes.json."""
    from qa.flashes import flashes
    page = Page(browser, log, plan)
    for film in plan['films']:
        to, start = Path(film['to']), time()
        to.mkdir(parents=True, exist_ok=True)
        try:
            if not fresh(to / 'flashes.json', plan):
                if film.get('script'):
                    page.close()
                    words = dict(STAGE=STAGE, OUT=to, WEB=film['web'], BUILD=film['build'])
                    said = script(to / 'log.txt', film['script'], *(re.sub('^(STAGE|OUT|WEB|BUILD)(?=/|$)', lambda m: str(words[m[0]]), w) for w in film.get('args', '--stage STAGE --web WEB --out OUT').split()))
                else:
                    record(page, film, to / f'{film["name"]}.mp4')
                counted = {one.name: flashes(one) for one in sorted(to.rglob('*.mp4'))}
                if not any(p.suffix in PICTURES for p in to.rglob('*')):
                    raise RuntimeError('Nothing came out. ' + said[-300:])
                (to / 'flashes.json').write_text(json.dumps(counted))
                log(dict(did='film', topic=film['topic'], name=film['name'], build=film['build'], seconds=round(time()-start, 1), flashes=counted))
        except Exception as error:
            log(dict(did='failed', topic=film['topic'], name=film['name'], build=film['build'], why=str(error)[:400]))
            page.close()
        log(dict(did='done', to=film['to']))
    page.close()


def hand(kind):
    """What runs in a browser turn: take the plan that lies there, then wait for the next one."""
    note, last = SHOP / 'work' / kind, time()
    with chromium() as browser:
        while time() - last < IDLE:
            if note.exists():
                folder = Path(note.read_text(encoding='utf8'))
                (stills if kind == 'shots' else films)(browser, json.loads((folder / 'plan.json').read_text(encoding='utf8')), logger(folder / 'log.jsonl'))
                note.unlink()
                last = time()
            sleep(1)


def sheet(job, pairs):
    """One row for each view: before on the left, after on the right."""
    from PIL import Image, ImageDraw
    rows = [(name, [Image.open(p).convert('RGB') for p in pair]) for name, pair in pairs]
    if not rows:
        return
    wide = 960
    rows = [(name, [p.resize((wide, round(p.height*wide/p.width))) for p in pair]) for name, pair in rows]
    page = Image.new('RGB', (2*wide+6, sum(pair[0].height+6 for _, pair in rows)), 'white')
    draw, y = ImageDraw.Draw(page), 0
    for name, pair in rows:
        for x, image, label in zip((0, wide+6), pair, ('before', 'after')):
            page.paste(image, (x, y))
            draw.text((x+8, y+8), f'{label} {name}', fill='red', stroke_width=2, stroke_fill='white', font_size=18)
        y += pair[0].height+6
    # A JPEG is at most 65500 points high.
    page.crop((0, 0, page.width, min(page.height, 65000))).save(Path(job['out']) / 'sheet.jpg', quality=88)


def finish(plan, job, entries, log):
    """Bring the pictures of a topic to its folder."""
    out, pairs, missing, counted = Path(job['out']), [], [], {}
    out.mkdir(parents=True, exist_ok=True)
    for shot in (s for s in plan['shots'] if s['topic'] == job['topic'] and s['build'] == 'after'):
        old, new = Path(shot['before']), Path(shot['to'])
        old = old if old.exists() else old.with_suffix('.fault' + old.suffix)
        if old.exists():
            shutil.copyfile(old, out / f'{shot["name"]}-before{old.suffix}')
        if old.exists() and fresh(new, plan):
            pairs.append((shot['name'], (old, new)))
        elif not fresh(new, plan) or job.get('compare', True):
            missing.append(shot['name'])
    sheet(job, pairs)
    for film in job.get('films', ()):
        for build, folder in film['folders'].items():
            folder = Path(folder)
            if not (folder / 'flashes.json').exists():
                missing.append(f'{film["name"]} {build}')
                continue
            found = json.loads((folder / 'flashes.json').read_text())
            for file in (p for p in folder.rglob('*') if p.suffix in PICTURES):
                # What flashes too much must not lie where its agent looks.
                over = found.get(file.name, {}).get('over')
                to = (SHOP / LEAD / job['topic'] / job['commit'][:9] if over else out) / f'{file.stem.removesuffix("-"+build)}-{build}{file.suffix}'
                to.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(file, to)
                if file.name in found:
                    counted[to.name] = found[file.name]
    mine = [e for e in entries if e.get('topic') == job['topic']]
    faults = [e for e in mine if e['did'] == 'failed' or e.get('errors') or e.get('settled') is False]
    result = dict(topic=job['topic'], commit=job['commit'], merged=plan['with'], before=job['old'], after=plan['after'],
                  pairs=len(pairs), missing=missing, films=counted, faults=faults, look=job.get('look'))
    (out / 'result.json').write_text(json.dumps(result, indent=1), encoding='utf8')
    log(dict(did='topic', topic=job['topic'], pairs=len(pairs), missing=missing, films=len(counted), over=sum(f['over'] for f in counted.values()), faults=len(faults), out=str(out)))
    # The agent may have put a newer list there meanwhile.
    if Path(job['file']).exists() and Path(job['file']).read_text(encoding='utf8') == job['text']:
        shutil.move(job['file'], out / 'list.json')


def follow(plan, folder, hands, log):
    """Give the plan to the two browsers and bring out each topic as soon as all of it is there."""
    notes = {kind: SHOP / 'work' / kind for kind in ('shots', 'films') if plan[kind]}
    starts, left = dict.fromkeys(notes, 0), list(plan['jobs'])
    for note in notes.values():
        note.parent.mkdir(exist_ok=True)
        note.write_text(str(folder), encoding='utf8')
    while left:
        for kind, note in notes.items():
            if note.exists() and (kind not in hands or hands[kind].poll() is not None):
                if starts[kind] == 3:
                    log(dict(did='gave up', kind=kind))
                    note.unlink()
                    continue
                starts[kind] += 1
                hands[kind] = subprocess.Popen([sys.executable, str(ROOT / 'qa/turn.py'), 'browser', '--urgent', sys.executable, __file__, '--hand', kind], cwd=ROOT)
        over = not any(note.exists() for note in notes.values())
        lines = Path(plan['log']).read_text(encoding='utf8').splitlines(keepends=True)
        entries = [json.loads(line) for line in lines if line.endswith('\n')]
        done = {e['to'] for e in entries if e['did'] == 'done'}
        asked = {s['to'] for s in plan['shots'] + plan['films']}
        for job in left[:]:
            mine = {path for s in plan['shots'] if s['topic'] == job['topic'] for path in (s['to'], s['before'])}
            mine |= {path for film in job.get('films', ()) for path in film['folders'].values()}
            if over or not mine & asked - done:
                finish(plan, job, entries, log)
                left.remove(job)
        sleep(2)


def round_(args, hands):
    start, stamp = time(), strftime('%m%d-%H%M%S')
    files = sorted((SHOP / 'in').glob('*.json'))
    # A list that was refused waits for its agent to write a new one.
    files = [f for f in files if (f.name, f.stat().st_mtime) not in args.refused]
    if not files:
        return False
    folder = SHOP / 'rounds' / stamp
    folder.mkdir(parents=True)
    log = logger(folder / 'log.jsonl')
    jobs = []
    for file in files:
        text = file.read_text(encoding='utf8')
        try:
            job = json.loads(text) | dict(file=str(file), text=text)
            job['commit'] = git('rev-parse', '--verify', job.get('commit') or job['branch']).splitlines()[-1]
            job['out'] = str(SHOP / 'out' / job['topic'] / job['commit'][:9])
        except (KeyError, ValueError, RuntimeError) as error:
            log(dict(did='refused', topic=file.stem, why=str(error)[-300:]))
            args.refused.add((file.name, file.stat().st_mtime))
            continue
        if not args.topics or job['topic'] in args.topics:
            jobs.append(job)
    # What is asked for on the command line first, then what is due first. The first branch cannot be left out for another.
    jobs.sort(key=lambda j: (args.topics.index(j['topic']) if args.topics else 0, j.get('by', '99')))
    if not jobs:
        return False
    git('fetch', '-q', 'origin', check=False)
    # A branch that has several topics together already is where the others come on top.
    ground = getattr(args, 'with') or args.onto
    after = checkout('all' if ground != args.onto else 'trial', ground)
    while True:
        fits = merge(after, [j for j in jobs if 'refused' not in j])
        try:
            build(after)
            break
        except RuntimeError as error:
            # Leave out the branch that wrote the files with the errors, or else the one that came last.
            said = str(error)
            changed = lambda j: git('diff', '--name-only', f'{args.onto}...{j["commit"]}').split()
            guilty = next((j for j in reversed(fits) if any(f in said for f in changed(j))), fits[-1] if fits else None)
            if not guilty:
                raise
            guilty['refused'] = 'Does not compile with the others: ' + said[-900:]
            git('checkout', '-q', '--force', '--detach', ground, cwd=after)
    for job in jobs:
        if 'refused' in job:
            log(dict(did='refused', topic=job['topic'], why=job['refused']))
            args.refused.add((Path(job['file']).name, Path(job['file']).stat().st_mtime))
    if not fits:
        return True
    # A picture without the branch shows what the branch does, unless the branch is in there already.
    inside = lambda job: subprocess.run(['git', 'merge-base', '--is-ancestor', job['commit'], args.onto], cwd=ROOT).returncode == 0
    describe = lambda f: dict(web=str(f / 'web'), commit=git('rev-parse', 'HEAD', cwd=f), tree=git('rev-parse', 'HEAD^{tree}', cwd=f))
    new, olds = describe(after), {}
    for job in fits:
        ref = args.before if job.get('before') == 'main' or inside(job) else args.onto
        if ref not in olds:
            olds[ref] = checkout('base' if ref == args.before else 'base-onto', ref)
            build(olds[ref])
        job['old'] = describe(olds[ref])
    plan = dict(start=time(), jobs=fits, shots=shots(fits, new), films=[], after=new, log=str(folder / 'log.jsonl'))
    plan['with'] = [f'{j["topic"]} {j["commit"][:9]}' for j in fits]
    for job in fits:
        old = job['old']
        for film in job.get('films', ()):
            view = dict(film.get('view') or {}, day=(film.get('view') or {}).get('day') or job.get('day') or DAY)
            film['folders'] = dict(before=str(SHOP / 'before' / old['tree'][:12] / key(film, view)), after=str(folder / job['topic'] / film['name']))
            if not film.get('compare', job.get('compare', True)):
                del film['folders']['before']
            for name, where in dict(before=old, after=new).items():
                if name in film['folders'] and not (Path(film['folders'][name]) / 'flashes.json').exists():
                    plan['films'].append(dict(film, view=view, topic=job['topic'], build=name, web=where['web'], level=film.get('level') or film.get('levels', [5])[0], width=film.get('width', 1280), height=film.get('height'), to=film['folders'][name]))
    # One browser films all of one build before it opens the other.
    plan['films'].sort(key=lambda f: (f['build'] == 'after', f['web'], f['level'], f['width']))
    (folder / 'plan.json').write_text(json.dumps(plan, indent=1), encoding='utf8')
    log(dict(did='build', topics=plan['with'], seconds=round(time()-start, 1), stills=len(plan['shots']), films=len(plan['films'])))
    follow(plan, folder, hands, log)
    log(dict(did='round', minutes=round((time()-start)/60, 1), stills=len(plan['shots']), films=len(plan['films'])))
    return True


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('topics', nargs='*', help='Only these, in this order')
    parser.add_argument('--onto', default='origin/main')
    parser.add_argument('--before', default='origin/main')
    parser.add_argument('--with', metavar='REF', help='A branch with several topics together, for the build after')
    parser.add_argument('--loop', action='store_true', help='Go on with new lists until stopped')
    parser.add_argument('--hand', choices=['shots', 'films'], help='What a round starts for itself')
    said = parser.parse_args()
    if said.hand:
        raise SystemExit(hand(said.hand))
    said.refused, working = set(), {}
    while True:
        if not round_(said, working):
            sleep(15)
        # The order on the command line is for the first round.
        if not said.loop:
            break
        said.topics = []
