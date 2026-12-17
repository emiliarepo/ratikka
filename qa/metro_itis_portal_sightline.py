"""Measure GPU depth at the actual eastbound Itäkeskus mouth, not a proxy route.

A diagnostic marker sits immediately above each real rail sample. Physics
ray code separately verifies stock/body clearance; this check catches dry
ground or other surfaces actually drawn *across* the visible rails.
"""
from argparse import ArgumentParser
from io import BytesIO
import json
from pathlib import Path
from PIL import Image
from browser import ROOT, chromium
from metro_checkpoint import test_site
from metro_east_live import boot, freeze_motion
from metro_planner import launch_metro, select_metro

INSPECT=r"""async(target)=>{
 const {metro,stage}=ratikka,journey=metro.journey
 if(journey.mode!=='ride'||journey.direction!==0||metro.view!=='cab'||journey.train.run.trip.line!=='M2')
   throw Error('Not the exact scheduled eastbound cab')
 for(let n=0;n<210*60&&journey.train.s<target;n++)journey.advance(1/60,{})
 if(Math.abs(journey.train.s-target)>.5)throw Error('Missing native mouth view')
 metro.render(stage.display,1/60,false)
 const eye=metro.camera.position,rail=journey.route.pose(journey.train.s)
 await stage.city.prepare({x:eye.x,z:eye.z,tx:rail.tx,tz:rail.tz})
 return {s:journey.train.s,camera:eye.toArray(),
   fine:['36_-23','37_-23','37_-24'].filter(key=>stage.city.ground.tiles.get(key)?.fineTerrain)}
}"""

PUT=r"""async([hideNear,skipDepth,hideFar,forceFallback])=>{
 const {Vector3,Mesh,SphereGeometry,MeshBasicMaterial}=await import('three')
 const {stage,metro}=ratikka,view=metro.camera,route=metro.journey.route
 const marks=[[21132,'1'],[21137,'2'],[21143,'3'],[21150,'4']]
 const rows=marks.map(([s,label])=>{
   const q=route.pose(s)
   const marker=new Mesh(new SphereGeometry(.13,10,8),new MeshBasicMaterial({
     color:0xff03b6,depthTest:!skipDepth,depthWrite:false,toneMapped:false,
   }))
   marker.position.set(q.x+q.tz*.74,q.y+.12,q.z-q.tx*.74)
   marker.renderOrder=9000
   stage.scene.add(marker)
   return {s,label,marker}
 })
 window.itisDiagnosticMarkers=rows
 const raw=stage.city.layers.terrain.getObjectByName('maa 37_-23')
 if(!raw)throw Error('Missing local high-detail terrain')
 const far=stage.city.layers.terrain.getObjectByName('Maa • far'),visible=raw.visible,farVisible=far?.visible
 if(hideNear)raw.visible=false
 if(far&&hideFar)far.visible=false
 const tiles=forceFallback?['36_-23','37_-23','37_-24'].map(key=>{
   const tile=stage.city.ground.tiles.get(key),mesh=stage.city.layers.terrain.getObjectByName('maa '+key)
   if(!tile||!mesh)throw Error('Missing local tile to force low terrain fallback')
   const was=mesh.visible
   mesh.visible=false
   stage.city.terrain.mark(tile,false)
   return {tile,mesh,was}
 }):[]
 try{metro.render(stage.display,0,true)}
 finally{
   raw.visible=visible
   if(far)far.visible=farVisible
   for(const {tile,mesh,was} of tiles){mesh.visible=was;stage.city.terrain.mark(tile,true)}
 }
 return rows.map(({s,label,marker})=>{
   const p=new Vector3().copy(marker.position).project(view)
   return {s,label,px:(p.x+1)*660,py:(1-p.y)*410}
 })
}"""


def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('city',type=Path)
    parser.add_argument('--require-clear',action='store_true')
    parser.add_argument('--diagnostic-hide-near',action='store_true',help='validate the historical negative by omitting the known near layer for one frame only')
    parser.add_argument('--positive-overlay',action='store_true',help='validate the marker camera/projection without depth')
    parser.add_argument('--diagnostic-hide-far',action='store_true')
    parser.add_argument('--force-fallback',action='store_true')
    parser.add_argument('--quality',type=int,choices=[0,2],default=2)
    args=parser.parse_args()
    with test_site(ROOT/'web') as (base,mount),chromium() as c:
        mount(args.city)
        p=c.new_page(viewport=dict(width=1320,height=820),device_scale_factor=1)
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        boot(p,base)
        select_metro(p,'ride',14,0,'M2')
        launch_metro(p,'ride','M2')
        freeze_motion(p)
        for _ in range(3):
            if p.evaluate('ratikka.metro.view')=='cab':break
            p.locator('.metro-tools [data-do=camera]').click()
        view=p.evaluate(INSPECT,21067)
        assert len(view['fine'])==3,view
        marked=p.evaluate(PUT,[args.diagnostic_hide_near,args.positive_overlay,args.diagnostic_hide_far,args.force_fallback])
        image=Image.open(BytesIO(p.screenshot())).convert('RGB')
        for q in marked:
            x,y=round(q['px']),round(q['py'])
            assert 20<x<1300 and 80<y<460,('diagnostic marker off windscreen',q)
            patch=image.crop((x-9,y-9,x+10,y+10))
            colors=patch.get_flattened_data() if hasattr(patch,'get_flattened_data') else patch.getdata()
            q['visiblePixels']=sum(1 for r,g,b in colors if r-g>=80 and b-g>=55)
        if args.diagnostic_hide_near or args.positive_overlay or args.diagnostic_hide_far or args.require_clear:
            out=ROOT/'.local'/'captures'/'metro-itis-west-sightline-debug'
            out.mkdir(parents=True,exist_ok=True)
            image.save(out/('depth-cleared.png' if args.positive_overlay else 'near-and-far-hidden-markers.png' if args.diagnostic_hide_far else 'near-hidden-markers.png' if args.diagnostic_hide_near else f'{args.quality}-fallback-markers.png' if args.force_fallback else f'{args.quality}-warm-markers.png'))
        p.evaluate("""()=>{for(const r of window.itisDiagnosticMarkers){
            r.marker.removeFromParent();r.marker.geometry.dispose();r.marker.material.dispose()
        }}""")
        assert not errors,errors
        print(json.dumps(dict(camera=view['camera'],at=view['s'],fallback=args.force_fallback,quality=args.quality,railMarkers=marked)),flush=True)
        if args.require_clear:
            assert all(q['visiblePixels']>=3 for q in marked),marked
        p.close()

if __name__=='__main__':
    main()
