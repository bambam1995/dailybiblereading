package com.selahbible.tracker;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Comparator;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import okio.ByteString;

public final class EdgeTtsClient {

    public static final String DEFAULT_VOICE = "en-US-AndrewNeural";
    public static final String TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
    public static final String WSS_URL =
        "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";
    public static final String EDGE_ORIGIN =
        "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";
    public static final String EDGE_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
    private static final String SEC_MS_GEC_VERSION = "2-143.0.3650.96";

    // Sec-MS-GEC v2 checksum constants (matches msedge-tts@2.1.1 & src/services/edgeTts.ts)
    private static final String EDGE_COPYRIGHT =
        "Copyright (C) Microsoft Corporation. All rights reserved.";
    private static final int SWAP_FIRST_WORD = 0xef0569fb;
    private static final int SWAP_FIRST_SUM = 0x76f50f34;
    private static final int SWAP_FIRST_PROD = 0xc3efea97;
    private static final int SWAP_SECOND_WORD = 0xc31713db;
    private static final int SWAP_SECOND_SUM = 0x1881ce3c;
    private static final int SWAP_SECOND_PROD = 0x35bd1ec9;
    private static final int[] MIX_FIRST_WORD = { 0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83 };
    private static final int[] MIX_SECOND_WORD = { 0xa27416f5, 0xd38396ff, 0x7c932b89, 0xbfa49f69 };

    private static final byte[] AUDIO_DELIM = "Path:audio\r\n".getBytes(StandardCharsets.US_ASCII);
    private static final int MAX_CACHE_FILES = 120;
    private static final int[] RETRY_BACKOFF_MS = { 0, 450, 1100, 2200 };
    private static final long SYNTH_TIMEOUT_SEC = 25L;
    private static final int MIN_MP3_BYTES = 128;

    private static final Pattern VOICE_PATTERN =
        Pattern.compile("^[a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9]+Neural$");
    private static final Pattern LOCALE_PATTERN = Pattern.compile("^[a-z]{2,}-[A-Z]{2}");
    private static final Pattern SPEAKABLE_PATTERN = Pattern.compile("[\\p{L}\\p{N}]");
    private static final Pattern NON_SPEECH_CHARS =
        Pattern.compile("[^\\p{L}\\p{N}\\s.,!?;:'\"-]");
    private static final Pattern REPEATED_PUNCT =
        Pattern.compile("([.,!?;:'\"-])\\1{2,}");

    private static final char[] HEX_UPPER = "0123456789ABCDEF".toCharArray();
    private static final char[] HEX_LOWER = "0123456789abcdef".toCharArray();
    private static final SecureRandom RANDOM = new SecureRandom();

    // Serialize all Edge WebSocket requests so playback + prefetch never trigger concurrent throttling
    private static final Object SYNTH_LOCK = new Object();

    private static final OkHttpClient HTTP_CLIENT = new OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .callTimeout(30, TimeUnit.SECONDS)
        .pingInterval(15, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build();

    private EdgeTtsClient() {}

    public static String normalizeVoiceId(@Nullable String voice) {
        String raw = voice == null ? DEFAULT_VOICE : voice.replace("MultilingualNeural", "Neural");
        return VOICE_PATTERN.matcher(raw).matches() ? raw : DEFAULT_VOICE;
    }

    public static String sanitizeForEdge(@Nullable String rawText) {
        if (rawText == null) return "";
        String t = rawText
            .replaceAll("[\u2018\u2019\u2032\u0060\u00B4]", "'")
            .replaceAll("[\u201C\u201D\u2033\u00AB\u00BB]", "\"")
            .replaceAll("[\u2013\u2014\u2015\u2212]", ", ")
            .replace("\u2026", ". ")
            .replace("&", " and ");
        t = NON_SPEECH_CHARS.matcher(t).replaceAll(" ");
        t = REPEATED_PUNCT.matcher(t).replaceAll("$1");
        t = t.replaceAll("\\s+", " ").trim();
        return SPEAKABLE_PATTERN.matcher(t).find() ? t : "";
    }

    private static String escapeXml(String str) {
        if (str == null) return "";
        return str
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .replace("'", "&apos;");
    }

    private static int swapTerm(int word, int key, int swappedWord, int swappedSum, int swappedProduct) {
        int sum = (word * key) + (Integer.rotateLeft(word, 16) * swappedWord);
        int product = Integer.rotateLeft(sum, 16) * swappedSum;
        return (Integer.rotateLeft(product, 16) * swappedProduct) + product;
    }

    private static int swapAndMultiply(int value, int[] multipliers) {
        int out = value;
        for (int multiplier : multipliers) {
            out = Integer.rotateLeft(out, 16) * multiplier;
        }
        return out;
    }

    public static byte[] cs64(byte[] message, byte[] digest) {
        ByteBuffer digestBuf = ByteBuffer.wrap(digest).order(ByteOrder.LITTLE_ENDIAN);
        int firstKey = digestBuf.getInt(0) | 1;
        int secondKey = digestBuf.getInt(4) | 1;

        int paddedLen = ((message.length + 7) / 8) * 8;
        byte[] padded = Arrays.copyOf(message, paddedLen);
        ByteBuffer words = ByteBuffer.wrap(padded).order(ByteOrder.LITTLE_ENDIAN);

        int swapSum = 0;
        int lastSwap = 0;
        int mix = 0;
        int mixSum = 0;

        for (int offset = 0; offset < paddedLen; offset += 8) {
            int firstWord = words.getInt(offset);
            int secondWord = words.getInt(offset + 4);
            int firstSwap = swapTerm(firstWord, firstKey, SWAP_FIRST_WORD, SWAP_FIRST_SUM, SWAP_FIRST_PROD);
            lastSwap = swapTerm(secondWord, secondKey, SWAP_SECOND_WORD, SWAP_SECOND_SUM, SWAP_SECOND_PROD);
            swapSum = swapSum + firstSwap + lastSwap;
            mix = swapAndMultiply((mix + firstWord) * firstKey, MIX_FIRST_WORD);
            mixSum = mixSum + mix;
            mix = swapAndMultiply((mix + secondWord) * secondKey, MIX_SECOND_WORD);
            mixSum = mixSum + mix;
        }

        byte[] checksum = new byte[8];
        ByteBuffer checksumBuf = ByteBuffer.wrap(checksum).order(ByteOrder.LITTLE_ENDIAN);
        checksumBuf.putInt(0, lastSwap ^ mix);
        checksumBuf.putInt(4, swapSum ^ mixSum);
        return checksum;
    }

    public static String generateSecMsGec(long epochMillis) throws Exception {
        long ticks = (epochMillis / 1000L) + 11644473600L;
        long rounded = ticks - (ticks % 300L);
        long windowsTicks = rounded * 10000000L;
        byte[] message = (EDGE_COPYRIGHT + windowsTicks + TRUSTED_CLIENT_TOKEN)
            .getBytes(StandardCharsets.UTF_8);
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(message);
        return toUpperHex(cs64(message, digest)) + "-" + toUpperHex(digest);
    }

    private static String toUpperHex(byte[] bytes) {
        char[] out = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xFF;
            out[i * 2] = HEX_UPPER[v >>> 4];
            out[i * 2 + 1] = HEX_UPPER[v & 0x0F];
        }
        return new String(out);
    }

    private static String randomHex(int byteLen) {
        byte[] arr = new byte[byteLen];
        RANDOM.nextBytes(arr);
        char[] out = new char[arr.length * 2];
        for (int i = 0; i < arr.length; i++) {
            int v = arr[i] & 0xFF;
            out[i * 2] = HEX_LOWER[v >>> 4];
            out[i * 2 + 1] = HEX_LOWER[v & 0x0F];
        }
        return new String(out);
    }

    private static String sha256LowerHex(String input) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256")
            .digest(input.getBytes(StandardCharsets.UTF_8));
        char[] out = new char[digest.length * 2];
        for (int i = 0; i < digest.length; i++) {
            int v = digest[i] & 0xFF;
            out[i * 2] = HEX_LOWER[v >>> 4];
            out[i * 2 + 1] = HEX_LOWER[v & 0x0F];
        }
        return new String(out);
    }

    public static File getCacheDir(Context context) {
        File dir = new File(context.getCacheDir(), "selah_tts_cache");
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    public static File getCacheFile(Context context, String cleanText, String voice) throws Exception {
        String key = sha256LowerHex(voice + "::" + cleanText);
        return new File(getCacheDir(context), key + ".mp3");
    }

    @Nullable
    public static File getCachedFileIfExists(Context context, @Nullable String rawText, @Nullable String rawVoice) {
        try {
            String cleanText = sanitizeForEdge(rawText);
            if (cleanText.isEmpty()) return null;
            String voice = normalizeVoiceId(rawVoice);
            File cacheFile = getCacheFile(context, cleanText, voice);
            if (cacheFile.exists() && cacheFile.length() >= MIN_MP3_BYTES) {
                //noinspection ResultOfMethodCallIgnored
                cacheFile.setLastModified(System.currentTimeMillis());
                return cacheFile;
            }
        } catch (Exception ignored) {}
        return null;
    }

    public static void deleteCachedFile(Context context, @Nullable String rawText, @Nullable String rawVoice) {
        try {
            String cleanText = sanitizeForEdge(rawText);
            if (cleanText.isEmpty()) return;
            String voice = normalizeVoiceId(rawVoice);
            File file = getCacheFile(context, cleanText, voice);
            if (file.exists()) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        } catch (Exception ignored) {}
    }

    private static void pruneCacheIfNeeded(File dir) {
        try {
            File[] files = dir.listFiles((d, name) -> name.endsWith(".mp3"));
            if (files == null || files.length <= MAX_CACHE_FILES) return;
            Arrays.sort(files, Comparator.comparingLong(File::lastModified));
            int toDelete = files.length - MAX_CACHE_FILES;
            for (int i = 0; i < toDelete; i++) {
                //noinspection ResultOfMethodCallIgnored
                files[i].delete();
            }
        } catch (Exception ignored) {}
    }

    private static String buildConfigMessage() {
        return "Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n"
            + "{\"context\":{\"synthesis\":{\"audio\":{"
            + "\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"},"
            + "\"outputFormat\":\"audio-24khz-96kbitrate-mono-mp3\"}}}}";
    }

    private static String buildSsmlMessage(String cleanText, String voice) {
        Matcher m = LOCALE_PATTERN.matcher(voice);
        String voiceLocale = m.find() ? m.group(0) : "en-US";
        String reqId = randomHex(16);
        String ssml = "<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\""
            + " xmlns:mstts=\"https://www.w3.org/2001/mstts\" xml:lang=\"" + voiceLocale + "\">"
            + "<voice name=\"" + voice + "\">"
            + "<prosody pitch=\"+0Hz\" rate=\"+0%\" volume=\"+0%\">"
            + escapeXml(cleanText)
            + "</prosody></voice></speak>";
        return "X-RequestId:" + reqId + "\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n" + ssml;
    }

    /**
     * Synthesizes text to a cached MP3 file synchronously. Serialized across playback & prefetch,
     * with disk LRU caching and 4-attempt backoff retry (evicting stale sockets on retries 3-4).
     */
    public static File synthesizeToFile(
        Context context,
        String rawText,
        @Nullable String rawVoice
    ) throws Exception {
        String cleanText = sanitizeForEdge(rawText);
        if (cleanText.isEmpty()) {
            throw new IOException("Nothing to read for this passage.");
        }
        String voice = normalizeVoiceId(rawVoice);
        File cacheFile = getCacheFile(context, cleanText, voice);

        if (cacheFile.exists() && cacheFile.length() >= MIN_MP3_BYTES) {
            //noinspection ResultOfMethodCallIgnored
            cacheFile.setLastModified(System.currentTimeMillis());
            return cacheFile;
        }

        synchronized (SYNTH_LOCK) {
            // Double-check cache after acquiring lock (prefetch may have just finished this exact file)
            if (cacheFile.exists() && cacheFile.length() >= MIN_MP3_BYTES) {
                //noinspection ResultOfMethodCallIgnored
                cacheFile.setLastModified(System.currentTimeMillis());
                return cacheFile;
            }

            String configMessage = buildConfigMessage();
            Exception lastErr = null;

            for (int attempt = 0; attempt < RETRY_BACKOFF_MS.length; attempt++) {
                if (Thread.currentThread().isInterrupted()) {
                    throw new InterruptedException("TTS synthesis interrupted.");
                }
                int waitMs = RETRY_BACKOFF_MS[attempt];
                if (waitMs > 0) {
                    Thread.sleep(waitMs);
                }
                if (attempt >= 2) {
                    // Flush stale/half-open mobile sockets after Wi-Fi/cellular switches or idle sleep
                    try {
                        HTTP_CLIENT.connectionPool().evictAll();
                    } catch (Exception ignored) {}
                }

                try {
                    String secMsGec = generateSecMsGec(System.currentTimeMillis());
                    String url = WSS_URL
                        + "?TrustedClientToken=" + TRUSTED_CLIENT_TOKEN
                        + "&Sec-MS-GEC=" + secMsGec
                        + "&Sec-MS-GEC-Version=" + SEC_MS_GEC_VERSION
                        + "&ConnectionId=" + UUID.randomUUID();
                    String ssmlMessage = buildSsmlMessage(cleanText, voice);

                    byte[] mp3 = executeWebSocketLocked(url, EDGE_ORIGIN, EDGE_UA, configMessage, ssmlMessage);
                    File cacheDir = getCacheDir(context);
                    File tmpFile = new File(cacheDir, cacheFile.getName() + ".tmp");
                    try (FileOutputStream fos = new FileOutputStream(tmpFile)) {
                        fos.write(mp3);
                        fos.flush();
                    }
                    if (cacheFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        cacheFile.delete();
                    }
                    if (!tmpFile.renameTo(cacheFile)) {
                        try (FileOutputStream fos = new FileOutputStream(cacheFile)) {
                            fos.write(mp3);
                            fos.flush();
                        }
                        //noinspection ResultOfMethodCallIgnored
                        tmpFile.delete();
                    }
                    pruneCacheIfNeeded(cacheDir);
                    return cacheFile;
                } catch (Exception ex) {
                    lastErr = ex;
                }
            }

            throw lastErr != null ? lastErr : new IOException("Microsoft Edge TTS failed.");
        }
    }

    /**
     * Raw serialized WebSocket call for backward compatibility with EdgeTtsPlugin.synthesize().
     */
    public static byte[] synthesizeRaw(
        String url,
        String origin,
        String userAgent,
        String configMessage,
        String ssmlMessage
    ) throws Exception {
        synchronized (SYNTH_LOCK) {
            return executeWebSocketLocked(url, origin, userAgent, configMessage, ssmlMessage);
        }
    }

    private static byte[] executeWebSocketLocked(
        String url,
        String origin,
        String userAgent,
        String configMessage,
        String ssmlMessage
    ) throws Exception {
        Request request = new Request.Builder()
            .url(url)
            .header("Origin", origin)
            .header("User-Agent", userAgent)
            .build();

        ByteArrayOutputStream audioOut = new ByteArrayOutputStream();
        AtomicBoolean settled = new AtomicBoolean(false);
        AtomicReference<byte[]> resultRef = new AtomicReference<>();
        AtomicReference<String> errorRef = new AtomicReference<>();
        CountDownLatch latch = new CountDownLatch(1);
        final WebSocket[] wsRef = new WebSocket[1];

        wsRef[0] = HTTP_CLIENT.newWebSocket(request, new WebSocketListener() {
            @Override
            public void onOpen(@NonNull WebSocket webSocket, @NonNull Response response) {
                try {
                    webSocket.send(configMessage);
                    webSocket.send(ssmlMessage);
                } catch (Exception ex) {
                    if (settled.compareAndSet(false, true)) {
                        errorRef.set("Failed sending Edge TTS payload: " + ex.getMessage());
                        latch.countDown();
                    }
                }
            }

            @Override
            public void onMessage(@NonNull WebSocket webSocket, @NonNull String text) {
                if (text.contains("Path:turn.end")) {
                    if (settled.compareAndSet(false, true)) {
                        byte[] mp3;
                        synchronized (audioOut) {
                            mp3 = audioOut.toByteArray();
                        }
                        try {
                            webSocket.close(1000, "done");
                        } catch (Exception ignored) {}
                        if (mp3.length < MIN_MP3_BYTES) {
                            errorRef.set("Edge TTS returned empty audio.");
                        } else {
                            resultRef.set(mp3);
                        }
                        latch.countDown();
                    }
                }
            }

            @Override
            public void onMessage(@NonNull WebSocket webSocket, @NonNull ByteString bytes) {
                byte[] frame = bytes.toByteArray();
                int idx = indexOf(frame, AUDIO_DELIM);
                if (idx >= 0) {
                    int start = idx + AUDIO_DELIM.length;
                    if (start < frame.length) {
                        synchronized (audioOut) {
                            audioOut.write(frame, start, frame.length - start);
                        }
                    }
                }
            }

            @Override
            public void onClosing(@NonNull WebSocket webSocket, int code, @NonNull String reason) {
                finishOnClose("Edge TTS stream closed early (" + code + "): " + reason);
            }

            @Override
            public void onClosed(@NonNull WebSocket webSocket, int code, @NonNull String reason) {
                finishOnClose("Edge TTS connection closed before audio completed.");
            }

            private void finishOnClose(String fallbackError) {
                if (settled.compareAndSet(false, true)) {
                    byte[] mp3;
                    synchronized (audioOut) {
                        mp3 = audioOut.toByteArray();
                    }
                    if (mp3.length >= MIN_MP3_BYTES) {
                        resultRef.set(mp3);
                    } else {
                        errorRef.set(fallbackError);
                    }
                    latch.countDown();
                }
            }

            @Override
            public void onFailure(@NonNull WebSocket webSocket, @NonNull Throwable t, @Nullable Response response) {
                if (settled.compareAndSet(false, true)) {
                    String msg = t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName();
                    errorRef.set("Edge TTS network error: " + msg);
                    latch.countDown();
                }
            }
        });

        boolean completed = latch.await(SYNTH_TIMEOUT_SEC, TimeUnit.SECONDS);
        if (!completed) {
            if (settled.compareAndSet(false, true)) {
                WebSocket ws = wsRef[0];
                if (ws != null) {
                    try {
                        ws.cancel();
                    } catch (Exception ignored) {}
                }
            }
            throw new IOException("Microsoft Edge TTS timed out after " + SYNTH_TIMEOUT_SEC + "s.");
        }

        byte[] data = resultRef.get();
        if (data != null && data.length >= MIN_MP3_BYTES) {
            return data;
        }
        String err = errorRef.get();
        throw new IOException(err != null ? err : "Microsoft Edge TTS failed.");
    }

    private static int indexOf(byte[] haystack, byte[] needle) {
        if (needle.length == 0 || haystack.length < needle.length) return -1;
        outer:
        for (int i = 0; i <= haystack.length - needle.length; i++) {
            for (int j = 0; j < needle.length; j++) {
                if (haystack[i + j] != needle[j]) continue outer;
            }
            return i;
        }
        return -1;
    }
}
