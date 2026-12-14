import {releases} from '../web/ui/releases.js'

console.log('# RATIKKA changelog')
for(const {version,date,notes} of releases){
  console.log(`\n## ${version} · ${date}\n`)
  for(const note of notes)console.log('- '+note)
}
