"""Render line 12 and a locally packed Ring Rail slice with the shared WebGL client."""
if __package__:
    from .browser import ROOT, OUT, serve, chromium
    from .trip import choose, go
else:
    from browser import ROOT, OUT, serve, chromium
    from trip import choose, go


def controls(page):
    targets = page.evaluate("""() => {
        const s = ratikka.stage
        const cab = s.fleet.player.group.getObjectByName('Cab interior')
        return cab.parts.map(({bounds, action}) => {
            const v = bounds.min.clone().add(bounds.max).multiplyScalar(.5)
            cab.localToWorld(v).project(s.camera)
            return [action,(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2]
        })
    }""")
    for action, x, y in targets:
        page.mouse.move(x, y)
        assert page.evaluate('ratikka.stage.display.domElement.title'), action
        if action == "doors":
            for value in (1, 0):
                page.mouse.click(x, y)
                page.wait_for_function(f"ratikka.game.train.doors === {value}", timeout=10000)
    _, x, y = next(t for t in targets if t[0] == "lever")
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y-110, steps=6)
    page.wait_for_function("ratikka.game.train.speed > 1", timeout=10000)
    page.mouse.up()


def check_landings(page, key):
    platforms = page.evaluate("""() => {
        const g = ratikka.game
        return g.interior.portals(g.route,g.train).map(d => {
            const p = d.point(2.39), s = g.ground.surface(p.x,p.z,d.y+.55)
            return s.kind === 'platform' && !s.blocked && Math.abs(s.y-d.y-.55)<.08
        })
    }""")
    assert len(platforms) == 6 and all(platforms), (key, platforms)


def remaining_calls(page, key):
    count = page.evaluate("key => ratikka.game.routes[key].serviceCount", key)
    for index in range(count-1):
        boarded = page.evaluate("""async ([key, index]) => {
            const a = ratikka, g = a.game
            await a.start({key, index, mode:'walk', time:28790})
            const near = g.nearby(11), {code} = g.routes[key].stops[index]
            if (near?.key !== key || near.index !== index || !g.wait()) return false
            // The middle of a train of two units has no door. Walk up to 10 m along the edge to one.
            const start = g.walker, line = g.routes[key], at = line.nearest(start.x, start.z), middle = line.pose(at.s)
            for (let step = 1; step <= 10 && !g.boardable(); step++) for (const way of [step, -step]) {
                const to = line.pose(at.s+way), x = start.x+to.x-middle.x, z = start.z+to.z-middle.z
                const floor = g.ground.surface(x, z, start.y)
                if (floor.kind !== 'platform' || floor.blocked) continue
                g.walker = {...start, x, z, y: floor.y}
                if (g.boardable()) break
                g.walker = start
            }
            // The next train may be one of the other lines of this platform, or stand at its other edge.
            if (!g.boardable()) for (const entry of g.traffic) {
                const route = g.routes[entry.key], stop = route.stops[entry.stop]
                if (route.vehicle !== 'sm5' || route.passing || stop?.code !== code || !entry.doors) continue
                const from = g.walker, to = g.interior.landing(route, entry, g.ground, 0)
                if (!to || Math.abs(to.y-from.y) > .3 || Math.hypot(to.x-from.x, to.z-from.z) > 15) continue
                g.walker = to
                if (g.boardable()) break
                g.walker = from
            }
            return g.board() && g.mode === 'ride' && g.routes[g.key].stops[g.stop].code === code
        }""", [key, index])
        assert boarded, (key, index)
    for index in range(1, count):
        page.evaluate("""async ([key, index]) => {
            const a = ratikka, g = a.game
            const {run, offset} = g.table.next(key, 0, 28800)[0]
            await a.start({key, mode:'ride', time:run.arrive[index]+3+offset,
                rideId:run.uid, offset, index, s:g.routes[key].stops[index].s, view:'aisle'})
        }""", [key, index])
        page.wait_for_timeout(450)
        check_landings(page, key)
        assert page.evaluate("ratikka.game.alight()"), (key, index)
        page.wait_for_timeout(400)
        page.screenshot(path=OUT / "ring" / f"{key}-call{index}.jpg")
        if index < count-1:
            assert page.evaluate("ratikka.game.board()"), (key, index)


def directory(page, keys):
    other = "P-1" if "P-1" in keys else "P-0"
    page.evaluate("ratikka.open('trip','drive')")
    group = page.locator('.line-group[aria-label=Trains] .line-tile')
    assert group.all_inner_texts() == sorted({key.split('-')[0] for key in keys})
    if other == "P-0":
        for key, via in [("I-0", "Tikkurila"), ("P-0", "Myyrmäki")]:
            choose(page, key)
            assert f"Round trip by {via} and the airport" in page.inner_text('.trip-way')
    choose(page, other)
    go(page, 'drive')
    page.wait_for_function("ratikka.game.stock==='sm5' && ratikka.game.mode==='drive' && ratikka.playing")
    assert page.evaluate("ratikka.game.key") == other


def capture(page, key, mode):
    stock = page.evaluate("""async ([key, mode]) => {
        const a = window.ratikka, g = a.game
        const run = g.table.next(key, 0, 28800)[0].run
        await a.start({key, mode, time:run.start - 20, number:36})
        for (const hz of [15, 60]) {
            for (let i=0; i<5; i++) a.stage.frame(1/hz, {})
            if (!Number.isFinite(g.train.s) || g.mode !== mode) throw Error(key)
        }
        return g.stock
    }""", [key, mode])
    rail = not key.startswith("12-")
    assert stock == ("sm5" if rail else "x54"), (key, stock)
    views = ("cab", "exterior", "chase") if mode == "drive" else ("saloon", "aisle", "walk")
    for view in views:
        if view == "walk":
            if rail:
                check_landings(page, key)
            assert page.evaluate("ratikka.game.alight()"), key
        else:
            page.evaluate("""view => {
                const g = ratikka.game
                if (view === 'aisle') g.stand()
                g.view = view
            }""", view)
        page.wait_for_timeout(650)
        page.screenshot(path=OUT / "ring" / f"{key}-{view}.jpg")
    if key == "P-0" and mode == "drive":
        page.evaluate("ratikka.game.view = 'cab'")
        page.wait_for_timeout(650)
        controls(page)
    if mode == "ride":
        assert page.evaluate("ratikka.game.board()"), key
    print(key, mode, stock, flush=True)


def oulunkyla(page, key):
    # Independent OSM junctions, from the island through the underpass
    # to the tram crossing. Exercise both sides without moving the camera
    # between levels or supplying a height to the walker.
    connection = [[1142.236, -6486.419], [1185.077, -6529.693], [1190.572, -6535.763],
                  [1191.94, -6534.47], [1202.525, -6524.292], [1203.466, -6523.244],
                  [1205.307, -6525.372], [1217.421, -6537.443], [1218.813, -6539.103],
                  [1217.357, -6542.981], [1221.083, -6547.135], [1224.315, -6549.796]]
    for code, entry in [('H0727', [1227.383, -6546.652]), ('H0726', [1234.074, -6539.552])]:
        result = page.evaluate("""async ([via,code,key])=>{
            const a=ratikka,g=a.game
            await a.start({mode:'walk',key,index:ratikka.game.routes[key].stops.findIndex(s=>s.name==='Oulunkylä'),time:28800})
            const p=g.walker, start=[p.x,p.z]
            const stop=Object.values(g.routes).flatMap(r=>r.stops).find(s=>s.code===code)
            const heights=[]
            for(const [x,z] of [...via,[stop.x,stop.z],...via.reverse(),start]){
                const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.08),dx=(x-p.x)/n,dz=(z-p.z)/n
                for(let i=0;i<n;i++)if(!g.ground.move(p,dx,dz))throw Error(JSON.stringify({code,p,x,z}))
                if(Math.hypot(p.x-x,p.z-z)>.01)throw Error('Missed walkway')
                heights.push(p.y)
            }
            return [heights[0],Math.min(...heights),heights.at(-1)]
        }""", [connection + [entry], code, key])
        assert result[0] > 22 and 17 <= result[1] < 17.3 and result[2] > 22, result
        print("Oulunkylä round trip", code, result, flush=True)


def oulunkyla_lift(page, key):
    page.evaluate("async key=>await ratikka.start({mode:'walk',key,index:ratikka.game.routes[key].stops.findIndex(s=>s.name==='Oulunkylä'),time:28800})", key)

    def walk(x, z):
        return page.evaluate("""([x,z])=>{
            const g=ratikka.game,p=g.walker
            if(!g.ground.move(p,x-p.x,z-p.z))throw Error('Blocked at '+JSON.stringify({p,x,z}))
            return !!g.save()
        }""", [x, z])

    assert walk(1142.236, -6486.419)
    assert walk(1186.346, -6528.489)
    upper = page.evaluate("ratikka.game.walker.y")
    assert 22 < upper < 22.4
    for level, exit_x, exit_z in [(17.1, 1191.94, -6534.47),
                                       (upper, 1186.346, -6528.489)]:
        assert not walk(1190.615, -6533.022)
        page.wait_for_function("document.querySelector('#prompt:not([hidden])')?.textContent.includes('Ride lift')")
        page.keyboard.press('e')
        height = page.evaluate("""([x,z,upper])=>{
            const g=ratikka.game,p=g.walker
            for(let i=0;i<30;i++)g.stride(.1,{})
            if(g.save()||g.ground.move(p,x-p.x,z-p.z)||!(p.y>17.1&&p.y<upper))
                throw Error('Unsafe lift transit')
            for(let i=0;i<50;i++)g.stride(.1,{})
            return p.y
        }""", [exit_x, exit_z, upper])
        assert abs(height-level) < .02
        assert walk(exit_x, exit_z)
    assert walk(1142.236, -6486.419)
    print("Oulunkylä lift round trip", flush=True)


def tikkurila(page):
    heights = page.evaluate("""async () => {
        const a=ratikka,g=a.game,key='I-0'
        const index=g.routes[key].stops.findIndex(s=>s.name==='Tikkurila')
        await a.start({key,index,mode:'walk',time:28800})
        const p=g.walker,heights=[]
        const points=[[5473.639,-13676.166],[5479.912,-13703.454],[5481.48,-13710.276],
                      [5497.58,-13705.549],[5502.397,-13726.502],[5507.661,-13749.405],
                      [5508.02,-13750.964],[5503.829,-13751.928]]
        for(const [x,z] of [...points,...points.slice(0,-1).reverse()]){
            if(!g.ground.move(p,x-p.x,z-p.z))throw Error('Dixi path blocked '+JSON.stringify({p,x,z}))
            heights.push(p.y)
            if(x===5503.829&&g.ground.surface(x,z,p.y).id!=='w479885609')throw Error('Missing platform 6')
        }
        return heights
    }""")
    assert 20 < heights[0] < 20.6 and 20 < heights[7] < 20.6 and 20 < heights[-1] < 20.6, heights
    assert all(31 < heights[i] < 31.1 for i in [1, 2, 3, 4, 10, 11, 12, 13])
    print("Tikkurila 5–6–5 across Dixi", flush=True)


def myyrmaki(page):
    heights = page.evaluate("""async () => {
        const a=ratikka,g=a.game,key='P-0'
        const index=g.routes[key].stops.findIndex(s=>s.name==='Myyrmäki')
        await a.start({key,index,mode:'walk',time:28800})
        const p=g.walker,heights=[]
        const points=[[-5045.446,-10199.916],[-5052.377,-10199.764],[-5052.757,-10213.179],
                      [-5040.7,-10213.59],[-5028.63,-10214.006],[-5029.161,-10226.698],
                      [-5034.67,-10226.565],[-5037.688,-10258.501]]
        for(const [x,z] of [...points,...points.slice(0,-1).reverse()]){
            if(!g.ground.move(p,x-p.x,z-p.z))throw Error('Myyrmäki path blocked '+JSON.stringify({p,x,z}))
            heights.push(p.y)
            if(heights.length===8&&g.nearby(11)?.key!=='I-0')throw Error('Missing platform 2')
        }
        return heights
    }""")
    assert all(34.7 < heights[i] < 35 for i in [0, 1, 5, 6, 7, 8, 9, 13, 14]), heights
    assert all(abs(heights[i]-29.1) < .02 for i in [3, 11]), heights
    print("Myyrmäki 1–2–1 under the tracks", flush=True)


def main():
    errors = []
    with serve(ROOT / "web") as url, chromium() as browser:
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.set_default_timeout(120000)
        page.on("pageerror", errors.append)
        page.on("console", lambda m: errors.append(m.text) if "WebGL: INVALID_" in m.text else None)
        page.goto(url + "/?qa", wait_until="commit")
        page.wait_for_function("window.__ratikkaSmoke")
        directions = page.evaluate("ratikka.pages.directions.map(d => d.key)")
        keys = ["I-0", "I-1", "P-0", "P-1"] if "I-1" in directions else ["I-0", "P-0"]
        for key in ["12-0", "12-1", *keys]:
            assert key in directions, f"Missing {key}. Build the Ring Rail overlay first."
            for mode in ("drive", "ride"):
                capture(page, key, mode)
                assert not errors, errors
            if not key.startswith("12-"):
                remaining_calls(page, key)
        east = "P-1" if "P-1" in keys else "P-0"
        if page.evaluate("key=>ratikka.game.routes[key].stops.some(s=>s.name==='Oulunkylä')", east):
            oulunkyla(page, east)
            oulunkyla_lift(page, east)
        if page.evaluate("ratikka.game.routes['I-0'].stops.some(s=>s.name==='Tikkurila')"):
            tikkurila(page)
        if page.evaluate("ratikka.game.routes['P-0'].stops.some(s=>s.name==='Myyrmäki')"):
            myyrmaki(page)
        directory(page, keys)
        assert not errors, errors


if __name__ == "__main__":
    main()
