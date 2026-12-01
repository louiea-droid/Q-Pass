// Original background music for the tutorial videos, made in code (no samples, nothing to license).
// node scripts/tutorials/music.mjs <out.wav> <seconds>   |   node scripts/tutorials/music.mjs --check
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'

export const SR = 44100

const BPM = 118
const BEAT = 60 / BPM
const BAR = 4 * BEAT
const midi = (m) => 440 * 2 ** ((m - 69) / 12)
// I–V–vi–IV in C, one chord per bar: [bass root, chord tones]
const CHORDS = [
  [36, [60, 64, 67, 72]],
  [43, [59, 62, 67, 71]],
  [45, [60, 64, 69, 72]],
  [41, [60, 65, 69, 72]],
]
// Arpeggio patterns (indexes into the chord, 16 sixteenths); a new one every 8 bars so it never loops dully.
const ARPS = [
  [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 2, 3, 2],
  [0, 2, 1, 3, 0, 2, 1, 3, 3, 2, 1, 0, 1, 2, 3, 3],
  [3, 3, 2, 0, 3, 3, 2, 1, 3, 2, 3, 0, 2, 1, 2, 3],
  [0, 0, 3, 0, 2, 0, 3, 1, 0, 0, 3, 0, 2, 3, 1, 2],
]

let seed = 7
const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1
const saw = (ph) => 2 * (ph % 1) - 1

export function render(seconds) {
  const n = Math.round(seconds * SR)
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  let bassLp = 0, padLpL = 0, padLpR = 0, hatHp = 0, lastNoise = 0, clapBp = 0
  const delay = new Float32Array(Math.round(BEAT * 0.75 * SR)) // dotted-eighth echo on the lead
  let di = 0

  for (let i = 0; i < n; i++) {
    const t = i / SR
    const bar = Math.floor(t / BAR)
    const tb = t % BEAT // time since the beat
    const beatInBar = Math.floor((t % BAR) / BEAT)
    const [root, tones] = CHORDS[bar % 4]
    const breakdown = bar % 16 >= 14 // two bars without drums every 16, a lift before it comes back
    const intro = bar < 2

    // Sidechain: everything ducks under the kick, the "pumping" that makes it feel alive.
    const duck = breakdown || intro ? 1 : 1 - 0.65 * Math.exp(-tb * 9)

    // Kick: a sine that drops from 150 Hz to 45 Hz.
    let kick = 0
    if (!breakdown && !intro) {
      const f = 45 + 105 * Math.exp(-tb * 30)
      kick = Math.sin(2 * Math.PI * f * tb) * Math.exp(-tb * 7) * 0.9
    }

    // Hats on the off-beat eighths, shimmering 16ths in later sections.
    const nz = noise()
    hatHp = 0.6 * (hatHp + nz - lastNoise)
    lastNoise = nz
    const t8 = t % (BEAT / 2)
    const t16 = t % (BEAT / 4)
    let hat = 0
    if (!intro) {
      if (Math.floor(t / (BEAT / 2)) % 2 === 1) hat += hatHp * Math.exp(-t8 * 60) * 0.35
      if (bar % 16 >= 8 && !breakdown) hat += hatHp * Math.exp(-t16 * 120) * 0.12
    }

    // Clap on 2 and 4.
    let clap = 0
    if (!breakdown && !intro && beatInBar % 2 === 1) {
      clapBp += 0.35 * (nz - clapBp)
      clap = (nz - clapBp) * Math.exp(-tb * 25) * 0.45
    }

    // Bass: two detuned saws on the root, eighth-note plucks, low-passed.
    const bf = midi(root)
    const bassEnv = Math.exp(-t8 * 6)
    const bassRaw = (saw(bf * t) + saw(bf * 1.006 * t)) * 0.5
    bassLp += 0.08 * (bassRaw - bassLp)
    const bass = intro ? 0 : bassLp * bassEnv * 0.55 * duck

    // Pad: the chord on soft saws, wide in stereo.
    let pL = 0, pR = 0
    for (let k = 0; k < 3; k++) {
      const f = midi(tones[k] - 12)
      pL += saw(f * 0.997 * t)
      pR += saw(f * 1.003 * t)
    }
    padLpL += 0.03 * (pL - padLpL)
    padLpR += 0.03 * (pR - padLpR)
    const padGain = 0.11 * duck * (breakdown ? 1.4 : 1)

    // Lead: a plucky square arpeggio, pattern changes every 8 bars.
    const step16 = Math.floor((t % BAR) / (BEAT / 4))
    const pattern = ARPS[Math.floor(bar / 8) % ARPS.length]
    const lf = midi(tones[pattern[step16]] + 12)
    const sq = Math.sign(Math.sin(2 * Math.PI * lf * t)) * 0.6 + Math.sin(2 * Math.PI * lf * 2 * t) * 0.4
    const lead = bar < 1 ? 0 : sq * Math.exp(-t16 * 18) * 0.13
    const echo = delay[di]
    delay[di] = lead + echo * 0.35
    di = (di + 1) % delay.length

    const mono = kick + clap + bass
    L[i] = mono + hat * 0.8 + padLpL * padGain + lead * 0.8 + echo * 0.5
    R[i] = mono + hat * 1.0 + padLpR * padGain + lead * 0.6 + echo * 0.7
  }

  // Fade in 1 s, fade out 2 s (shorter on short clips), then a soft limiter.
  const fin = Math.min(SR, n / 4), fout = Math.min(2 * SR, n / 4)
  let peak = 0
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, i / fin, (n - 1 - i) / fout)
    L[i] = Math.tanh(L[i] * 1.2) * g
    R[i] = Math.tanh(R[i] * 1.2) * g
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
  }
  const norm = peak > 0 ? 0.9 / peak : 1
  for (let i = 0; i < n; i++) (L[i] *= norm), (R[i] *= norm)
  return { L, R }
}

function wav({ L, R }) {
  const buf = Buffer.alloc(44 + L.length * 4)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + L.length * 4, 4); buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34)
  buf.write('data', 36); buf.writeUInt32LE(L.length * 4, 40)
  for (let i = 0; i < L.length; i++) {
    buf.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4)
    buf.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4)
  }
  return buf
}

function check() {
  const { L, R } = render(4)
  assert.equal(L.length, 4 * SR, 'length')
  assert.equal(R.length, 4 * SR, 'length')
  let peak = 0
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]))
  assert.ok(peak <= 0.98, `clipping: peak ${peak}`)
  const rms = (a, b) => Math.sqrt(L.slice(a, b).reduce((s, x) => s + x * x, 0) / (b - a))
  const mid = rms(1.5 * SR, 2.5 * SR)
  assert.ok(mid > 0.05, `too quiet: ${mid}`)
  assert.ok(rms(3.5 * SR, 4 * SR) < mid / 2, 'no fade-out')
  console.log('music ok')
}

if (process.argv[2] === '--check') check()
else if (process.argv[1]?.endsWith('music.mjs') && process.argv[2]) {
  const seconds = Number(process.argv[3])
  if (!(seconds > 0)) throw new Error('Usage: node scripts/tutorials/music.mjs <out.wav> <seconds>')
  writeFileSync(process.argv[2], wav(render(seconds)))
}
