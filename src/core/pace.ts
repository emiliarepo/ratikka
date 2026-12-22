/** How smoothly the last stretch ran. A low rate with little work on the page
 * points at the graphics chip or a phone short of memory. */
export function createPace(){
  let elapsed=0,worst=0,busy=0,hardest=0,frames=0
  const reset=()=>{elapsed=worst=busy=hardest=frames=0}
  return {
    reset,
    /** Milliseconds since the previous frame, and spent on the page in this one. */
    frame(gap:number,work:number){
      frames++
      elapsed+=gap
      busy+=work
      worst=Math.max(worst,gap)
      hardest=Math.max(hardest,work)
    },
    /** One line since the last reading, or nothing if no frame was drawn. */
    read(){
      if(!elapsed)return ''
      const line=`${Math.round(frames*1000/elapsed)} fps, longest wait ${Math.round(worst)} ms, `+
        `page ${(busy/frames).toFixed(1)} ms a frame and ${Math.round(hardest)} at most`
      reset()
      return line
    },
  }
}
