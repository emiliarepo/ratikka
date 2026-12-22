import assert from 'node:assert/strict'
import {test, type TestContext} from 'node:test'
import {setImmediate as flush, setTimeout as wait} from 'node:timers/promises'
import {createSpeech,stopCalls} from '../web/audio/speech.js'

function setup(t: TestContext, cue = 0) {
  const requests: URL[] = []
  const calls: string[] = [], captions: (string | null)[] = []
  const index = {
    version: 1,
    stops: [{id:'H01', codes:['H01','H02'], fi:'Tori', sv:'Torget'}],
    voices: [{id:'nesting-fi', role:'nesting', subtitle:'Here!', cue}],
  }
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    requests.push(url)
    calls.push(url.pathname.split('/').at(-1)!)
    return url.pathname.endsWith('.json') ? Response.json(index) : new Response('audio')
  })
  class Node {
    target?: Node
    connect(node: Node) { this.target = node; return node }
    disconnect() { this.target = undefined }
  }
  class Source extends Node {
    onended: (() => void) | null = null
    stopped = false
    start() { played.push(this) }
    stop() { this.stopped = true }
  }
  const param = () => ({value: 0, setTargetAtTime(value: number) { this.value = value }})
  const gain = param(), pan = param(), frequency = param()
  const bus = new Node(), played: Source[] = []
  const context = {
    state:'running', currentTime: 0,
    decodeAudioData: async () => ({}),
    createBufferSource: () => new Source(),
    createGain: () => Object.assign(new Node(), {gain}),
    createStereoPanner: () => Object.assign(new Node(), {pan}),
    createBiquadFilter: () => Object.assign(new Node(), {frequency, Q:param()}),
  }
  const speech = createSpeech(context as unknown as AudioContext, bus as unknown as AudioNode, line => captions.push(line))
  t.after(() => speech.dispose())
  return {speech, requests, calls, captions, played, gain, pan, frequency, bus, context}
}

test('a pedestrian crossing a performance cannot start or repeat a line', async t => {
  const {speech,played} = setup(t)
  speech.visit('nesting', 4, false, 0, false)
  await flush()
  assert.equal(played.length, 0)
  speech.visit('nesting', 4, false, 0)
  await flush()
  assert.equal(played.length, 1)
  played[0].onended?.()
  speech.visit('nesting', 4, false, 0, false)
  speech.visit('nesting', 4, false, 0)
  await flush()
  assert.equal(played.length, 1)
})

test('visits follow the listener, play once and rearm beyond earshot', async t => {
  const {speech, calls, captions, played, gain, pan, frequency} = setup(t)
  const visit = (distance: number) => speech.visit('nesting', distance, false, -1)
  visit(13)
  assert.equal(calls.length, 0)
  visit(3)
  visit(2)
  await flush()
  assert.deepEqual(calls, ['index.json','nesting-fi.mp3'])
  assert.deepEqual(captions, ['Here!'])
  const near = gain.value
  assert.equal(pan.value, -1)
  visit(10)
  const far = gain.value
  assert.ok(far < near)
  speech.visit('nesting', 10, true, 2)
  assert.ok(gain.value < far)
  assert.equal(frequency.value, 2500)
  assert.equal(pan.value, 1)
  played[0].onended!()
  visit(3)
  await flush()
  assert.deepEqual(captions, ['Here!', null])
  visit(18)
  visit(2)
  await flush()
  speech.cancelVisit()
  assert.equal(played[1].stopped, true)
})

test('stop aliases preempt a visit and bypass spatial audio', async t => {
  const {speech, calls, captions, played, bus} = setup(t)
  speech.visit('nesting', 1, false, 1)
  await flush()
  speech.sayStop('H02')
  speech.cancelVisit()
  speech.visit('nesting', 1, false, 0)
  await flush()
  assert.equal(played[0].stopped, true)
  assert.equal(played[1].target, bus)
  assert.deepEqual(calls, ['index.json','nesting-fi.mp3','H01.mp3'])
  assert.deepEqual(captions, ['Here!', null, 'Tori / Torget'])
  speech.silence()
  assert.equal(captions.at(-1), null)
})

test('obsolete decodes cannot interrupt a newer source or outlive reset', async t => {
  const {speech, context, played, captions} = setup(t)
  const complete: (() => void)[] = []
  context.decodeAudioData = () => new Promise(resolve => complete.push(() => resolve({})))
  speech.visit('nesting', 3, false, 0)
  await flush()
  speech.sayStop('H01')
  await flush()
  complete[1]()
  await flush()
  complete[0]()
  await flush()
  assert.deepEqual(captions, ['Tori / Torget'])
  speech.sayStop('H02')
  await flush()
  speech.reset()
  complete[2]()
  await flush()
  assert.equal(played.length, 1)
  assert.equal(captions.at(-1), null)
})

test('cue waits silently and pause preserves the visit until reset', async t => {
  const {speech, captions, calls} = setup(t, .08)
  const visit = () => speech.visit('nesting', 1, false, 0)
  visit()
  await flush()
  assert.equal(captions.length, 0)
  speech.silence()
  visit()
  await wait(100)
  assert.equal(captions.length, 0)
  assert.equal(calls.length, 2)
  speech.reset()
  visit()
  await wait(120)
  assert.deepEqual(captions, ['Here!'])
  speech.dispose()
  visit()
  speech.sayStop('H01')
  await flush()
  assert.equal(calls.length, 3)
})

test('missing rows, failed decodes, late loads and suspended audio stay silent', async t => {
  const {speech, context, captions, calls} = setup(t)
  speech.sayStop('unknown')
  await flush()
  assert.deepEqual(calls, ['index.json'])
  context.decodeAudioData = async () => { throw Error('bad mp3') }
  speech.sayStop('H01')
  await flush()
  let now = 0
  t.mock.method(performance, 'now', () => now)
  context.decodeAudioData = async () => { now += 3000; return {} }
  speech.sayStop('H01')
  await flush()
  context.state = 'suspended'
  speech.sayStop('H01')
  await flush()
  assert.equal(calls.length, 3)
  assert.equal(captions.length, 0)
})

test('the next passenger stop is called once a moving tram has cleared the platform',()=>{
  const stops=[{code:'a',s:0},{code:'b',s:280},{code:'c',s:480},{code:'loop',s:850}]
  for(const hz of [15,60]){
    const calls=stopCalls()
    const play:string[]=[]
    for(let i=0;i<75*hz;i++){
      const s=i*10/hz,index=stops.findIndex(p=>p.s>s+3)
      const code=calls.next('east',stops,3,index,s,10,1)
      if(code)play.push(code)
    }
    assert.deepEqual(play,['b','c'])
    assert.equal(calls.next('return',stops,3,1,1,1,1),undefined)
    assert.equal(calls.next('return',stops,3,1,20,0,1),undefined)
    assert.equal(calls.next('return',stops,3,1,20,2,-1),undefined)
    assert.equal(calls.next('return',stops,3,1,276,4,1),undefined)
    assert.equal(calls.next('return',stops,3,1,27,6,1),'b')
    assert.equal(calls.next('return',stops,3,1,22,6,1),undefined)
    calls.reset()
    assert.equal(calls.next('return',stops,3,1,22,6,1),'b')
  }
})

test('the 33 m short-hop window survives slow departures, Continue and reversing',()=>{
  const stops=[{code:'a',s:0},{code:'next',s:33},{code:'turnback',s:52}]
  const calls=stopCalls()
  assert.equal(calls.next('short',stops,2,1,8.24,.25,1),undefined)
  assert.equal(calls.next('short',stops,2,1,8.25,.24,1),undefined)
  assert.equal(calls.next('short',stops,2,1,8.25,.25,-1),undefined)
  assert.equal(calls.next('short',stops,2,1,8.25,.25,1),'next')
  assert.equal(calls.next('short',stops,2,1,17,6,1),undefined)
  calls.reset()
  assert.equal(calls.next('short',stops,2,1,21,.25,1),'next')
  calls.reset()
  assert.equal(calls.next('short',stops,2,1,21.01,6,1),undefined)
  assert.equal(calls.next('short',stops,2,2,40,6,1),undefined)
})

test('crossing into a different platform direction does not reuse the previous call state',()=>{
  const calls=stopCalls()
  const west=[{code:'h22',s:0},{code:'h23',s:90}]
  const east=[{code:'h24',s:0},{code:'h25',s:90}]
  assert.equal(calls.next('west',west,2,1,20,10,1),'h23')
  assert.equal(calls.next('west',west,2,1,20,10,1),undefined)
  assert.equal(calls.next('east',east,2,1,20,10,1),'h25')
  assert.equal(calls.next('east',east,2,1,20,10,1),undefined)
})


test('the immutable index and recordings use the same voice version; encounter URLs do not change',async t=>{
  const {speech,requests}=setup(t)
  speech.visit('nesting',1,false,0)
  await flush()
  speech.sayStop('H01')
  await flush()
  assert.equal(requests.length,3)
  assert.equal(requests[0].searchParams.get('v'),'clear-v1')
  assert.equal(requests[1].search,'')
  assert.equal(requests[2].search,requests[0].search)
})
