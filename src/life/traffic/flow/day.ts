// Share of the day's traffic in each hour of a working day.
const hours=[.8,.5,.4,.4,.7,2,5,7.5,7.3,5.6,5.2,5.4,5.6,5.8,6.4,7.7,8.6,7.6,5.8,4.5,3.5,2.7,2,1.3]
export const peak=Math.max(...hours)/100
export function share(clock:number){
  const h=((clock/3600)%24+24)%24,i=Math.floor(h),t=h-i
  return (hours[i]*(1-t)+hours[(i+1)%24]*t)/100
}
// Tram streets keep their full traffic from six in the morning until about half
// past six in the evening. A twelfth of it is still out at three at night.
export const awake=(clock:number)=>Math.min(1,share(clock)/.05)
