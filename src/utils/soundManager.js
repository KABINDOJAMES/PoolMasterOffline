import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const SAMPLE_RATE = 11025;
const playerCache = {};
let audioConfigured = false;

function encodeBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    result +=
      chars[(triple >> 18) & 63] +
      chars[(triple >> 12) & 63] +
      (i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? chars[triple & 63] : '=');
  }
  return result;
}

function buildWavDataUri(durationSec, generatorFn) {
  const numSamples = Math.floor(SAMPLE_RATE * durationSec);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / SAMPLE_RATE;
    const sample = Math.max(-1, Math.min(1, generatorFn(t, durationSec)));
    view.setInt16(44 + i * 2, sample * 32767, true);
  }

  return `data:audio/wav;base64,${encodeBase64(new Uint8Array(buffer))}`;
}

const TONE_RECIPES = {
  strike: () =>
    buildWavDataUri(0.09, (t) => {
      const env = Math.exp(-t * 45);
      return env * (0.6 * Math.sin(2 * Math.PI * 220 * t) + 0.4 * Math.sin(2 * Math.PI * 520 * t));
    }),
  collide: () =>
    buildWavDataUri(0.055, (t) => {
      const env = Math.exp(-t * 70);
      return env * Math.sin(2 * Math.PI * 1180 * t);
    }),
  rail: () =>
    buildWavDataUri(0.07, (t) => {
      const env = Math.exp(-t * 50);
      return env * Math.sin(2 * Math.PI * 145 * t);
    }),
  pocket: () =>
    buildWavDataUri(0.22, (t) => {
      const env = Math.exp(-t * 14);
      const freq = 340 - t * 650;
      return env * Math.sin(2 * Math.PI * Math.max(90, freq) * t);
    }),
  foul: () =>
    buildWavDataUri(0.28, (t) => {
      const env = Math.exp(-t * 8);
      return env * 0.6 * Math.sin(2 * Math.PI * 130 * t);
    }),
  win: () =>
    buildWavDataUri(0.42, (t) => {
      const env = Math.exp(-t * 5);
      const freq = t < 0.14 ? 523.25 : t < 0.28 ? 659.25 : 783.99;
      return env * 0.55 * Math.sin(2 * Math.PI * freq * t);
    }),
};

export async function playGameSound(type, enabled = true) {
  if (!enabled || !TONE_RECIPES[type]) return;
  try {
    if (!audioConfigured) {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      });
      audioConfigured = true;
    }

    if (!playerCache[type]) {
      const uri = TONE_RECIPES[type]();
      playerCache[type] = createAudioPlayer({ uri });
    }

    const player = playerCache[type];
    await player.seekTo(0);
    player.play();
  } catch {
    // Ignore audio focus/device errors silently
  }
}