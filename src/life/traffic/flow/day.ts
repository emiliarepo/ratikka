// Estimated share of weekday volume in each hour. On weekends local trips
// build up later and spread across the afternoon instead of two commutes.
const weekday=[.8,.5,.4,.4,.7,2,5,7.5,7.3,5.6,5.2,5.4,5.6,5.8,6.4,7.7,8.6,7.6,5.8,4.5,3.5,2.7,2,1.3]
const weekend=[1.6,1.2,.9,.7,.6,.7,1.1,1.8,2.7,3.7,4.8,5.6,6.1,6.2,6,5.8,5.5,5.1,4.5,3.8,3.2,2.8,2.3,1.9]
export const peak=Math.max(...weekday)/100
function volume(hour:number){
  const h=((hour%168)+168)%168
  return (h>=120?weekend:weekday)[h%24]
}
export function share(clock:number){
  const h=clock/3600,i=Math.floor(h),t=h-i
  return (volume(i)*(1-t)+volume(i+1)*t)/100
}
// Tram streets keep their full traffic from six in the morning until about half
// past six in the evening. A twelfth of it is still out at three at night.
export const awake=(clock:number)=>Math.min(1,share(clock)/.05)
