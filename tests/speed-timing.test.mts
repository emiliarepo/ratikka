import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'

const cli=fileURLToPath(new URL('../compiler/sources/speeds/timing.mjs',import.meta.url))
const web=fileURLToPath(new URL('../web/',import.meta.url))

test('speed counterfactual keeps baseline assertions and reports only mapped changes',async()=>{
  const scratch=await mkdtemp(join(tmpdir(),'ratikka-speed-'))
  try{
    const city=join(scratch,'web','city'),speeds=join(scratch,'compiler','sources','speeds')
    await mkdir(city,{recursive:true})
    await mkdir(speeds,{recursive:true})
    for(const name of ['core','travel'])await symlink(join(web,name),join(scratch,'web',name))
    const command=join(speeds,'timing.mjs')
    await copyFile(cli,command)
    const keys=['12-0','12-1']
    const length=150
    const routes=Object.fromEntries(keys.map(key=>[key,{length,lead:0,first:0,last:length,
      points:Array.from({length:151},(_,i)=>[i,0,0]),speed:new Array<number>(151).fill(40),
      stops:[{s:0,side:1},{s:length,side:1}]}]))
    const trips=[{arrivals:[60,84],departures:[60,84]},{arrivals:[120,240],departures:[120,240]}]
    const week='2026-12-14'
    await writeFile(join(city,'paths.rc'),gzipSync(JSON.stringify({routes})))
    await writeFile(join(city,'service.rc'),gzipSync(JSON.stringify({week,routes:Object.fromEntries(keys.map(key=>[key,trips]))})))

    function run(input:unknown,path=command){
      const result=spawnSync(process.execPath,[path],{input:JSON.stringify(input),encoding:'utf8'})
      assert.ifError(result.error)
      return result
    }
    const input={'12-0':[{start:0,end:length+1,peak:60,mapped:10}],'12-1':[{start:0,end:length+1,mapped:null}]}
    const result=run(input)
    assert.equal(result.status,0,result.stderr)
    assert.equal(result.stderr,'')
    assert.match(result.stdout,/(?:\n|^)\{\n  key: '12-0',\n  week: '2026-12-14',\n  trips: 2,\n  reviewedChanges: 0,/)
    assert.match(result.stdout,/allTagsLaterTrips: 2/)
    assert.match(result.stdout,/key: '12-1',[\s\S]*allTagsMaxTerminalShiftSeconds: 0,\n  allTagsLaterTrips: 0/)
    const reviewed={'12-0':[{start:0,end:length,peak:25}],'12-1':[]}
    const failure=run(reviewed)
    assert.equal(failure.status,1)
    assert.equal(failure.stdout,'')
    assert.match(failure.stderr,/AssertionError/)

    const old=process.env.RATIKKA_LEGACY_SPEED_CLI
    if(old){
      const legacy=join(speeds,'legacy.mjs')
      await copyFile(old,legacy)
      const before=run(input,legacy),failureBefore=run(reviewed,legacy)
      assert.equal(result.stdout,before.stdout)
      assert.equal(result.status,before.status)
      assert.equal(result.stderr,before.stderr)
      assert.equal(failure.stdout,failureBefore.stdout)
      assert.equal(failure.status,failureBefore.status)
      assert.match(failureBefore.stderr,/AssertionError/)
    }
  }finally{await rm(scratch,{recursive:true,force:true})}
})
