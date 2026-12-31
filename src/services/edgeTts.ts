import { Capacitor, registerPlugin } from '@capacitor/core';
import { apiUrl } from './storage';

export interface EdgeVoiceOption {
  id: string;
  label: string;
  region: 'US' | 'UK' | 'AU';
  trait: string;
}

export const DEFAULT_EDGE_VOICE = 'en-US-AndrewNeural';
const VOICE_STORAGE_KEY = 'dbr_edge_voice_v1';

export const EDGE_VOICES: EdgeVoiceOption[] = [
  { id: 'en-US-AndrewNeural', label: 'Andrew (US)', region: 'US', trait: 'Warm, rich narrator' },
  { id: 'en-US-AvaNeural', label: 'Ava (US)', region: 'US', trait: 'Expressive, clear' },
  { id: 'en-US-BrianNeural', label: 'Brian (US)', region: 'US', trait: 'Smooth storytelling' },
  { id: 'en-US-EmmaNeural', label: 'Emma (US)', region: 'US', trait: 'Friendly, crisp' },
  { id: 'en-US-GuyNeural', label: 'Guy (US)', region: 'US', trait: 'Classic deep narrator' },
  { id: 'en-US-JennyNeural', label: 'Jenny (US)', region: 'US', trait: 'Warm, conversational' },
  { id: 'en-US-ChristopherNeural', label: 'Christopher (US)', region: 'US', trait: 'Authoritative, steady' },
  { id: 'en-US-EricNeural', label: 'Eric (US)', region: 'US', trait: 'Calm, measured' },
  { id: 'en-US-SteffanNeural', label: 'Steffan (US)', region: 'US', trait: 'Mature, steady' },
  { id: 'en-US-AriaNeural', label: 'Aria (US)', region: 'US', trait: 'Crisp, confident' },
  { id: 'en-GB-RyanNeural', label: 'Ryan (UK)', region: 'UK', trait: 'Polished British' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (UK)', region: 'UK', trait: 'Clear British' },
  { id: 'en-GB-LibbyNeural', label: 'Libby (UK)', region: 'UK', trait: 'Friendly British' },
  { id: 'en-GB-ThomasNeural', label: 'Thomas (UK)', region: 'UK', trait: 'Soft, gentle British' },
  { id: 'en-AU-WilliamNeural', label: 'William (AU)', region: 'AU', trait: 'Relaxed, engaging' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha (AU)', region: 'AU', trait: 'Smooth, expressive' },
];

interface EdgeTtsNativePlugin {
  synthesize(options: {
    url: string;
    origin: string;
    userAgent: string;
    configMessage: string;
    ssmlMessage: string;
  }): Promise<{ audioBase64: string }>;
}

const EdgeTtsNative = registerPlugin<EdgeTtsNativePlugin>('EdgeTts');

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const WSS_URL = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1';
const EDGE_ORIGIN = 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold';
const EDGE_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0';

// Sec-MS-GEC v2 checksum constants (matches msedge-tts@2.1.1)
const EDGE_COPYRIGHT = 'Copyright (C) Microsoft Corporation. All rights reserved.';
const SWAP_FIRST_WORD = { swappedWord: 0xef0569fb, swappedSum: 0x76f50f34, swappedProduct: 0xc3efea97 };
const SWAP_SECOND_WORD = { swappedWord: 0xc31713db, swappedSum: 0x1881ce3c, swappedProduct: 0x35bd1ec9 };
const MIX_FIRST_WORD = [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83];
const MIX_SECOND_WORD = [0xa27416f5, 0xd38396ff, 0x7c932b89, 0xbfa49f69];

const MAX_BLOB_CACHE = 45;
const blobUrlCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

export function getSavedEdgeVoice(): string {
  try {
    const saved = localStorage.getItem(VOICE_STORAGE_KEY);
    if (saved && EDGE_VOICES.some((v) => v.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_EDGE_VOICE;
}

export function setSavedEdgeVoice(voiceId: string): void {
  try {
    if (EDGE_VOICES.some((v) => v.id === voiceId)) {
      localStorage.setItem(VOICE_STORAGE_KEY, voiceId);
    }
  } catch {
    // Ignore storage errors
  }
}

export function isNativeEdgeAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('EdgeTts');
  } catch {
    return false;
  }
}

function normalizeVoiceId(voice?: string): string {
  const raw = String(voice || DEFAULT_EDGE_VOICE).replace('MultilingualNeural', 'Neural');
  return /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9]+Neural$/.test(raw) ? raw : DEFAULT_EDGE_VOICE;
}

function sanitizeForEdge(rawText: string): string {
  const t = String(rawText || '')
    .replace(/[\u2018\u2019\u2032\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D\u2033\u00AB\u00BB]/g, '"')
    .replace(/[\u2013\u2014\u2015\u2212]/g, ', ')
    .replace(/…/g, '. ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s.,!?;:'"-]/gu, ' ')
    .replace(/([.,!?;:'"-])\1{2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return /[\p{L}\p{N}]/u.test(t) ? t : '';
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function swapHalves(value: number): number {
  return ((value << 16) | (value >>> 16)) >>> 0;
}

function swapTerm(
  word: number,
  key: number,
  multipliers: { swappedWord: number; swappedSum: number; swappedProduct: number }
): number {
  const sum = Math.imul(word, key) + Math.imul(swapHalves(word), multipliers.swappedWord);
  const product = Math.imul(swapHalves(sum), multipliers.swappedSum) >>> 0;
  return (Math.imul(swapHalves(product), multipliers.swappedProduct) + product) >>> 0;
}

function swapAndMultiply(value: number, multipliers: number[]): number {
  let out = value;
  for (const multiplier of multipliers) {
    out = Math.imul(swapHalves(out), multiplier) >>> 0;
  }
  return out;
}

function cs64(message: Uint8Array, digest: Uint8Array): Uint8Array {
  const digestView = new DataView(digest.buffer, digest.byteOffset, digest.byteLength);
  const firstKey = (digestView.getUint32(0, true) | 1) >>> 0;
  const secondKey = (digestView.getUint32(4, true) | 1) >>> 0;
  const padded = new Uint8Array(Math.ceil(message.length / 8) * 8);
  padded.set(message);
  const words = new DataView(padded.buffer);
  let swapSum = 0;
  let lastSwap = 0;
  let mix = 0;
  let mixSum = 0;

  for (let offset = 0; offset < padded.length; offset += 8) {
    const firstWord = words.getUint32(offset, true);
    const secondWord = words.getUint32(offset + 4, true);
    const firstSwap = swapTerm(firstWord, firstKey, SWAP_FIRST_WORD);
    lastSwap = swapTerm(secondWord, secondKey, SWAP_SECOND_WORD);
    swapSum = (swapSum + firstSwap + lastSwap) >>> 0;
    mix = swapAndMultiply(Math.imul(mix + firstWord, firstKey), MIX_FIRST_WORD);
    mixSum = (mixSum + mix) >>> 0;
    mix = swapAndMultiply(Math.imul(mix + secondWord, secondKey), MIX_SECOND_WORD);
    mixSum = (mixSum + mix) >>> 0;
  }

  const checksum = new Uint8Array(8);
  const checksumView = new DataView(checksum.buffer);
  checksumView.setUint32(0, lastSwap ^ mix, true);
  checksumView.setUint32(4, swapSum ^ mixSum, true);
  return checksum;
}

function toUpperHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

async function generateSecMsGec(): Promise<string> {
  const ticks = Math.floor(Date.now() / 1000) + 11644473600;
  const rounded = ticks - (ticks % 300);
  const windowsTicks = rounded * 10000000;
  const message = new TextEncoder().encode(EDGE_COPYRIGHT + `${windowsTicks}${TRUSTED_CLIENT_TOKEN}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', message));
  return `${toUpperHex(cs64(message, digest))}-${toUpperHex(digest)}`;
}

function randomHex(bytesLen = 16): string {
  const arr = new Uint8Array(bytesLen);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function cacheBlobUrl(key: string, blob: Blob): string {
  if (blobUrlCache.has(key)) {
    const existing = blobUrlCache.get(key)!;
    blobUrlCache.delete(key);
    blobUrlCache.set(key, existing);
    return existing;
  }
  while (blobUrlCache.size >= MAX_BLOB_CACHE) {
    const oldestKey = blobUrlCache.keys().next().value;
    if (!oldestKey) break;
    const oldUrl = blobUrlCache.get(oldestKey);
    blobUrlCache.delete(oldestKey);
    if (oldUrl) {
      try {
        URL.revokeObjectURL(oldUrl);
      } catch {
        // Ignore
      }
    }
  }
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(key, url);
  return url;
}

async function synthesizeNativeBlob(cleanText: string, voice: string): Promise<Blob> {
  const langMatch = voice.match(/^[a-z]{2,}-[A-Z]{2}/);
  const voiceLocale = langMatch ? langMatch[0] : 'en-US';
  const configMessage =
    'Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n' +
    JSON.stringify({
      context: {
        synthesis: {
          audio: {
            metadataoptions: {
              sentenceBoundaryEnabled: 'false',
              wordBoundaryEnabled: 'false',
            },
            outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
          },
        },
      },
    });

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const secMsGec = await generateSecMsGec();
      const url = `${WSS_URL}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=2-143.0.3650.96&ConnectionId=${generateUUID()}`;
      const reqId = randomHex(16);
      const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${voiceLocale}"><voice name="${voice}"><prosody pitch="+0Hz" rate="+0%" volume="+0%">${escapeXml(cleanText)}</prosody></voice></speak>`;
      const ssmlMessage = `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n${ssml}`;

      const res = await EdgeTtsNative.synthesize({
        url,
        origin: EDGE_ORIGIN,
        userAgent: EDGE_UA,
        configMessage,
        ssmlMessage,
      });

      const b64 = res?.audioBase64;
      if (!b64) throw new Error('No audio data returned.');
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: 'audio/mpeg' });
    } catch (err) {
      lastErr = err;
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Microsoft Edge Neural TTS failed.');
}

async function synthesizeViaServerBlob(cleanText: string, voice: string): Promise<Blob> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(apiUrl('/api/tts/edge'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, voice }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Edge TTS server returned HTTP ${res.status}`);
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('audio')) {
      throw new Error('Edge TTS endpoint unavailable.');
    }
    const blob = await res.blob();
    if (blob.size < 128) {
      throw new Error('Edge TTS returned empty audio.');
    }
    return blob;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function synthesizeEdgeAudioUrl(
  rawText: string,
  voice: string = DEFAULT_EDGE_VOICE
): Promise<string> {
  const cleanText = sanitizeForEdge(rawText);
  if (!cleanText) {
    throw new Error('Nothing to read for this verse.');
  }
  const chosenVoice = normalizeVoiceId(voice);
  const key = `${chosenVoice}::${cleanText}`;

  const cached = blobUrlCache.get(key);
  if (cached) {
    // Refresh LRU position
    blobUrlCache.delete(key);
    blobUrlCache.set(key, cached);
    return cached;
  }

  const inflight = inFlightRequests.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = (async () => {
    try {
      const blob = isNativeEdgeAvailable()
        ? await synthesizeNativeBlob(cleanText, chosenVoice)
        : await synthesizeViaServerBlob(cleanText, chosenVoice);
      return cacheBlobUrl(key, blob);
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}

export function prefetchEdgeAudio(rawText: string, voice: string = DEFAULT_EDGE_VOICE): void {
  const cleanText = sanitizeForEdge(rawText);
  if (!cleanText) return;
  const chosenVoice = normalizeVoiceId(voice);
  const key = `${chosenVoice}::${cleanText}`;
  if (blobUrlCache.has(key) || inFlightRequests.has(key)) return;
  synthesizeEdgeAudioUrl(rawText, chosenVoice).catch(() => {
    // Silent best-effort prefetch
  });
}

export function pickBestBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;
  const enVoices = voices.filter((v) => v.lang?.toLowerCase().startsWith('en'));
  if (enVoices.length === 0) return voices[0] || null;

  const preferredPatterns = [
    /natural/i,
    /online.*neural/i,
    /aria|andrew|ava|brian|emma|guy|jenny/i,
    /samantha|daniel|karen|moira|tessa/i,
    /google us english/i,
    /microsoft/i,
  ];
  for (const pat of preferredPatterns) {
    const match = enVoices.find((v) => pat.test(v.name));
    if (match) return match;
  }
  return enVoices[0] || null;
}
