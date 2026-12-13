// Three beeps for a reminder, a longer run when seats are held.
const beeps = location.search === '?long' ? 14 : 3;
const audio = new AudioContext();
for (let i = 0; i < beeps; i++) {
  const at = audio.currentTime + i * 0.45;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = i % 2 ? 1175 : 880;
  volume.gain.setValueAtTime(0.0001, at);
  volume.gain.exponentialRampToValueAtTime(0.4, at + 0.03);
  volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
  tone.connect(volume).connect(audio.destination);
  tone.start(at);
  tone.stop(at + 0.4);
}
setTimeout(() => chrome.runtime.sendMessage({ type: 'soundDone' }), beeps * 450 + 300);
