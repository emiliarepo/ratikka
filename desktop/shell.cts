import {app, shell, BrowserWindow, Menu, protocol, session, type WebContents} from 'electron'
import {readFile} from 'node:fs/promises'
import path = require('node:path')
import {findUpdate, type Update} from './update.cjs'

function record(value:unknown):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value)
}

const assets:unknown = require('./assets.json')
if(!record(assets)||!record(assets.files)||typeof assets.policy!=='string')
  throw Error('Invalid offline asset manifest')
const {files, policy} = assets

app.enableSandbox()
protocol.registerSchemesAsPrivileged([{
  scheme: 'ratikka', privileges: {standard: true, secure: true, supportFetchAPI: true, corsEnabled: true}
}])

const root = 'ratikka://app/'
const index = root + 'play/index.html'
const credits = root + 'data.html'
const links = ['https://github.com/emiliarepo/ratikka', 'https://tramdle.emiliarepo.dev/']
// The only outside addresses the game may ask: today's weather in Helsinki and the real trains.
const today = ['https://opendata.fmi.fi/wfs?', 'https://rata.digitraffic.fi/api/v1/live-trains/station/',
  'https://rata.digitraffic.fi/api/v2/graphql/graphql']
const types:Readonly<Record<string,string>> = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.json':'application/json', '.webp':'image/webp', '.ktx2':'image/ktx2', '.wasm':'application/wasm', '.svg':'image/svg+xml',
  '.mp3':'audio/mpeg', '.ttf':'font/ttf', '.woff2':'font/woff2', '.txt':'text/plain', '.glb':'model/gltf-binary'
}

function local(url:string) {
  return url.startsWith(root) && Object.hasOwn(files, url.slice(root.length).split('?')[0])
}

// Asked at most once per start.
let update:Promise<Update|null>|undefined
let offline = false
async function serveUpdate() {
  const found = offline ? null : await (update ??= findUpdate(app.getVersion(), process.platform + '-' + process.arch))
  return found ? Response.json(found) : new Response(null, {status:204})
}

async function serve({url, method}:{url:string;method:string}) {
  if (method === 'GET' && url === root + 'update.json') return serveUpdate()
  if (method !== 'GET' || !local(url)) return new Response(null, {status:404})
  const name = url.slice(root.length).split('?')[0]
  try {
    const data = await readFile(path.join(__dirname, 'web', name))
    return new Response(data, {headers:{
      'Content-Type': types[path.extname(name)] || 'application/octet-stream',
      'Content-Security-Policy': policy,
      'X-Content-Type-Options':'nosniff'
    }})
  } catch {
    return new Response(null, {status:404})
  }
}

export async function start(test = false) {
  offline = test
  await app.whenReady()
  Menu.setApplicationMenu(null)
  const ses = session.defaultSession
  ses.protocol.handle('ratikka', serve)
  ses.webRequest.onBeforeRequest(({url}, done) => {
    done({cancel: (test || !today.some(address => url.startsWith(address))) && !local(url) && url !== root + 'update.json' && !url.startsWith('blob:' + root) && !url.startsWith('data:')})
  })
  const permit = (wc:WebContents|null, permission:string) => (permission === 'pointerLock' || permission === 'fullscreen') && !!wc &&
    [index, index + '?qa'].includes(wc.getURL())
  ses.setPermissionCheckHandler(permit)
  ses.setPermissionRequestHandler((wc, permission, done) => done(!!permit(wc, permission)))

  function create(parent?:BrowserWindow) {
    const win = new BrowserWindow({
      parent, width:1280, height:800, show:!test, backgroundColor:'#102e32', icon:path.join(__dirname, 'icon.png'),
      webPreferences:{
        sandbox:true, contextIsolation:true, nodeIntegration:false, nodeIntegrationInWorker:false,
        webSecurity:true, devTools:test, offscreen:test, backgroundThrottling:!test
      }
    })
    const wc = win.webContents
    wc.on('will-frame-navigate', event => {
      event.preventDefault()
      // The credits window has links to the front page and the game. The game is behind it.
      if (parent && [root, root + 'play/'].includes(event.url)) win.close()
    })
    wc.on('will-redirect', event => event.preventDefault())
    wc.setWindowOpenHandler(({url}) => {
      if (!parent && !test) {
        const open = () => {shell.openExternal(url).catch(() => {})}
        if (links.includes(url)) open()
        else update?.then(found => {if (found?.url === url) open()})
      }
      if (!parent && url === credits) {
        const child = create(win)
        child.loadURL(credits).catch(() => { if (!child.isDestroyed()) child.close() })
      }
      return {action:'deny'}
    })
    wc.on('before-input-event', (event, key) => {
      if (key.type !== 'keyDown') return
      if (!parent && !key.isAutoRepeat && (key.code === 'F11' || (key.control && key.meta && key.code === 'KeyF'))) {
        event.preventDefault()
        win.setFullScreen(!win.isFullScreen())
        return
      }
      if (!(key.control || key.meta)) return
      if (key.code === 'KeyW' || (key.meta && key.code === 'KeyQ')) {
        event.preventDefault()
        if (key.code === 'KeyQ') app.quit()
        else win.close()
      }
    })
    return win
  }
  const main = create()
  await main.loadURL(index + (test ? '?qa' : ''))
  return main
}
