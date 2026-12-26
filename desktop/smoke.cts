// Runs outside the shipped app. Never show, activate or focus a native window.
import {app, BrowserWindow} from 'electron'
import assert = require('node:assert/strict')
import fs = require('node:fs')
import path = require('node:path')
import {setTimeout as delay} from 'node:timers/promises'

process.on('uncaughtException', error => {console.error(error); app.exit(1)})
app.commandLine.appendSwitch('mute-audio')
app.setActivationPolicy('prohibited')
const folder = process.argv.at(-1)
assert.ok(folder, 'Expected the packaged app directory')
const packaged:unknown = require(path.join(folder, 'shell.cjs'))
assert.ok(packaged && typeof packaged === 'object' && 'start' in packaged && typeof packaged.start === 'function')
const start:unknown = packaged.start

const errors:string[] = []
app.on('web-contents-created', (_, wc) => {
  wc.on('console-message', ({level, message}) => {
    console.log(level, message.slice(0, 350))
    if (level === 'error') errors.push(message)
  })
})

async function run() {
  assert.ok(typeof start === 'function')
  const win:unknown = await start(true)
  assert.ok(win instanceof BrowserWindow)
  const wc = win.webContents
  const js = (code:string) => wc.mainFrame.executeJavaScript(code, true)
  const wait = async (code:string, seconds = 90) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await delay(120)) if (await js(code)) return
    throw Error(code + ': ' + await js('document.body.innerText.slice(0,400)'))
  }
  const shown = (selector:string) =>
    `Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(e=>e.getClientRects().length)`
  const act = async (selector:string) => {
    console.log(selector)
    await wait('!!' + shown(selector))
    await js(shown(selector) + '.click()')
  }
  const loaded = 'getComputedStyle(document.querySelector("#load")).display==="none"'
  await wait('!!' + shown('#still'))
  await act('#menu [data-do=trip]')
  await wait('!!' + shown('#load'))
  await wait('window.__ratikkaSmoke?.startsWith("PASS")')
  console.log(await js('window.__ratikkaSmoke'), app.getGPUFeatureStatus().webgl)
  assert(await js('isSecureContext && typeof require==="undefined" && typeof process==="undefined"'))
  assert(await js(`fetch('../city/r/'+document.querySelector('meta[name=ratikka-city]').content+'/paths.rc')
    .then(async r=>r.ok && new Uint8Array(await r.arrayBuffer())[0]===31)`))

  // Both files of web/materials, unpacked by WebAssembly in a worker, all under the policy of the shell.
  await wait('JSON.parse(localStorage["ratikka.v1.trace"]).steps.some(step=>step.includes("street scans"))')
  const scans:unknown = await js('JSON.parse(localStorage["ratikka.v1.trace"]).steps.find(step=>step.includes("street scans"))')
  console.log(scans)
  assert.match(String(scans), /street scans ready(?:,|$)/)

  for (const direction of [0, 1]) {
    wc.setFrameRate(direction ? 15 : 60)
    if (direction) {
      await act('#menu [data-do=settings]')
      await act('#page [data-tab=display]')
      await wait('!!document.querySelector("#graphics")')
      await js('{const e=document.querySelector("#graphics");e.value="2";e.dispatchEvent(new Event("input",{bubbles:true}))}')
      await act('#page [data-do=close]')
      await act('#menu [data-do=trip]')
      await act('#screen [data-do=way][aria-pressed=false]')
    }
    await wait(loaded)
    await act('#screen [data-main]')
    await delay(500)
    await wait(loaded + ' && !' + shown('#menu'))
    await delay(3000)
    // A blank or single-colour frame compresses to a few kilobytes.
    const frame = (await wc.capturePage()).toPNG()
    fs.writeFileSync('cab-' + direction + '.png', frame)
    assert(frame.length > 200_000, `The cab view is ${frame.length} bytes`)
    for (const type of ['keyDown', 'keyUp'] as const) wc.sendInputEvent({type, keyCode:'P', modifiers:[]})
    await act('[data-do=home]')
    await wait(loaded + ' && !!' + shown('#menu [data-do=trip]'))
  }
  assert.deepEqual(errors, [])

  await js('void window.open("../data.html")')
  const credits = BrowserWindow.getAllWindows().find(other => other !== win)
  assert(credits)
  await delay(1500)
  assert(await credits.webContents.executeJavaScript('document.body.innerText.includes("OpenStreetMap")'))
  credits.destroy()
  for (const url of ['https://example.invalid/', 'ratikka://other/index.html', 'ratikka://app/%2e%2e/main.cjs', 'file:///'])
    assert(await js(`fetch('${url}').then(r=>!r.ok,()=>true)`), url)
  await js('window.open("https://example.invalid/"); location.href="https://example.invalid/"')
  await delay(200)
  assert.equal(wc.getURL(), 'ratikka://app/play/index.html?qa')
  assert.equal(BrowserWindow.getAllWindows().length, 1)
}
run().then(() => {console.log('Desktop smoke passed'); app.exit(0)}, error => {console.error(error); app.exit(1)})
