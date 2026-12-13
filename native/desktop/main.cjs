const {app} = require('electron')
app.on('window-all-closed', () => app.quit())
require('./shell.cjs').start().catch(error => {
  console.error(error)
  app.exit(1)
})
