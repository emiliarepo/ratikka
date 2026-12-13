// Runs outside the shipped app. Never show, activate or focus a native window.
const {app, BrowserWindow} = require('electron')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {setTimeout: delay} = require('node:timers/promises')
process.on("uncaughtException", error => {console.error(error); app.exit(1)})
app.commandLine.appendSwitch("mute-audio")
app.setActivationPolicy('prohibited')
const {start} = require(path.join(process.argv.at(-1), 'shell.cjs'))
app.on('web-contents-created', (_, wc) => {
  wc.on('console-message', d => console.log(d.level, d.message.slice(0,350)))
})
async function run() {
  const win = await start(true)
  console.log("loaded",win.webContents.getURL())
  const wc = win.webContents
  const js = code => wc.mainFrame.executeJavaScript(code, true)
  const wait = async code => {
    for (let i=0; i<150; i++) {
      if (await js(code)) return
      await delay(120)
    }
    throw Error(code + ': ' + await js('document.body.innerText.slice(0,400)'))
  }
  const act = async name => {
    console.log(name)
    const selector = '[data-do="' + name + '"]'
    await wait(`Array.from(document.querySelectorAll('${selector}')).some(e=>e.getClientRects().length)`)
    await js(`Array.from(document.querySelectorAll('${selector}')).find(e=>e.getClientRects().length).click()`)
  }
  const ready = () => wait('window.ratikka && !ratikka.loading && getComputedStyle(document.querySelector("#load")).display==="none"')
  await ready()
  await wait('window.__ratikkaSmoke?.startsWith("PASS")')
  console.log(await js('window.__ratikkaSmoke'), app.getGPUFeatureStatus().webgl)
  assert(await js('isSecureContext && typeof require==="undefined" && typeof process==="undefined"'))
  assert(await js(`fetch('./city/paths.rc').then(async r=>!r.headers.has('content-encoding') && new Uint8Array(await r.arrayBuffer())[0]===31)`))
  for (const url of ['https://example.invalid/', 'ratikka://other/index.html', 'ratikka://app/%2e%2e/main.cjs', 'file:///']) {
    assert(await js(`fetch('${url}').then(()=>false,()=>true)`))
  }
  console.log("checking credits")
  await js('void window.open("./data.html")')
  const credits = BrowserWindow.getAllWindows().find(w=>w!==win)
  assert(credits)
  assert(await credits.webContents.executeJavaScript(`new Promise(resolve=>{
    const timer=setInterval(()=>{
      if (document.querySelector('#notice') && document.querySelector('#save')?.disabled===false) {
        clearInterval(timer)
        resolve(true)
      }
    },50)
    setTimeout(()=>resolve(false),5000)
  })`))
  credits.destroy()
  console.log('credits OK')
  for (const direction of [0,1]) {
    wc.setFrameRate(direction ? 15 : 60)
    await act('drive')
    if (direction) await act('swap')
    await act('launch')
    await ready()
    await wait('ratikka.playing && ratikka.stage.city.active.size>0')
    const report = await js(`new Promise(resolve=>requestAnimationFrame(()=>{
      const {stage:s, game:g}=ratikka, gl=s.gl
      const pixels=new Uint8Array(64*64*4)
      gl.readPixels(gl.drawingBufferWidth/2, gl.drawingBufferHeight/2,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      resolve({route:g.key,mode:g.mode,worker:!!s.city.reader.worker,tiles:s.city.active.size,
        failed:s.city.failed.size,colors:new Set(new Uint32Array(pixels.buffer)).size,
        triangles:s.display.info.render.triangles,error:gl.getError()})
    }))`)
    console.log(report)
    assert.equal(report.route, '12-'+direction)
    assert(report.worker && !report.failed && !report.error && report.mode==='drive' &&
           report.colors>5 && report.triangles>0)
    fs.writeFileSync('cab-'+direction+'.png', (await wc.capturePage()).toPNG())
    if (!direction) {
      const lock = await js(`(async()=>{
        const canvas=document.querySelector('#world')
        try {
          await canvas.requestPointerLock()
          return document.pointerLockElement===canvas
        } catch(e) {return e.message}
        finally {document.exitPointerLock()}
      })()`)
      console.log('offscreen pointer lock', lock)
      assert(lock === true || lock === 'The root document of this element is not valid for pointer lock.')
    }
    for (const modifiers of [['control'], ['meta'], []]) {
      for (const type of ['keyDown','keyUp']) wc.sendInputEvent({type,keyCode:'P',modifiers})
      await delay(150)
      assert.equal(await js('ratikka.pages.type==="pause"'), !modifiers.length)
    }
    await act('home')
    await ready()
  }
  await js('window.open("https://example.invalid/"); location.href="https://example.invalid/"')
  await delay(200)
  assert.equal(wc.getURL(), 'ratikka://app/index.html?qa')
  assert.equal(BrowserWindow.getAllWindows().length, 1)
}
run().then(()=>app.exit(0), e=>{console.error(e); app.exit(1)})
