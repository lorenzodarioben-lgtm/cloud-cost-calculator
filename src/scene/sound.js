/**
 * Optional weather sound, synthesised with Web Audio (no audio files).
 * Loaded and started only after the visitor switches it on.
 */

export function createWeatherSound() {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  const seconds = 4;
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < data.length; index += 1) {
    data[index] = Math.random() * 2 - 1;
  }

  function layer(type, frequency, q) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start(0, Math.random() * seconds);
    return { filter, gain };
  }

  const wind = layer('lowpass', 320, 0.6);
  const rain = layer('bandpass', 2600, 0.35);

  return {
    setPlaying(playing) {
      if (playing) {
        context.resume();
      }
      master.gain.setTargetAtTime(playing ? 0.8 : 0, context.currentTime, 0.25);
    },
    /** storm 0-3, rain 0-1 */
    setWeather(storm, rainfall) {
      const now = context.currentTime;
      wind.gain.gain.setTargetAtTime(0.09 + storm * 0.07, now, 0.5);
      wind.filter.frequency.setTargetAtTime(260 + storm * 170, now, 0.8);
      rain.gain.gain.setTargetAtTime(rainfall * 0.14, now, 0.4);
    },
    thunder() {
      const now = context.currentTime + 0.25 + Math.random() * 0.5;
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, now);
      filter.frequency.exponentialRampToValueAtTime(60, now + 1.6);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1.1, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.35, now + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);
      source.connect(filter).connect(gain).connect(master);
      source.start(now, Math.random());
      source.stop(now + 3.6);
    },
  };
}
