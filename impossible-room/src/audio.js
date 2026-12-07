export function makeAudio() {
  let context
  let master
  let enabled = false
  let nextAmbient = 0

  function tone(hz, at, length, volume, type = 'sine') {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    oscillator.type = type
    oscillator.frequency.value = hz
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.12, length / 4))
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length)
    oscillator.connect(envelope).connect(master)
    oscillator.start(at)
    oscillator.stop(at + length + 0.02)
  }

  return {
    async toggle() {
      const AudioContext = window.AudioContext || window.webkitAudioContext
      if (!AudioContext) return false
      if (!context) {
        context = new AudioContext()
        master = context.createGain()
        master.gain.value = 0
        master.connect(context.destination)
      }
      enabled = !enabled
      master.gain.setTargetAtTime(enabled ? 0.5 : 0, context.currentTime, 0.05)
      if (enabled) {
        await context.resume().catch(() => {})
        nextAmbient = 0
      }
      return enabled
    },
    ambient() {
      if (!enabled || document.hidden || context.currentTime < nextAmbient) return
      const start = context.currentTime
      tone(130.81, start, 5.8, 0.08)
      tone(196, start + 0.45, 5.5, 0.035)
      tone(293.66, start + 1.55, 4.4, 0.017)
      nextAmbient = start + 7.5
    },
    chime(kind) {
      if (!enabled) return
      const notes = {
        fold: [392, 523.25, 659.25],
        gallery: [440, 587.33, 783.99],
        win: [392, 523.25, 659.25, 783.99, 1046.5],
        closed: [196, 174.61],
      }[kind]
      notes.forEach((note, i) => tone(note, context.currentTime + i * 0.14, 0.8 + i * 0.09, 0.092))
    },
  }
}
