import {app} from 'electron'
import path = require('node:path')

app.on('window-all-closed', () => app.quit())
// Laptops with two GPUs otherwise give the game the integrated one.
app.commandLine.appendSwitch('force_high_performance_gpu')

// Chromium finds only 6 MB of compiled shaders again, and the game needs about 36 MB, so every start compiled most of
// them anew. The graphics process never hears of the switch by itself. The launcher writes it in front of its command.
const program = path.basename(process.execPath), room = 'gpu-disk-cache-size-kb', size = '262144'
// Chromium takes a launcher with spaces apart.
if (process.platform === 'win32' && /^[\w.-]+$/.test(program)) try {
  // The sandbox looks for a program without a path in the working folder only.
  process.chdir(path.dirname(process.execPath))
  app.commandLine.appendSwitch(room, size)
  app.commandLine.appendSwitch('gpu-launcher', `${program} --${room}=${size}`)
  // Chromium tries again a few times. It then starts the process in its own way.
  app.on('child-process-gone', (_, {type, reason}) => {
    if (type === 'GPU' && reason === 'launch-failed') app.commandLine.removeSwitch('gpu-launcher')
  })
} catch (error) {
  console.error(error)
}

import shell = require('./shell.cjs')
shell.start().catch((error:unknown) => {
  console.error(error)
  app.exit(1)
})
