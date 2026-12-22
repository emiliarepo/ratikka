"""Short WebGL inspection sweeps, with line 12 track, city optics and rainlight."""
import base64
import sys
import approaches
from stage import ROOT, PAGE, INIT, chromium, serve, hardware

SETUP="""async shared=>{
 const {city,eye,display,scene,sky,routes,paths}=r
 const {createRainlight}=await import('./render/rainlight/index.js')
 const {createOptics}=await import('./render/optics/index.js')
 const fleet={player:{group:new r.T.Group(),sections:[]},visible:[]}
 const light=createRainlight(display,scene,eye,city,sky,fleet)
 // Study the same shared uniforms and projection as the terrain, without
 // requiring changes to the stage or reflection pass.
 const finishes=new Set()
 city.layers.bridges.traverse(o=>{
   if(o.material?.userData.deckFinish)finishes.add(o.material)
 })
 if(shared)for(const m of finishes){
   Object.assign(m.userData.deckFinish,sky.u)
   light.terrain(m)
 }
 const optics=createOptics(display,scene,eye,sky,city)
 optics.resize()
 r.draw=()=>{light.update(r.ctx,1,true);optics.render(r.ctx,1)}
 window.sweep=async([view,k,weather,hz,i])=>{
   const dir=k?-1:1, ds=10*i/hz
   let a,b
   if(['approach','departure','cab-in','cab-out'].includes(view)){
     const span=paths.bridges.find(b=>b.way==='w443799614')
     const s=span[(k?'r':'s')+(['approach','cab-in'].includes(view)?0:1)]+ds
     const cab=view.startsWith('cab-')
     const at=(d,h)=>{const p=routes['12-'+k].pose(s+d,cab ? .75 : 7.9);return [p.x,p.y+h,p.z]}
     a=at(-11,cab?2.45:5);b=at(2,0)
   }else if(view==='under'){
     a=[638+ds,4.6,-868];b=[678,4.5,-865]
   }else if(view.startsWith('hakan')){
     const z=(view==='hakan'?-860:k?-739:-909)+dir*ds
     const road=z=>{
       const south=z>-780
       const x=south?717+1.25*(z+737):z<-880?657+.04*(z+910):658.8+.083*(z+860)
       const h=south?6.38-.043*(z+737):5.48+.033*(z+911)
       return [x-dir*2.7,h,z]
     }
     a=road(z);b=road(z+dir*11);a[1]+=2.6
   }else{
     const s=({pitka:[818,6825],enter:[794,6805],exit:[869,6880],meri:[1772,5467],finken:[2536,4834]})[view][k]+ds
     const at=(s,l,h)=>{const p=routes['12-'+k].pose(s,l);return [p.x,p.y+h,p.z]}
     a=at(s,1.1,2.4);b=at(s+11,1.8,0)
   }
   if(!i)await capture([a,b,56,15,'summer',weather])
   else{
     eye.position.fromArray(a);eye.lookAt(...b)
     const forward=eye.getWorldDirection(new r.T.Vector3())
     r.ctx.time=80+i/hz
     sky.update(r.ctx,eye,forward);city.update(eye,forward,r.ctx);hook(r.ctx)
     sky.reflect(eye,true,true);r.draw()
   }
   return display.domElement.toDataURL().split(',')[1]
 }
}"""

def main():
    out=ROOT/sys.argv[1]
    out.mkdir(exist_ok=True,parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        p=browser.new_page(viewport={'width':960,'height':600})
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        p.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
        p.goto(url+'/kit')
        print(hardware(p),flush=True)
        p.evaluate(INIT.replace('.07,8000','.065,8000'))
        p.evaluate(approaches.EXTRA)
        p.evaluate(SETUP,'--shared' in sys.argv)
        for view in [v for v in sys.argv[2:] if v!='--shared'] or ['pitka','enter','exit','hakan','hakanend','meri','finken','under']:
            for k,weather in [(0,'clear'),(1,'rain')]:
                for hz in [15,60] if view in ('pitka','hakan','enter','exit','approach','departure','cab-in','cab-out') else [15]:
                    for i in range(5):
                        data=p.evaluate('args=>sweep(args)',[view,k,weather,hz,i])
                        if errors:
                            raise RuntimeError(errors)
                        (out/f'{view}-{k}-{weather}-{hz}-{i}.png').write_bytes(base64.b64decode(data))
                print(view,k,flush=True)

if __name__=='__main__':
    main()
