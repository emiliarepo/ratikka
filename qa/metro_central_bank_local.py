"""Loopback-only test of the mapped bank in Central's actual platform scene."""
from browser import chromium
from fleet_menu import ready
from metro_planner import select_metro, launch_metro
from metro_east_admit import action
from pathlib import Path
import json
import sys

INIT="""async (existing=false)=>{
 const R=ratikka,w=R.metro,j=w.journey,C=R.subway;
 const geo=await import('/metro/central/mapped-bank.js');
 if(!w.bank||j.station.id!==geo.centralBankStation)throw Error('Missing local Central fixture');
 const position=(s,d)=>geo.centralBankWorld([s,0,d]);
 const measure=()=>geo.centralBankLocal([j.person.x,j.person.y,j.person.z]);
 const heading=Math.atan2(geo.centralBankHead[0]-geo.centralBankFoot[0],geo.centralBankFoot[2]-geo.centralBankHead[2]);
 const frame=Object.getPrototypeOf(C).frame.bind(C);
 C.frame=()=>{};
 if(!existing){
   const [x,y,z]=position(-2.2,-.9);
   Object.assign(j.person,{x,y,z,bearing:heading,pitch:.16});
   w.reset();
 }
 const scene=w.scene,bank=w.bank.group,mesh=bank.children[0];
 let renders=0;
 const shaft=bank.children.at(-1),before=shaft.onBeforeRender;
 shaft.onBeforeRender=(...args)=>{renders++;return before.call(shaft,...args)};
 const originalDisplay=R.stage.display,draw=originalDisplay.render;
 let same=0,sceneChanges=0;
 originalDisplay.render=function(layer,camera){
   if(layer===scene)same++;
   if(layer!==scene)sceneChanges++;
   return draw.call(this,layer,camera);
 };
 let now=performance.now()+100;
 let maxJump=0,maxRise=0;
 function step(hz,n){
   const prev=j.person.bearing;
   for(let i=0;i<n;i++){
     const a=measure();
     // Same input sampling and physics as a real frame, but render once
     // after this bounded batch to make 15/60 Hz replays deterministic.
     const sample=R.input.sample(1/hz);
     j.advance(1/hz,sample);
     C.stepAccess(j.person.x,j.person.z);
     const b=measure();
     maxJump=Math.max(maxJump,Math.abs(b[0]-a[0]));
     maxRise=Math.max(maxRise,Math.abs(b[1]-a[1]));
     if(j.person.pitch!==.16||j.person.bearing!==prev)throw Error('A step steered the camera');
     if(j.access||j.eastWalk||R.metro!==w||mesh!==bank.children[0])throw Error('Changed station scene');
   }
   now+=n*1000/hz;
   frame(now,0);
   return {coordinates:measure(),renders,same,sceneChanges,maxJump,maxRise};
 }
 window.mapped={step,look:y=>w.look(y,0)};
 return step(60,0);
}"""

def walk(page,hz,key,target,direction,axis=0):
    page.keyboard.down(key)
    try:
        for i in range(86):
            state=page.evaluate('([h,n])=>mapped.step(h,n)',[hz,hz//2])
            if direction*(state['coordinates'][axis]-target)>0:
                return state
        raise AssertionError((key,target,state))
    finally:
        page.keyboard.up(key)

def short_walk(page,hz,key,target,direction,axis=0):
    page.keyboard.down(key)
    try:
        for _ in range(120):
            state=page.evaluate('([h,n])=>mapped.step(h,n)',[hz,max(1,hz//12)])
            if direction*(state['coordinates'][axis]-target)>0:
                return state
        raise AssertionError((key,target,state))
    finally:
        page.keyboard.up(key)

def reload_at_pose(page,expected):
    page.evaluate('ratikka.save()')
    person=page.evaluate('ratikka.metro.journey.person')
    page.reload(wait_until='domcontentloaded')
    ready(page)
    page.wait_for_function('ratikka.subway?.data.stations.length===16')
    # Observe the real restored pose before the next animation frame can
    # move a player who saved while standing on a working escalator.
    page.evaluate('''()=>{
      const c=ratikka.subway,restore=c.restore.bind(c);
      c.restore=(...args)=>{
        const ok=restore(...args);
        if(ok){window.restoredPerson={...ratikka.metro.journey.person};c.frame=()=>{}}
        return ok;
      };
    }''')
    action(page,'continue')
    page.wait_for_function('!!window.restoredPerson')
    actual=page.evaluate('window.restoredPerson')
    assert actual==person,(person,actual)
    # Reinstall the real input driver and renderer after the cold boot.
    resumed=page.evaluate(INIT,True)
    assert resumed['coordinates']==expected['coordinates'],(expected,resumed)
    return resumed

if __name__=='__main__':
    base=sys.argv[1]
    assert base.startswith('http://127.0.0.1:')
    out=Path(sys.argv[2])
    out.mkdir(parents=True,exist_ok=True)
    with chromium() as client:
        for hz in [15,60]:
            page=client.new_page(viewport=dict(width=1320,height=820))
            quality=2 if hz==60 else 0
            page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%quality)
            errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.goto(base+'/?qa&central-bank',wait_until='domcontentloaded')
            ready(page)
            page.wait_for_function('ratikka.subway?.data.stations.length===16')
            select_metro(page,'walk',7,0)
            launch_metro(page,'walk')
            page.locator('#load').wait_for(state='hidden')
            a=page.evaluate(INIT)
            page.screenshot(path=str(out/f'{hz}-platform.png'))
            b=walk(page,hz,'w',2.8,1)
            page.screenshot(path=str(out/f'{hz}-stairs.png'))
            assert b['coordinates'][1]>.8 and b['renders']>a['renders']>0,(a,b,errors)
            reload_at_pose(page,b)
            mid=walk(page,hz,'w',13,1)
            page.screenshot(path=str(out/f'{hz}-mid.png'))
            back=walk(page,hz,'s',10,-1)
            assert back['coordinates'][1]<mid['coordinates'][1],(mid,back)
            upper=walk(page,hz,'w',41.3,1)  # past the reader line
            page.screenshot(path=str(out/f'{hz}-apron.png'))
            side=walk(page,hz,'a',-7.5,-1,2)
            assert abs(side['coordinates'][1]-17.8)<.025,(upper,side)
            page.evaluate('h=>{mapped.look(Math.PI);mapped.step(h,0)}',hz)
            page.screenshot(path=str(out/f'{hz}-hall-look-back.png'))
            page.evaluate('h=>{mapped.look(-Math.PI);mapped.step(h,0)}',hz)
            resumed=reload_at_pose(page,side)
            # Reach the square-side stair from the real hall without resetting
            # the player or mounting another visual, then come back the same way.
            lower=short_walk(page,hz,'s',31.25,-1)
            lower=short_walk(page,hz,'a',-10.0,-1,2)
            second=short_walk(page,hz,'w',38.36,1)
            assert second['coordinates'][1]>21.18,(lower,second)
            page.screenshot(path=str(out/f'{hz}-square-side-landing.png'))
            reload_at_pose(page,second)
            entry=short_walk(page,hz,'s',31.27,-1)
            assert abs(entry['coordinates'][1]-17.8)<.03,entry
            short_walk(page,hz,'d',-7.5,1,2)
            short_walk(page,hz,'w',41.3,1)
            # Turn back from the same hall under ordinary keyboard input.
            # Use a narrower movement batch to recover the original lane.
            page.keyboard.down('d')
            for _ in range(500):
                pose=page.evaluate('h=>mapped.step(h,1)',hz)
                if pose['coordinates'][2]>-.99:
                    break
            page.keyboard.up('d')
            for _ in range(15):
                pose=page.evaluate('h=>mapped.step(h,1)',hz)
            assert abs(pose['coordinates'][2]+.9)<.35,pose
            end=walk(page,hz,'s',-1,-1)
            assert abs(upper['coordinates'][1]-17.8)<.12 and abs(end['coordinates'][1])<.025,(upper,end)
            assert end['sceneChanges']==0 and end['same']>0 and end['maxJump']<.22 and end['maxRise']<.184 and not errors,(end,errors)
            print(json.dumps(dict(hz=hz,start=a,stairs=b,back=back,apron=upper,hall=side,end=end,squareStair=[lower,second,entry],coldResume=['stairs','hall','square-side landing'])),flush=True)
            page.close()
