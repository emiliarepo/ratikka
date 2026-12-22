import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'

test('texture decoder keeps the CommonJS stdin/stdout contract and cleans up', t=>{
  const dir=mkdtempSync(join(tmpdir(),'ratikka-basis-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const moduleFile=join(dir,'basis.cjs')
  writeFileSync(moduleFile,`
    const assert=require('node:assert/strict')
    let initialized=false
    module.exports=async()=>({
      initializeBasis(){initialized=true},
      KTX2File:class {
        constructor(input){assert(initialized);this.input=input}
        isValid(){return this.input[0]===1}
        startTranscoding(){return true}
        getImageTranscodedSizeInBytes(...args){assert.deepEqual(args,[0,0,0,13]);return 4}
        transcodeImage(out,...args){assert.deepEqual(args,[0,0,0,13,0,-1,-1]);out.set([19,48,87,255]);return true}
        close(){process.stderr.write('closed\\n')}
        delete(){process.stderr.write('deleted\\n')}
      }
    })
  `)
  const shell=fileURLToPath(new URL('../compiler/sources/textured/decode.cjs',import.meta.url))
  const decode=(byte: number)=>spawnSync(process.execPath,[shell,moduleFile],{input:Buffer.of(byte)})
  const good=decode(1)
  assert.equal(good.status,0)
  assert.deepEqual(good.stdout,Buffer.of(19,48,87,255))
  assert.equal(good.stderr.toString(),'closed\ndeleted\n')
  const bad=decode(0)
  assert.notEqual(bad.status,0)
  assert.equal(bad.stdout.length,0)
  assert.match(bad.stderr.toString(),/^closed\ndeleted\n/)
  assert.match(bad.stderr.toString(),/Error: Invalid KTX2/)
})
