import { LITE, TOUCH } from './quality'

/** jarak (m) helai rumput terakhir; dipakai shader pudar DAN pembuangan petak, jadi keduanya selalu sama */
export const grassQuality = { far: LITE ? 20 : TOUCH ? 28 : 34 }
