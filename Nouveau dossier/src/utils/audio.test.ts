import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWaveformPeaks,
  concatenatePcmWithSilence,
  encodePcmToWav,
  extractPcmFromAudioBytes,
  formatDuration,
  mixSyntheticAmbience,
  normalizePcm,
} from './audio';

test('encodePcmToWav creates a valid 44-byte RIFF/WAVE header and roundtrips PCM', () => {
  const samples = new Int16Array([0, 12000, -12000, 32767, -32768]);
  const wav = encodePcmToWav(samples, 24000);
  assert.equal(wav.length, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');

  const extracted = extractPcmFromAudioBytes(wav);
  assert.equal(extracted.sampleRate, 24000);
  assert.deepEqual(Array.from(extracted.pcm), Array.from(samples));
});

test('extractPcmFromAudioBytes handles raw headerless PCM L16 bytes', () => {
  const raw = new Uint8Array([0x00, 0x01, 0xff, 0x7f]);
  const { pcm, sampleRate } = extractPcmFromAudioBytes(raw, 24000);
  assert.equal(sampleRate, 24000);
  assert.equal(pcm.length, 2);
  assert.equal(pcm[0], 256);
  assert.equal(pcm[1], 32767);
});

test('concatenatePcmWithSilence inserts exact silence gap samples between chunks', () => {
  const c1 = new Int16Array([100, 200]);
  const c2 = new Int16Array([300, 400]);
  const joined = concatenatePcmWithSilence([c1, c2], 500, 24000);
  // 500ms at 24kHz = 12000 samples
  assert.equal(joined.length, 2 + 12000 + 2);
  assert.equal(joined[0], 100);
  assert.equal(joined[2], 0);
  assert.equal(joined[12002], 300);
});

test('normalizePcm scales quiet signal without clipping', () => {
  const quiet = new Int16Array([1000, -1000, 500]);
  const norm = normalizePcm(quiet, 0.9);
  assert.ok(norm[0] > quiet[0]);
  assert.ok(norm[0] <= 32767);
  assert.equal(norm[1], -norm[0]);
});

test('mixSyntheticAmbience preserves length and adds subtle background energy', () => {
  const silent = new Int16Array(2000);
  const cafe = mixSyntheticAmbience(silent, 'cafe', 24000);
  assert.equal(cafe.length, silent.length);
  const hasNonZero = cafe.some((v) => v !== 0);
  assert.equal(hasNonZero, true);
});

test('computeWaveformPeaks and formatDuration return expected bounds', () => {
  const signal = new Int16Array(1000).fill(16000);
  const peaks = computeWaveformPeaks(signal, 20);
  assert.equal(peaks.length, 20);
  assert.ok(peaks.every((p) => p >= 0.08 && p <= 1));
  assert.equal(formatDuration(125), '2:05');
});
