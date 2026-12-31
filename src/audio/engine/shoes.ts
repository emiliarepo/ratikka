/** What a shoe has under it. */
export const soles=['leather','rubber','heel','boot','bare'] as const
export type Sole=typeof soles[number]
/** How a sole differs from a plain leather one: the thud of the heel, the knock with its pitch and how long it lasts, what it rubs, and what it crushes. */
interface Make {heel:number;knock:number;ring:number;touch:number;rub:number;crush:number}
export const makes:Record<Sole,Make>={
  leather:{heel:1,knock:1,ring:1,touch:1,rub:1,crush:1},
  // Foam lands softly and grips.
  rubber:{heel:1.05,knock:.16,ring:.62,touch:1.5,rub:1.2,crush:.8},
  // A small hard tip: hardly a thud, and a knock that one hears across the street.
  heel:{heel:.5,knock:2.6,ring:1.6,touch:.42,rub:.55,crush:.7},
  boot:{heel:1.45,knock:.5,ring:.58,touch:1.2,rub:1.05,crush:1.35},
  bare:{heel:.7,knock:.1,ring:.5,touch:2,rub:1.35,crush:.6},
}
