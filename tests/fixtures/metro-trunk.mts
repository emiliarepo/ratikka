import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {activateReleasedEast} from '../../web/stations/metro/admission/contract.js'
import {releasedMetroFiles} from '../../web/stations/metro/admission/release.js'
export async function archivedTrunk(){
  const local=process.env.METRO_LOCAL??'.local'
  const files=await releasedMetroFiles(
    '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb',
    'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7',
    async name=>Uint8Array.from(readFileSync(local+'/geometry20/'+name)).buffer)
  assert.ok(files)
  return activateReleasedEast(files)
}
