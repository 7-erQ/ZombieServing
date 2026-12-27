export function soundEffects() {
  let context, noise, main, engine, lastShot = -1
  let enabled = true

  function unlock() {
    if (!window.AudioContext || !enabled) return
    if (!context) {
      context = new AudioContext()
      main = context.createGain()
      main.gain.value = 0.43
      main.connect(context.destination)
      noise = context.createBuffer(1,context.sampleRate,context.sampleRate)
      const values = noise.getChannelData(0)
      for (let i=0;i<values.length;i++) values[i] = Math.random()*2-1
      const motor = context.createOscillator()
      motor.type = 'triangle'
      motor.frequency.value = 49
      engine = context.createGain()
      engine.gain.value = 0
      motor.connect(engine).connect(main)
      motor.start()
    }
    if (context.state === 'suspended') context.resume()
  }

  function hit(frequency, end, duration, gain, noisy = false) {
    const time = context.currentTime
    const node = noisy ? context.createBufferSource() : context.createOscillator()
    const volume = context.createGain()
    const filter = context.createBiquadFilter()
    if (noisy) node.buffer = noise
    const pitch = noisy ? filter.frequency : node.frequency
    pitch.setValueAtTime(frequency,time)
    pitch.exponentialRampToValueAtTime(end,time+duration)
    volume.gain.setValueAtTime(gain,time)
    volume.gain.exponentialRampToValueAtTime(0.0001,time+duration)
    node.connect(filter).connect(volume).connect(main)
    node.start(time)
    node.stop(time+duration)
  }
  function play(type) {
    if (!enabled || !context) return
    if (type === 'shot' && context.currentTime-lastShot > 0.05) {
      lastShot = context.currentTime
      hit(3400,310,0.17,0.52,true)
      hit(162,52,0.14,0.29)
    }
    if (type === 'arc') hit(2100,120,0.13,0.16,true)
    if (type === 'pulse' || type === 'hurt') {
      hit(106,25,0.48,0.63)
      hit(1350,82,0.33,0.64,true)
    }
    if (type === 'dash') hit(520,2400,0.25,0.33,true)
    if (type === 'select') hit(820,410,0.09,0.15)
    if (type === 'upgrade') hit(453,1260,0.24,0.25)
  }
  function motor(moving) {
    if (engine) engine.gain.setTargetAtTime(moving ? 0.105 : 0,context.currentTime,0.065)
  }
  function toggle() {
    enabled = !enabled
    unlock()
    if (main) main.gain.setTargetAtTime(enabled ? 0.43 : 0,context.currentTime,0.01)
    return enabled
  }
  return { unlock, toggle, play, motor }
}
