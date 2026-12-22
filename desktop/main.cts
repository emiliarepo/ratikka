import {app} from 'electron'

app.on('window-all-closed', () => app.quit())
// Laptops with two GPUs otherwise give the game the integrated one.
app.commandLine.appendSwitch('force_high_performance_gpu')

import shell = require('./shell.cjs')
shell.start().catch((error:unknown) => {
  console.error(error)
  app.exit(1)
})
