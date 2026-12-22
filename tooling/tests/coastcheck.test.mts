import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdir,mkdtemp,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'

const cli=fileURLToPath(new URL('../compiler/sources/coastcheck/joins.mjs',import.meta.url))
const web=fileURLToPath(new URL('../web/',import.meta.url))

test('coastcheck reads a standalone packed city and distinguishes connected land from its boundary',async()=>{
  const scratch=await mkdtemp(join(tmpdir(),'ratikka-coastcheck-'))
  try{
    const city=join(scratch,'city'),tiles=join(city,'tiles')
    await mkdir(tiles,{recursive:true})
    for(const dir of ['core','bridges'])await symlink(join(web,dir),join(scratch,dir))
    await writeFile(join(city,'city.json'),JSON.stringify({cells:['0_0','1_0'],sea:0,materials:['paving']}))
    await writeFile(join(city,'paths.rc'),gzipSync(JSON.stringify({bridges:[],platforms:[],routes:{}})))
    const height=Buffer.alloc(193**2*2)
    for(let i=0;i<height.length;i+=2)height.writeInt16LE(500,i)
    const fields={version:1,k:0,factor:1,h:height.toString('base64'),
      ground:Buffer.alloc(194**2).toString('base64'),
      blocked:Buffer.alloc(Math.ceil(193**2/8)).toString('base64'),buildings:[],props:[],plants:[]}
    for(const i of [0,1])await writeFile(join(tiles,i+'_0.rc'),gzipSync(JSON.stringify({...fields,i})))
    const run=(flag:string|undefined,input:string)=>{
      const result=spawnSync(process.execPath,[cli,scratch,...(flag?[flag]:[])],{input,encoding:'utf8'})
      assert.ifError(result.error)
      assert.equal(result.status,0,result.stderr)
      return result.stdout.trim()
    }
    const input=JSON.stringify({across:[[191.9,75],[192.1,75]],cut:[[383.9,75],[384.1,75]]})
    assert.deepEqual(JSON.parse(run('--walk',input)),[
      {id:'across',direction:1,x:191.9,z:75,ok:true},
      {id:'across',direction:-1,x:192.1,z:75,ok:true},
      {id:'cut',direction:1,x:384.1,z:75,ok:false,reason:'blocked water',dy:-7},
      {id:'cut',direction:-1,x:384.1,z:75,ok:false,reason:'start water'}
    ])
    assert.deepEqual(JSON.parse(run('--lines',input)),[
      {id:'across',samples:2,wet:0,blocked:0,maxDrop:0,firstWet:null,worst:null},
      {id:'cut',samples:2,wet:1,blocked:1,maxDrop:7,firstWet:[384.1,75],worst:[384.1,75]}
    ])
    assert.equal(run(undefined,''),'[]')
    assert.equal(run('--trial',''),'[]')
  }finally{await rm(scratch,{recursive:true,force:true})}
})
