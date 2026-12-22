/** What the city has to say when a tram meets somebody on its track. */
export const asideLines=[
  'Moved to the pavement. No transfer needed.',
  'The tram has right of way. It also has the weight.',
  'You were in the timetable. Now you are beside it.',
  'The rails are taken. They have been for over a century.',
  'Standing on the track does not make the tram come sooner.',
  'A tram can’t steer. You can.',
  'Next time, try the stop. It has a roof.',
  'This spot is reserved for trams, every few minutes.',
  'The driver nodded. That was the apology.',
  'You have been rerouted by one and a half metres.',
  'Nobody saw that. Except the whole tram.',
  'Short trip. No ticket required.'
] as const

/** While a tram waits for somebody on its track. */
export const waitLines=[
  'The bell means you.',
  'The tram can wait. The timetable can’t.',
  'Everyone on board is looking at you. Politely.',
  'The driver has all day. The next driver doesn’t.',
  'This is now a stop. It is not on the map.',
  'Somebody on board has started to sigh.',
  'You are the reason on the delay notice.',
  'No hurry. The tram is only full of people.'
] as const
/** When the driver has waited long enough. */
export const helpLines=[
  'The driver helped you aside. You are welcome.',
  'You were assisted. The assistance is free of charge.',
  'Patience is a virtue. The timetable is not.',
  'The driver walked you off the track and said nothing. Helsinki style.',
  'Service resumes. You were the disruption.',
  'The driver moved you with a look.',
  'Your stop has been closed. Please use another one.',
  'You have been returned to the pavement in good condition.'
] as const

/** The same remark, when a train did it. */
export const byTrain=(line:string)=>line.replace(/\btram(s?)\b/g,'train$1')

/** Goes through all lines in a new order each time, and never says one twice in a row. */
export class Remarks<T extends string>{
  private left:T[]=[]
  private last?:T
  private quiet=-Infinity
  constructor(private readonly lines:readonly T[],private readonly gap=12,private readonly random:()=>number=Math.random){}
  /** A line, or nothing when the last one was only moments ago. */
  next(now:number){
    if(Math.abs(now-this.quiet)<this.gap)return
    this.quiet=now
    if(!this.left.length){
      this.left=[...this.lines]
      for(let i=this.left.length-1;i>0;i--){
        const j=Math.floor(this.random()*(i+1))
        ;[this.left[i],this.left[j]]=[this.left[j],this.left[i]]
      }
      if(this.left.length>1&&this.left.at(-1)===this.last)this.left.unshift(this.left.pop()!)
    }
    return this.last=this.left.pop()
  }
}
