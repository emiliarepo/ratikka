// The menu needs this before anything else is loaded, so it stands alone.
export type SeasonOfDay='spring'|'summer'|'autumn'|'winter'

/** March is still winter in Helsinki: the trees are bare and the banks of snow are grey. */
export const seasonOfMonth=(month:number):SeasonOfDay=>month<4||month===12?'winter':month<6?'spring':month<9?'summer':'autumn'
