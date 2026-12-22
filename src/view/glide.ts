/** Longest camera move for boarding, sitting down or taking the controls, in seconds. */
export const glide=.7
/** Speed a longer walk up so that it still fits. */
export const hurry=(seconds:number)=>Math.max(1,seconds/glide)
