"""Render line 12 and a locally packed Ring Rail slice with the shared WebGL client."""
from browser import ROOT, OUT, serve, chromium


def controls(page):
    targets = page.evaluate("""() => {
        const s = ratikka.stage
        return s.fleet.player.trainDesk.parts.slice(0,7).map(({mesh, action}) => {
            const v = mesh.position.clone().set(0,action==='lever'?.14:action==='reverse'?.07:.025,0)
            mesh.localToWorld(v).project(s.camera)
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
            const near = g.nearby(11)
            return near?.key === key && near.index === index &&
                g.wait() && g.board() && g.key === key && g.mode === 'ride'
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


def directory(page):
    page.evaluate("ratikka.open('drive')")
    page.locator("#route-dir").click()
    page.get_by_label("Find a line or stop").fill("Sm5")
    assert page.locator(".line-list [data-key]").count() == 4
    page.locator('[data-key="I-0"]').click()
    page.locator(".line-swap").click()
    assert page.locator("#route-dir").get_attribute("value") == "P-1"
    page.get_by_text("Start driving", exact=True).click()
    page.wait_for_function("ratikka.game.stock==='sm5' && ratikka.game.mode==='drive' && ratikka.playing")
    assert page.evaluate("ratikka.game.key") == "P-1"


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


def main():
    errors = []
    with serve(ROOT / "web") as url, chromium() as browser:
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.set_default_timeout(120000)
        page.on("pageerror", errors.append)
        page.goto(url + "/?qa", wait_until="commit")
        page.wait_for_function("window.__ratikkaSmoke")
        directions = page.evaluate("ratikka.pages.finder.directions.map(d => d.key)")
        for key in ("12-0", "12-1", "I-0", "I-1", "P-0", "P-1"):
            assert key in directions, f"Missing {key}. Build the Ring Rail overlay first."
            for mode in ("drive", "ride"):
                capture(page, key, mode)
                assert not errors, errors
            if not key.startswith("12-"):
                remaining_calls(page, key)
        directory(page)
        assert not errors, errors


if __name__ == "__main__":
    main()
