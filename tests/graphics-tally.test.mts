import assert from 'node:assert/strict'
import test from 'node:test'
import {browserOf} from '../web/core/browser.js'
import {tally} from '../web/render/gpu/tally.js'

test('a stretch reads as the mean of a frame, then starts over',()=>{
  const sent:unknown[][]=[],pass={} as GPURenderPassEncoder
  const queue={submit(){},writeBuffer(...how:unknown[]){sent.push(how)},writeTexture(){},copyExternalImageToTexture(){}}
  const device={queue,createCommandEncoder:()=>({beginRenderPass:()=>pass}),createRenderBundleEncoder:()=>({})} as unknown as GPUDevice
  const count=tally(device),buffer={} as GPUBuffer,how={} as GPURenderPassDescriptor
  assert.equal(count.read(),'')
  for(let i=0;i<2;i++){
    count.frame()
    const encoder=device.createCommandEncoder()
    assert.equal(encoder.beginRenderPass(how),pass)
    encoder.beginRenderPass(how)
    encoder.beginRenderPass(how)
    device.queue.submit([])
    device.queue.writeBuffer(buffer,0,new Float32Array(500))
    device.queue.writeBuffer(buffer,16,new Float32Array(500),0,250)
    device.queue.writeBuffer(buffer,0,new ArrayBuffer(8000),0,1000)
  }
  device.queue.writeTexture({} as GPUTexelCopyTextureInfo,new Uint8Array(4),{},[1])
  device.createRenderBundleEncoder({colorFormats:[]})
  assert.deepEqual(sent[1].slice(1,2).concat(sent[1].slice(3)),[16,0,250])
  assert.equal(count.read(),'each frame 1.0 encoders, 1.0 submits, 3.0 passes, 3.0 writes of 4.0 kB, 0.5 pictures sent, 0.5 bundles recorded')
  assert.equal(count.read(),'')
})

test('the log names the browser and its version',()=>{
  const webkit='AppleWebKit/605.1.15 (KHTML, like Gecko) '
  const phone='Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) '+webkit
  assert.equal(browserOf(phone+'Version/26.2 Mobile/15E148 Safari/604.1'),'Safari 26.2 on iPhone, which says iOS 18.6')
  assert.equal(browserOf(phone+'CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1'),'Chrome 143.0.7499.92 on iPhone, which says iOS 18.6')
  assert.equal(browserOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'),'Chrome 143.0.0.0 on Mac')
  assert.equal(browserOf(''),'another browser on another machine')
})
