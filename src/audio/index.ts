// Audio Desa Kecil: lihat core (bus/gema/ducking), sampler (instrumen), music (skor adaptif),
// sfx (efek), ambience (suasana), director (memilih lagu dari keadaan permainan).
export { audio, tone, hiss, duck, holdDuck, setSpace, NOTE } from './core'
export { snd } from './sfx'
export { setAmbience, setAmbMix, projectorHum } from './ambience'
export { setTheme, setIntensity, currentTheme, musicKey, degree, THEME_IDS, type ThemeId } from './music'
export { audioWorld, startAudioDirector, setMusicOverride } from './director'

import { engine as _engine } from './core'
import { currentTheme as _cur } from './music'
// dev: bot pengujian bisa membaca keadaan audio
if (import.meta.env.DEV) Object.assign(window, { __audio: { engine: _engine, theme: _cur } })
