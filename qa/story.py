"""What a page says about itself when a check has waited for it in vain."""
STATE = """()=>{
  const read=(where,key)=>JSON.parse(where.getItem('ratikka.v1.'+key)??'null'),app=window.ratikka??window.player
  const shown=['problem','recovery','missing','loading','load'].map(id=>document.getElementById(id)).filter(e=>e?.checkVisibility())
  return JSON.stringify({url:location.href,seconds:Math.round(performance.now()/1000),state:document.readyState,hidden:document.hidden,
    smoke:window.__ratikkaSmoke,playing:app?.playing,loading:app?.loading,frames:window.framesSeen,
    shown:shown.map(e=>e.id+': '+e.innerText.slice(0,300)),unclean:read(sessionStorage,'unclean'),
    sessions:[read(localStorage,'trace'),...read(localStorage,'trace.past')??[]].slice(0,3)},null,1)
}"""
FRAMES = """()=>{
  const seen=window.framesSeen={frames:0,seconds:0,longest:0},began=performance.now()
  let last=began
  const next=now=>{
    seen.frames++
    seen.longest=Math.max(seen.longest,Math.round(now-last)/1000)
    seen.seconds=Math.round(now-began)/1000
    last=now
    requestAnimationFrame(next)
  }
  requestAnimationFrame(next)
}"""


class Story:
    """Keeps what a page complains about, and prints it with the state of the page on request."""
    def __init__(self, page):
        self.page, self.said = page, []
        page.on('pageerror', lambda error: self.said.append(f'error: {error}'))
        page.on('console', lambda line: line.type in ('error', 'warning') and self.said.append(f'{line.type}: {line.text[:300]}'))
        page.on('crash', lambda: self.said.append('the page crashed'))
        page.on('requestfailed', self.failed)

    def failed(self, request):
        why = str(request.failure)
        # A reload cancels whatever still loads, which would push out the rest.
        if 'cancel' not in why.lower() and 'ERR_ABORTED' not in why:
            self.said.append(f'failed: {request.url} {why}')

    def count_frames(self):
        """Count the frames from now on. The longest gap and the total end at the last frame."""
        self.page.evaluate(FRAMES)

    def tell(self):
        """Never hides the failure it belongs to, so it raises nothing itself."""
        print('The last the page said:', *(self.said[-30:] or ['nothing']), sep='\n  ', flush=True)
        try:
            # Unlike evaluate, this gives up on a page that hangs. A software renderer can take seconds for a frame.
            print(self.page.wait_for_function(STATE, timeout=60000, polling=500).json_value(), flush=True)
        except Exception as error:
            print('The page does not answer:', str(error).split('\n')[0], flush=True)
