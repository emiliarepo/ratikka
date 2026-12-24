import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdir,mkdtemp,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,sep} from 'node:path'
import test from 'node:test'
import {pathToFileURL} from 'node:url'

const hook=new URL('../qa/waychecks/web.mjs',import.meta.url).href

test('QA loads a standalone web bundle with its vendored Three.js, scoped to that bundle',async()=>{
  const temp=await mkdtemp(join(tmpdir(),'ratikka-waycheck-'))
  try{
    const web=join(temp,'web'),near=join(temp,'web-other')
    await mkdir(web)
    await mkdir(near)
    await Promise.all([
      writeFile(join(temp,'package.json'),'{"type":"commonjs"}'),
      writeFile(join(web,'three.js'),'export const revision="vendored"'),
      writeFile(join(web,'three.tsl.js'),'export const language="tsl"'),
      writeFile(join(web,'route.js'),'import {revision} from "three"; import {language} from "three/tsl"; export const route=[revision,language,"route"].join(" ")'),
      writeFile(join(near,'caller.js'),'module.exports = () => import("three")')
    ])
    const alias=join(temp,'export')
    await symlink(web,alias,'junction')
    const code=`
      import assert from 'node:assert/strict';
      import {register} from 'node:module';
      const root=${JSON.stringify(pathToFileURL(alias+sep).href)};
      register(${JSON.stringify(hook)}, {data:{root,three:new URL('three.js',root).href}});
      assert.equal((await import(new URL('route.js',root))).route,'vendored tsl route');
      const outside=await import(${JSON.stringify(pathToFileURL(join(near,'caller.js')).href)});
      await assert.rejects(outside.default(),{code:'ERR_MODULE_NOT_FOUND'});
    `
    const run=spawnSync(process.execPath,['--input-type=module','--eval',code],{cwd:temp,encoding:'utf8'})
    assert.ifError(run.error)
    assert.equal(run.status,0,run.stderr)
  }finally{await rm(temp,{recursive:true,force:true})}
})
