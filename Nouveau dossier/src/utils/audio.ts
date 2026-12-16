import type { AmbienceMode } from '../types/voisax';

export const DEFAULT_SAMPLE_RATE = 24000;

export function decodeBase64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeBytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Extracts Int16 mono PCM samples from either a RIFF/WAV byte buffer or raw 16-bit LE PCM.
 */
export function extractPcmFromAudioBytes(
  bytes: Uint8Array,
  fallbackSampleRate = DEFAULT_SAMPLE_RATE
): { pcm: Int16Array; sampleRate: number } {
  const isRiff =
    bytes.length >= 44 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45; // E

  if (!isRiff) {
    const evenLen = bytes.length - (bytes.length % 2);
    const view = new DataView(bytes.buffer, bytes.byteOffset, evenLen);
    const pcm = new Int16Array(evenLen / 2);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = view.getInt16(i * 2, true);
    }
    return { pcm, sampleRate: fallbackSampleRate };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sampleRate = view.getUint32(24, true) || fallbackSampleRate;
  let offset = 12;
  let dataOffset = 44;
  let dataSize = bytes.length - 44;

  while (offset + 8 <= bytes.length) {
    const chunkId =
      String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkId === 'fmt ' && offset + 16 <= bytes.length) {
      sampleRate = view.getUint32(offset + 12, true) || fallbackSampleRate;
    }
    if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, bytes.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const evenSize = dataSize - (dataSize % 2);
  const pcm = new Int16Array(evenSize / 2);
  for (let i = 0; i < pcm.length; i++) {
    pcm[i] = view.getInt16(dataOffset + i * 2, true);
  }
  return { pcm, sampleRate };
}

/**
 * Encodes Int16 mono PCM into a standard 44-byte RIFF WAV file.
 */
export function encodePcmToWav(pcm: Int16Array, sampleRate = DEFAULT_SAMPLE_RATE): Uint8Array {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcm.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < pcm.length; i++) {
    view.setInt16(44 + i * 2, pcm[i], true);
  }

  return new Uint8Array(buffer);
}

export function concatenatePcmWithSilence(
  chunks: Int16Array[],
  gapMs: number,
  sampleRate = DEFAULT_SAMPLE_RATE
): Int16Array {
  if (chunks.length === 0) return new Int16Array(0);
  if (chunks.length === 1) return new Int16Array(chunks[0]);

  const silenceSamples = Math.max(0, Math.round((gapMs / 1000) * sampleRate));
  const totalSamples =
    chunks.reduce((acc, c) => acc + c.length, 0) + silenceSamples * (chunks.length - 1);
  const output = new Int16Array(totalSamples);

  let cursor = 0;
  for (let i = 0; i < chunks.length; i++) {
    output.set(chunks[i], cursor);
    cursor += chunks[i].length;
    if (i < chunks.length - 1) {
      cursor += silenceSamples;
    }
  }
  return output;
}

export function normalizePcm(pcm: Int16Array, targetPeak = 0.9): Int16Array {
  if (pcm.length === 0) return pcm;
  let maxAbs = 0;
  for (let i = 0; i < pcm.length; i++) {
    const abs = Math.abs(pcm[i]);
    if (abs > maxAbs) maxAbs = abs;
  }
  if (maxAbs === 0) return new Int16Array(pcm);

  const desiredMax = 32767 * Math.min(0.98, Math.max(0.2, targetPeak));
  const gain = desiredMax / maxAbs;
  // Don't overly amplify pure silence/noise floors
  const clampedGain = Math.min(gain, 4.0);
  const out = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    const scaled = Math.round(pcm[i] * clampedGain);
    out[i] = Math.max(-32768, Math.min(32767, scaled));
  }
  return out;
}

/**
 * Generates deterministic subtle synthetic background ambience (cafe, street, room)
 * using filtered deterministic PRNG noise without requiring external audio assets.
 */
export function mixSyntheticAmbience(
  pcm: Int16Array,
  ambience: AmbienceMode,
  sampleRate = DEFAULT_SAMPLE_RATE
): Int16Array {
  if (ambience === 'none' || pcm.length === 0) {
    return new Int16Array(pcm);
  }

  const out = new Int16Array(pcm.length);
  let seed = ambience === 'cafe' ? 1337 : ambience === 'street' ? 7331 : 4242;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  let lp1 = 0;
  let lp2 = 0;
  const alpha = ambience === 'room' ? 0.04 : ambience === 'street' ? 0.08 : 0.14;
  const level = ambience === 'room' ? 180 : ambience === 'cafe' ? 420 : 340;

  for (let i = 0; i < pcm.length; i++) {
    const white = nextRand();
    lp1 = lp1 + alpha * (white - lp1);
    lp2 = lp2 + (alpha * 0.5) * (lp1 - lp2);

    let env = 1;
    if (ambience === 'cafe') {
      // Gentle conversational murmur swell
      env = 0.75 + 0.25 * Math.sin((2 * Math.PI * i) / (sampleRate * 1.9));
    } else if (ambience === 'street') {
      // Slow passing breeze / distant traffic swell
      env = 0.65 + 0.35 * Math.sin((2 * Math.PI * i) / (sampleRate * 4.2));
    }

    const noiseSample = lp2 * level * env;
    const mixed = Math.round(pcm[i] + noiseSample);
    out[i] = Math.max(-32768, Math.min(32767, mixed));
  }

  return out;
}

export function computeWaveformPeaks(pcm: Int16Array, bars = 56): number[] {
  if (pcm.length === 0) return Array.from({ length: bars }, () => 0.15);
  const blockSize = Math.max(1, Math.floor(pcm.length / bars));
  const peaks: number[] = [];
  for (let b = 0; b < bars; b++) {
    const start = b * blockSize;
    const end = Math.min(pcm.length, start + blockSize);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const norm = pcm[i] / 32768;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    peaks.push(Math.min(1, Math.max(0.08, Number((rms * 2.6).toFixed(3)))));
  }
  return peaks;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface LameGlobal {
  Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => {
    encodeBuffer: (samples: Int16Array) => Int8Array;
    flush: () => Int8Array;
  };
}

let lameLoaderPromise: Promise<LameGlobal> | null = null;

async function getLameEncoder(): Promise<LameGlobal> {
  const win = typeof window !== 'undefined' ? (window as unknown as { lamejs?: LameGlobal }) : null;
  if (win?.lamejs) return win.lamejs;

  if (!lameLoaderPromise && typeof document !== 'undefined') {
    lameLoaderPromise = new Promise<LameGlobal>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/lame.min.js';
      script.async = true;
      script.onload = () => {
        const loaded = (window as unknown as { lamejs?: LameGlobal }).lamejs;
        if (loaded) resolve(loaded);
        else reject(new Error('lamejs failed to attach to window'));
      };
      script.onerror = () => reject(new Error('Failed to load MP3 encoder script'));
      document.head.appendChild(script);
    });
  }

  if (lameLoaderPromise) {
    return lameLoaderPromise;
  }

  throw new Error('MP3 encoding requires browser script environment');
}

export async function encodePcmToMp3(
  pcm: Int16Array,
  sampleRate = DEFAULT_SAMPLE_RATE,
  kbps = 128
): Promise<Uint8Array> {
  const lame = await getLameEncoder();
  const encoder = new lame.Mp3Encoder(1, sampleRate, kbps);
  const blockSize = 1152;
  const mp3Parts: Uint8Array[] = [];

  for (let i = 0; i < pcm.length; i += blockSize) {
    const slice = pcm.subarray(i, i + blockSize);
    const mp3buf = encoder.encodeBuffer(slice);
    if (mp3buf.length > 0) {
      mp3Parts.push(new Uint8Array(mp3buf.buffer, mp3buf.byteOffset, mp3buf.byteLength));
    }
  }
  const tail = encoder.flush();
  if (tail.length > 0) {
    mp3Parts.push(new Uint8Array(tail.buffer, tail.byteOffset, tail.byteLength));
  }

  const totalLen = mp3Parts.reduce((acc, part) => acc + part.length, 0);
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of mp3Parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
