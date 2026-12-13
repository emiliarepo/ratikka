async frames => {
  const {eye, T, scene, sky, display} = r
  const start = eye.position.clone(), right = new T.Vector3().setFromMatrixColumn(eye.matrixWorld,0)
  const forward = eye.getWorldDirection(new T.Vector3())
  const gl = display.getContext()
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const samples = [], pending = []
  let previous = performance.now()
  for (let i=-60;i<frames;i++) {
    await new Promise(requestAnimationFrame)
    const phase = 2*Math.PI*Math.max(0,i)/frames
    eye.position.copy(start).addScaledVector(right,.88*Math.sin(phase)).addScaledVector(forward,1-Math.cos(phase))
    const query = timer && gl.createQuery()
    if (timer) gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
    sky.reflect(eye,start.x>760 && start.x<3900,true)
    eye.updateMatrixWorld()
    display.info.reset()
    r.ctx.time=Math.max(i,0)/60
    r.draw()
    if (timer) gl.endQuery(timer.TIME_ELAPSED_EXT)
    const now = performance.now()
    const sample = [now-previous,null]
    previous = now
    samples.push(sample)
    if (timer) {
      pending.push({query,sample})
      const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT)
      while (pending.length && (disjoint || gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE))) {
        const {query,sample} = pending.shift()
        if (!disjoint) sample[1] = gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
        gl.deleteQuery(query)
      }
    }
  }
  return {samples,timer:!!timer}
}
