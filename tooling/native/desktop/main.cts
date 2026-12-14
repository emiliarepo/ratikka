import {app} from 'electron'

app.on('window-all-closed', () => app.quit())

import shell = require('./shell.cjs')
shell.start().catch((error:unknown) => {
  console.error(error)
  app.exit(1)
})
