"""Walk all packed metro approaches in the street client and capture the signs."""
import gzip
import json
import subprocess
from browser import ROOT, OUT, chromium, serve

target = ROOT / ".local/entrance-qa"
subprocess.run(["node_modules/.bin/tsc", "--ignoreConfig", "--strict", "--target", "es2023",
                "--module", "nodenext", "--rootDir", ".", "--outDir", str(target),
                "browser-tooling/metro-entrances.mts"], check=True)
stations = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))["stations"]
output = OUT / "metro-entrances"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("high", "light"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script("localStorage.setItem('ratikka.v1.preferences'," +
                             "JSON.stringify({muted:true,quality:%d,season:'summer',weather:'clouds',fov:66}))"
                             % (2 if quality == "high" else 0))
        page.route("**/qa/metro-entrances.mjs", lambda route: route.fulfill(
            path=target / "browser-tooling/metro-entrances.mjs", content_type="text/javascript"))
        page.route("**/src/metro/**", lambda route: route.continue_(
            url=route.request.url.replace("/src/metro/", "/metro/")))
        page.goto(url + "/?qa")
        page.wait_for_function("window.__ratikkaSmoke", timeout=90000)
        page.add_style_tag(content="body>*:not(#world){display:none!important} #world{filter:none!important}")
        render = page.evaluate_handle("""async args=>{
            ratikka.frame=()=>{}
            await ratikka.stage.prepare({mode:'walk',key:'12-0',point:args[0][0].entrances[0],time:43200})
            const stage=ratikka.stage
            const draw=(await import('/qa/metro-entrances.mjs')).setup(stage,...args)
            return async (i,hz,view)=>{
                if(view!=='front')return draw(i,hz,view)
                // The old frontal camera indexed six normals in central pack order.
                const p=await draw(i,hz,'exit')
                const sign=stage.scene.getObjectByName(p.entrance)
                const redi=['n1110673069','n1721173720'].includes(p.entrance)
                const normal=redi ? Math.PI/2+Math.atan2(.222,.975) : sign ? -sign.rotation.y : .05
                if(redi){
                    const ground=stage.city.ground
                    const x=p.x-4*Math.sin(normal),z=p.z+4*Math.cos(normal)
                    if(sign||!ground.redi?.blocks(x,z,p.y)||!ground.surface(x,z).blocked)
                        throw Error('Duplicate sign or missing REDI collision at '+p.entrance)
                }else if(!sign && p.entrance!=='n4435014124')throw Error('Missing sign '+p.entrance)
                // Stay in front of the Kurvi B tree canopy.
                const range=p.entrance==='n12045265841'?5:8
                const {x,z}=sign?.position??p
                stage.game.start({mode:'walk',key:'12-0',time:43200,point:{
                    x:x+Math.sin(normal)*range,z:z-Math.cos(normal)*range,bearing:normal+Math.PI,pitch:.2}})
                stage.lens.reset()
                stage.frame(0,{})
                return p.entrance
            }
        }""", [stations, quality])
        for i in range(sum(len(s["entrances"]) for s in stations)):
            for view, hz in (("exit", 15), ("walk", 15), ("front", 15), ("walk", 60)):
                result = render.evaluate("(draw,args)=>draw(...args)", [i, hz, view])
                print(quality, i, hz, view, result, flush=True)
                page.locator("#world").screenshot(path=output / f"{i}_{quality}_{view}_{hz}.png")
                assert not errors, errors
        page.close()
