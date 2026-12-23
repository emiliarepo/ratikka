/** Which of the two builds on the beta this page is. Only `scripts/beta_webgpu.py`
 * writes the tag, so a released or local page has no second build to offer. */
export type Build='usual'|'webgpu'

export function graphicsBuild():Build|undefined{
  const content=typeof document==='undefined'?undefined:
    document.querySelector?.<HTMLMetaElement>('meta[name="ratikka-graphics"]')?.content
  return content==='usual'||content==='webgpu'?content:undefined
}

/** A plain link, so it works whatever state the renderer is in. */
export const graphicsSwitch=(build=graphicsBuild())=>build===undefined?'':build==='usual'
  ?'<div class="when"><a class="tool text other-graphics" href="../webgpu/">Try the new graphics (WebGPU)</a>'+
    '<p class="hint">Still being built, so some places look plain or have wrong colours for now. Your saved journey and settings come along, and you can go back here.</p></div>'
  :'<div class="when"><a class="tool text other-graphics" href="../play/">Go back to the usual graphics</a>'+
    '<p class="hint">You are trying the new graphics (WebGPU). Some places look plain or have wrong colours for now.</p></div>'
