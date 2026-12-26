"""Drive shifts where something goes wrong in the real client, with the real menus, pedals and buttons.

.venv/bin/python -m qa.shift_trouble STAGE scenes [--phone] [--only wire,cake]   each trouble once, with pictures
.venv/bin/python -m qa.shift_trouble STAGE trip --key 12-1 --kind cake           a whole trip with touch pedals
.venv/bin/python -m qa.shift_trouble STAGE pad                                   friend and signal with a gamepad
"""
import argparse
import json
from pathlib import Path

from qa.browser import chromium
from qa.immersion import pinned_city
from qa.shift import READY, ROOT
from qa.trip import choose, go

KINDS = ('wire', 'closed', 'friend', 'cake', 'signal')
PAD = '''()=>{const held=new Set(),value={6:0,7:0};window.padHeld=held;window.padValue=value;
const button=i=>({pressed:held.has(i)||(value[i]??0)>.1,touched:false,value:held.has(i)?1:value[i]??0});
navigator.getGamepads=()=>window.padOn?[{mapping:'standard',id:'qa',index:0,connected:true,axes:[0,0,0,0],
  buttons:Array.from({length:17},(_,i)=>button(i))}]:[]}'''
# The same shift again, from its start, with the trouble that this check wants.
CHOOSE = '''async([kind,share])=>{const a=ratikka,{placesFor}=await import(new URL('./travel/trouble/index.js',document.baseURI));
  const route=a.stage.routes[a.shift.leg.key],groups=placesFor(kind,route),group=groups[Math.floor(share*groups.length)];
  a.save();const {trouble,...shift}=a.saved.shift;
  await a.start({...a.saved,shift:{...shift,trouble:{kind,leg:0,...group[Math.floor(group.length/2)],phase:'ahead',time:0,wait:0,speed:0,layers:7,push:0,rang:false}}});
  return a.shift.trouble.save()}'''
TO_STOP = '''i=>{const g=ratikka.game,l=ratikka.shift.leg;g.skipTo(Math.max(g.clock+1,l.arrive[i]));
  Object.assign(g.train,{s:g.route.stops[i].s,speed:0,acceleration:0,stop:i,doors:0,open:false,holding:true});ratikka.stage.lens.reset()}'''
ROLL = '''([s,v])=>{const g=ratikka.game;Object.assign(g.train,{s,speed:v,acceleration:0,holding:false,stop:-1,doors:0,open:false});ratikka.stage.lens.reset()}'''

# A careful driver with two feet that move four times a second. Everything goes through the buttons on the screen.
DRIVE = '''async([hz,limit])=>{
  const a=ratikka,g=a.game,shift=a.shift,out={pressed:{},troubles:[],stops:[]},began=performance.now()
  const NONE=()=>{};for(const f of ['setPointerCapture','releasePointerCapture'])Element.prototype[f]=NONE
  Element.prototype.hasPointerCapture=()=>false
  a.interrupted=true
  let now=a.last||performance.now(),foot='',since=1,phase='',closedAt=0
  const feet=wish=>{
    if(wish===foot)return
    for(const [name,type] of [[foot,'pointerup'],[wish,'pointerdown']]){
      if(!name)continue
      const b=document.querySelector(`#pedals [data-hold=${name}]`)
      if(b){b.dispatchEvent(new PointerEvent(type,{pointerId:7,bubbles:true,cancelable:true}));if(type==='pointerdown')out.pressed[name]=(out.pressed[name]??0)+1}
    }
    foot=wish
  }
  const tap=(selector)=>{const b=document.querySelector(selector);if(!b||b.hidden||b.disabled||!b.getClientRects().length)return false
    b.click();out.pressed[selector]=(out.pressed[selector]??0)+1;return true}
  const {legs}=shift,last=legs[0].depart.length-1
  let next=1,opened=-1,dwell=0
  const frame=async i=>{now+=1000/hz;a.step(now);if(i%10===9)await new Promise(r=>setTimeout(r))}
  for(let i=0;i<limit*hz&&!shift.done;i++){
    await frame(i)
    since+=1/hz;dwell+=1/hz
    const {train:t,route,clock}=g,{s,speed:v,acceleration:acc}=t,trouble=shift.trouble,p=trouble.phase,kind=trouble.trouble.kind,at=t.dockingStop()
    if(p!==phase){phase=p;out.troubles.push([p,Math.round(s),document.querySelector('#shift').textContent])}
    if(since<.25)continue
    since=0
    const closed=trouble.closed?.stop
    if(p!=='over'&&kind!=='friend'&&trouble.offer(s,v)){feet(v>.3?foot:'brake');tap('#prompt')}
    if(at>=next&&v<.05&&at!==closed){next=at;if(opened!==at){feet('');if(!t.open)tap('#touch-doors');opened=at;dwell=0;out.stops.push([at,Math.round(clock-legs[0].arrive[at])])}}
    if(opened===next){
      const due=Math.max(legs[0].depart[next]??0,0)
      if(t.open&&p==='eased'&&kind==='friend')continue
      if(p==='on'&&kind==='friend'){tap('#touch-doors');continue}
      if(t.open&&dwell>9&&clock>=due)tap('#touch-doors')
      if(!t.open&&!t.doors&&!t.interlock&&dwell>9){next++;if(next===closed)next++}
      continue
    }
    const gate=kind==='signal'&&p!=='over'&&p!=='ahead'&&p!=='eased'?trouble.trouble.from-17-4:Infinity
    const light=g.signals?.room({key:g.key,s})??Infinity,to=Math.min(route.stops[next].s,gate,light<120?s+light-2:Infinity),room=to-s
    const slowFor=x=>closed!==undefined&&Math.abs(x-route.stops[closed].s)<26||kind==='signal'&&p==='eased'?13.5/3.6:Infinity
    // Pick up speed before a dead wire even where the limit is near.
    const ahead=Math.max(0,room-v*1.3),wish=Math.min(slowFor(s),slowFor(s+v*2),slowFor(s+v*4),slowFor(s+v*7),
      Math.min(route.pose(s).limit,route.pose(s+v*4).limit)/3.6-.7,Math.sqrt(2*.6*.65*ahead)+.3)
    const target=room<0?-.6:Math.max(-.6,Math.min(.6,wish-v))
    feet(room<2&&v<.45?'brake':target<-.05&&acc>target?'brake':target>.05&&acc<target?'power':'')
  }
  feet('')
  for(let i=0;i<4;i++)await frame(i)
  a.interrupted=false
  return {...out,done:shift.done,left:Math.round(g.route.last-g.train.s),result:shift.result(),ending:shift.trouble.ending,layers:shift.trouble.layers,
    late:Math.round(shift.lateness),seconds:Math.round((performance.now()-began)/1000)}
}'''


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('what', choices=('scenes', 'trip', 'pad'))
    parser.add_argument('--key', default='12-0')
    parser.add_argument('--kind', choices=KINDS, default='cake')
    parser.add_argument('--share', type=float, default=.5, help='where along the line, from 0 to 1')
    parser.add_argument('--only', default=','.join(KINDS))
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--hz', type=int, default=12, help='steps a second of a whole trip')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/shift-trouble')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    phone = args.phone or args.what == 'trip'
    size, errors = (390, 844) if phone else (1440, 900), []
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        page = browser.new_context(viewport=dict(width=size[0], height=size[1]), has_touch=phone, is_mobile=phone,
                                   device_scale_factor=2 if phone and args.what == 'scenes' else 1).new_page()
        page.set_default_timeout(20000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        prefs = json.dumps(dict(muted=True, reduced=True, touch=phone, time=131400, quality=0 if args.what == 'trip' else 1))
        page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences','{prefs}')")
        page.add_init_script('('+PAD+')()')

        def shot(name):
            page.screenshot(path=args.out/f"{args.key}{'-phone' if phone else ''}-{name}.png")
            print(' ', name, page.evaluate("[document.querySelector('#shift')?.textContent,document.querySelector('#notice').textContent,"
                  "document.querySelector('#prompt').hidden?'':document.querySelector('#prompt').innerText]"), flush=True)

        def until(script, arg=None):
            page.wait_for_function(script, arg=arg)

        def phase(name):
            try:
                until('p=>ratikka.shift.trouble.phase===p', name)
            except Exception:
                print(page.evaluate('''()=>{const {s,speed,doors,open,acceleration}=ratikka.game.train
                  return {s,speed,doors,open,acceleration,trouble:ratikka.shift.trouble.save(),playing:ratikka.playing}}'''), flush=True)
                raise

        def press(button):
            page.evaluate('''async b=>{const frames=async n=>{while(n--)await new Promise(requestAnimationFrame)}
              await frames(4);padHeld.add(b);await frames(4);padHeld.delete(b);await frames(4)}''', button)

        def report(name):
            if page.evaluate('ratikka.game.train.open'):
                page.keyboard.press('Space')
                until('ratikka.game.train.doors===0&&!ratikka.game.train.interlock')
            page.evaluate('()=>{const g=ratikka.game,l=ratikka.shift.leg;g.skipTo(l.arrive.at(-1));g.train.s=g.route.last-.5;g.train.speed=0;g.train.acceleration=0;g.train.stop=-1}')
            until('ratikka.game.train.doors===0&&Math.abs(ratikka.game.train.speed)<.05')
            page.keyboard.press('Space')
            try:
                page.wait_for_selector('.shift-result')
            except Exception:
                print(page.evaluate('''()=>{const g=ratikka.game,{s,speed,stop,open,doors,interlock,direction}=g.train
                  return {s,speed,stop,open,doors,interlock,direction,last:g.route.last,key:g.key,done:ratikka.shift?.done,notice:document.querySelector('#notice').textContent}}'''), flush=True)
                raise
            print('  '+page.inner_text('.shift-result .trouble').replace('\n', ': '), flush=True)
            if name:
                page.wait_for_timeout(400)
                shot(name)

        page.goto(url+('&' if '?' in url else '?')+'qa')
        page.wait_for_function(READY, timeout=90000)
        page.click('#journeys [data-do=trip]')
        choose(page, '9-0', touch=phone)
        page.click('[data-sub=shift]')
        assert page.locator('#trouble').count() == 0, 'only line 12 has trouble'
        page.click('[data-do=back]')
        choose(page, args.key, touch=phone)
        page.click('[data-sub=shift]')
        assert not page.locator('#trouble').is_checked()
        if phone:
            page.locator('.switch:has(#trouble)').tap()
        else:
            page.locator('#trouble').focus()
            page.keyboard.press('Space')
        assert page.locator('#trouble').is_checked()
        page.click('[data-do=back]')
        assert 'trouble' in page.locator('[data-sub=shift] b').inner_text()
        go(page, touch=phone)
        page.locator('#load').wait_for(state='hidden', timeout=90000)
        assert page.evaluate('ratikka.shift.trouble.phase') == 'ahead'

        def begin(kind, view):
            place = page.evaluate(CHOOSE, [kind, args.share])
            page.evaluate('v=>ratikka.action(v)', view)
            print(kind, place['from'], page.evaluate('i=>ratikka.game.route.stops[i].name', place['stop']), flush=True)
            return place

        if args.what == 'trip':
            begin(args.kind, 'cam4')
            row = page.evaluate(DRIVE, [args.hz, 2400])
            print(json.dumps(row), flush=True)
            assert row['done'], 'the trip never ended'
            assert row['pressed']['power'] and row['pressed']['brake']
            page.wait_for_selector('.shift-result')
            page.wait_for_timeout(400)
            print(page.inner_text('.shift-result'))
            shot('trip-'+args.kind)
        elif args.what == 'pad':
            page.evaluate('window.padOn=true')
            place = begin('friend', 'cam4')
            page.evaluate(TO_STOP, place['stop'])
            page.wait_for_timeout(400)
            press(2)
            until('ratikka.game.train.doors===1')
            press(2)
            phase('on')
            until("document.querySelector('#prompt-key').textContent==='RB'")
            shot('pad-friend')
            press(5)
            phase('over')
            assert page.evaluate('ratikka.shift.trouble.ending') == 'left'
            until('ratikka.game.train.doors===0&&!ratikka.game.train.interlock')
            page.evaluate('padValue[7]=1')
            until('ratikka.game.train.speed>1.5')
            page.evaluate('padValue[7]=0;padValue[6]=1')
            until('ratikka.game.train.speed===0')
            page.evaluate('padValue[6]=0')
            place = begin('signal', 'cam4')
            page.evaluate(TO_STOP, place['stop'])
            phase('told')
            # A trigger that is held while the game loads does nothing until it is let go.
            until("ratikka.input.pad.context==='drive'")
            page.evaluate(ROLL, [place['from']-60, 6])
            page.evaluate('padValue[6]=1')
            phase('on')
            page.evaluate('padValue[6]=0')
            until("document.querySelector('#prompt-key').textContent==='A'")
            shot('pad-signal')
            press(0)
            phase('eased')
            page.evaluate('padValue[7]=1')
            until('ratikka.game.train.speed>2.2')
            page.evaluate('padValue[7]=0')
            page.evaluate('s=>ratikka.game.train.s=s', place['from']+12)
            phase('over')
            assert page.evaluate('ratikka.shift.trouble.ending') == 'permitted'
        else:
            def hold(name, script):
                if phone:
                    box = page.locator(f'#pedals [data-hold={name}]').bounding_box()
                    client = page.context.new_cdp_session(page)
                    client.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[dict(x=box['x']+box['width']/2, y=box['y']+box['height']/2)]))
                    until(script)
                    client.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
                else:
                    key = dict(power='KeyW', brake='KeyS')[name]
                    page.keyboard.down(key)
                    until(script)
                    page.keyboard.up(key)

            def act(key):
                page.locator('#prompt').tap() if phone else page.keyboard.press(key)

            def doors():
                page.locator('#touch-doors').tap() if phone else page.keyboard.press('Space')
            for kind in args.only.split(','):
                place = begin(kind, 'cam4')
                page.evaluate(TO_STOP, place['stop'])
                if kind in ('wire', 'closed', 'signal'):
                    phase('told')
                    page.wait_for_timeout(1200)
                    shot(kind+'-call')
                if kind == 'wire':
                    page.evaluate(ROLL, [place['from']-15, 8.5])
                    phase('on')
                    page.wait_for_timeout(2000)
                    shot(kind)
                    page.evaluate('s=>ratikka.game.train.s=s', place['to']-15)
                elif kind == 'closed':
                    page.evaluate(ROLL, [place['from']-60, 5])
                    until("!document.querySelector('#prompt').hidden")
                    page.wait_for_timeout(500)
                    act('KeyB')
                    until('ratikka.shift.trouble.rang')
                    hold('brake', 'ratikka.game.train.speed<3.9')
                    # However long the brake was held, the tram is at the platform now.
                    page.evaluate('s=>{const t=ratikka.game.train;t.s=Math.max(t.s,s);t.speed=Math.max(t.speed,3.5)}', place['from']+2)
                    phase('on')
                    page.wait_for_timeout(1000)
                    shot(kind)
                    hold('power', 'ratikka.game.train.speed>3')
                    page.evaluate('s=>ratikka.game.train.s=s', place['to']-4)
                elif kind == 'friend':
                    page.wait_for_timeout(600)
                    doors()
                    until('ratikka.game.train.doors===1')
                    doors()
                    phase('on')
                    page.wait_for_timeout(1500)
                    shot(kind)
                    doors()
                    phase('eased')
                    page.wait_for_function('ratikka.shift.trouble.friend<2', timeout=60000)
                    shot(kind+'-runs')
                elif kind == 'cake':
                    page.wait_for_timeout(600)
                    doors()
                    phase('on')
                    page.wait_for_timeout(1500)
                    shot(kind)
                    until('ratikka.game.train.doors===1')
                    doors()
                    until('ratikka.game.train.doors===0&&!ratikka.game.train.interlock')
                    # Full power is not how one treats a cake.
                    hold('power', 'ratikka.shift.trouble.layers===6')
                    page.evaluate(TO_STOP, place['stop']+2)
                    page.wait_for_timeout(300)
                    doors()
                elif kind == 'signal':
                    page.evaluate(ROLL, [place['from']-52, 5])
                    hold('brake', 'ratikka.game.train.speed===0')
                    phase('on')
                    until("document.querySelector('#prompt-label').textContent.startsWith('Call')")
                    page.wait_for_timeout(600)
                    shot(kind)
                    for view, name in (('Digit1', 'cab'), ('Digit3', 'side')):
                        page.keyboard.press(view)
                        page.wait_for_timeout(700)
                        shot(f'{kind}-{name}')
                    act('KeyE')
                    phase('asked')
                    phase('eased')
                    page.wait_for_timeout(300)
                    shot(kind+'-answer')
                    hold('power', 'ratikka.game.train.speed>2.3')
                    page.evaluate('s=>ratikka.game.train.s=s', place['from']+12)
                phase('over')
                page.wait_for_timeout(300)
                report(kind+'-report')
                page.keyboard.press('Escape')
                until('ratikka.playing')
                assert not page.evaluate('ratikka.game.powerless')
                if kind != args.only.split(',')[-1]:
                    page.evaluate('ratikka.start({mode:"menu"})')
                    page.click('#journeys [data-do=trip]')
                    choose(page, args.key, touch=phone)
                    page.click('[data-sub=shift]')
                    page.click('[data-do=trips][data-value="1"]')
                    go(page, touch=phone)
                    page.locator('#load').wait_for(state='hidden', timeout=90000)
                    until('ratikka.shift')
    assert not errors, errors[:5]
    print('PASS', args.what, args.key, args.kind if args.what == 'trip' else args.only if args.what == 'scenes' else '')


if __name__ == '__main__':
    main()
