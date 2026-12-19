"""Strict reusable same-depth draw gate for ordinary Metro walks."""
import json

WORLD_DRAW = """cfg=>{
  const a=ratikka,s=a.stage,d=s.display,g=s.game
  const identities=()=>[a.stage,a.game,a.stage.scene,a.stage.city,a.stage.camera,a.game.separation,
    a.game.roads,a.stage.fleet,a.stage.life,a.stage.signals,a.stage.table,a.subway.defaultService]
  const saved=identities(),render=d.render,clear=d.clearDepth,emerge=s.emerge
  const actors=[s.fleet.group,s.life.group,s.signals.group]
  const gl=d.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  if(saved.some(x=>!x))throw Error('Missing native city runtime')
  const stats={renderer:gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),
    archive:document.querySelector('meta[name=ratikka-city]')?.content,
    phases:{},defaultClears:0,emerges:0,replaced:0,clockMismatch:0}
  let wasInside=false,reachedPlatform=false
  const phase=()=>{
    const j=a.metro?.journey
    if(!j)return wasInside?'streetReturn':'streetStart'
    wasInside=true
    const p=j.person
    if(j.station.id!==cfg.station)throw Error('Unexpected Metro origin during draw')
    if(Math.abs(p.y-cfg.level)<.15) {reachedPlatform=true;return 'platform'}
    return (reachedPlatform?'out-':'in-')+(p.y>=cfg.lowHall+.2?'upper':p.y>=cfg.lowHall-.2?'middle':'stair')
  }
  d.render=function(scene,camera){
    if(a.playing&&!a.loading&&camera.isPerspectiveCamera){
      const label=phase(),r=stats.phases[label]??={stage:0,metro:0,foreign:0,depth:0,room:0,hidden:0}
      if(scene===s.scene&&camera===s.camera){
        r.stage++
        if(d.getRenderTarget()?.depthTexture)r.depth++
        if(actors.some(x=>!x.visible))r.hidden++
        const host=scene.children.find(x=>x.name===cfg.host)
        if(host?.children.some(x=>x.userData.stationId===cfg.station))r.room++
        if(identities().some((x,i)=>x!==saved[i]))stats.replaced++
        if(a.metro&&Math.abs(g.clock-a.metro.journey.clock)>1e-6)stats.clockMismatch++
      }else if(scene===a.metro?.scene)r.metro++
      else if(scene!==s.scene&&!d.getRenderTarget())r.foreign++
    }
    return render.call(this,scene,camera)
  }
  d.clearDepth=function(...args){
    if(a.metro&&a.playing&&!d.getRenderTarget())stats.defaultClears++
    return clear.apply(this,args)
  }
  s.emerge=function(...args){stats.emerges++;return emerge.apply(this,args)}
  window.nativeStageProof=()=>({...stats,pose:streetQA.snapshot(),clock:g.clock})
}"""

def native_checkpoint(page, label):
    # Save actual draw counts at each physical waypoint. A host disconnect
    # must never turn a witnessed inward leg into a complete return receipt.
    trace=page.evaluate('window.nativeStageProof()')
    print(json.dumps(dict(nativeCheckpoint=label,stageTrace=trace)),flush=True)
    require_native_progress(trace)
    return trace


def require_native_progress(trace):
    assert not any(trace[k] for k in ('defaultClears','emerges','replaced','clockMismatch')),trace
    for label,counts in trace['phases'].items():
        assert not any(counts[k] for k in ('metro','foreign','hidden')), (label,counts)
        if label not in ('streetStart','streetReturn'):
            assert counts['room']==counts['stage'],(label,counts)


def require_native_stage(trace):
    require_native_progress(trace)
    statuses=trace['phases']
    assert {'streetStart','in-upper','in-middle','in-stair','platform','out-stair','out-middle','out-upper','streetReturn'}<=set(statuses),trace
    for label,counts in statuses.items():
        assert counts['stage']>0,(label,counts)
        if label not in ('streetStart','streetReturn'):
            assert counts['depth']>0,(label,counts)
    return trace
