package com.selahbible.tracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import java.io.File;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

public class AudioPlaybackService extends Service {

    private static final String CHANNEL_ID = "selah_audio_playback";
    private static final String CHANNEL_NAME = "Bible Audio Playback";
    private static final int NOTIFICATION_ID = 4501;
    private static final long WAKE_LOCK_TIMEOUT_MS = 2L * 60L * 60L * 1000L; // 2 hours, refreshed per verse
    private static final long EDGE_COOLDOWN_MS = 30_000L;

    public static final String ACTION_START_QUEUE = "com.selahbible.tracker.action.START_QUEUE";
    public static final String ACTION_START_URL = "com.selahbible.tracker.action.START_URL";
    public static final String ACTION_SEEK_TO = "com.selahbible.tracker.action.SEEK_TO";
    public static final String ACTION_PAUSE = "com.selahbible.tracker.action.PAUSE";
    public static final String ACTION_RESUME = "com.selahbible.tracker.action.RESUME";
    public static final String ACTION_TOGGLE = "com.selahbible.tracker.action.TOGGLE";
    public static final String ACTION_NEXT = "com.selahbible.tracker.action.NEXT";
    public static final String ACTION_PREV = "com.selahbible.tracker.action.PREV";
    public static final String ACTION_STOP = "com.selahbible.tracker.action.STOP";
    public static final String ACTION_SET_SPEED = "com.selahbible.tracker.action.SET_SPEED";
    public static final String ACTION_SET_VOICE = "com.selahbible.tracker.action.SET_VOICE";
    public static final String ACTION_SKIP_TO = "com.selahbible.tracker.action.SKIP_TO";

    private static final String EXTRA_SPEED = "extra_speed";
    private static final String EXTRA_VOICE = "extra_voice";
    private static final String EXTRA_INDEX = "extra_index";
    private static final String EXTRA_POSITION_MS = "extra_position_ms";

    public static class QueueItem {
        public final String text;
        public final int verse;

        public QueueItem(String text, int verse) {
            this.text = text != null ? text : "";
            this.verse = verse;
        }
    }

    public static class PlaybackRequest {
        public final String queueId;
        public final String title;
        public final String subtitle;
        public final String voice;
        public final float speed;
        public final int startIndex;
        public final List<QueueItem> items;

        public PlaybackRequest(
            String queueId,
            String title,
            String subtitle,
            String voice,
            float speed,
            int startIndex,
            List<QueueItem> items
        ) {
            this.queueId = queueId != null ? queueId : "";
            this.title = title != null ? title : "Selah Bible";
            this.subtitle = subtitle != null ? subtitle : "";
            this.voice = EdgeTtsClient.normalizeVoiceId(voice);
            this.speed = clampSpeed(speed);
            this.items = items != null ? new ArrayList<>(items) : new ArrayList<>();
            this.startIndex = Math.max(0, startIndex);
        }
    }

    public static class UrlPlaybackRequest {
        public final String queueId;
        public final String title;
        public final String subtitle;
        public final String url;
        public final float speed;

        public UrlPlaybackRequest(
            String queueId,
            String title,
            String subtitle,
            String url,
            float speed
        ) {
            this.queueId = queueId != null ? queueId : "";
            this.title = title != null ? title : "Selah Bible";
            this.subtitle = subtitle != null ? subtitle : "ESV Studio Audio";
            this.url = url != null ? url : "";
            this.speed = clampSpeed(speed);
        }
    }

    public static class PlaybackSnapshot {
        public final String queueId;
        public final String status; // idle | loading | playing | paused | error
        public final String engine; // edge | device | url
        public final String error;
        public final String voice;
        public final int index;
        public final int verse;
        public final int total;
        public final float speed;
        public final double currentTimeSec;
        public final double durationSec;

        public PlaybackSnapshot(
            String queueId,
            String status,
            String engine,
            @Nullable String error,
            String voice,
            int index,
            int verse,
            int total,
            float speed
        ) {
            this(queueId, status, engine, error, voice, index, verse, total, speed, 0.0, 0.0);
        }

        public PlaybackSnapshot(
            String queueId,
            String status,
            String engine,
            @Nullable String error,
            String voice,
            int index,
            int verse,
            int total,
            float speed,
            double currentTimeSec,
            double durationSec
        ) {
            this.queueId = queueId != null ? queueId : "";
            this.status = status != null ? status : "idle";
            this.engine = engine != null ? engine : "edge";
            this.error = error;
            this.voice = voice != null ? voice : EdgeTtsClient.DEFAULT_VOICE;
            this.index = Math.max(0, index);
            this.verse = Math.max(0, verse);
            this.total = Math.max(0, total);
            this.speed = clampSpeed(speed);
            this.currentTimeSec = Double.isFinite(currentTimeSec) && currentTimeSec >= 0 ? currentTimeSec : 0.0;
            this.durationSec = Double.isFinite(durationSec) && durationSec >= 0 ? durationSec : 0.0;
        }
    }

    public interface PlaybackListener {
        void onStateChanged(PlaybackSnapshot snapshot);
        void onQueueCompleted(String queueId);
    }

    private static final Object STATIC_LOCK = new Object();
    private static volatile PlaybackListener listener;
    private static volatile PlaybackRequest pendingRequest;
    private static volatile UrlPlaybackRequest pendingUrlRequest;
    private static volatile PlaybackSnapshot currentSnapshot = new PlaybackSnapshot(
        "",
        "idle",
        "edge",
        null,
        EdgeTtsClient.DEFAULT_VOICE,
        0,
        0,
        0,
        1.0f
    );

    public static void setListener(@Nullable PlaybackListener l) {
        listener = l;
    }

    public static PlaybackSnapshot getCurrentSnapshot() {
        return currentSnapshot;
    }

    public static void startQueue(Context ctx, PlaybackRequest req) {
        synchronized (STATIC_LOCK) {
            pendingRequest = req;
            pendingUrlRequest = null;
        }
        Intent intent = new Intent(ctx, AudioPlaybackService.class);
        intent.setAction(ACTION_START_QUEUE);
        ContextCompat.startForegroundService(ctx, intent);
    }

    public static void startUrlStream(Context ctx, UrlPlaybackRequest req) {
        synchronized (STATIC_LOCK) {
            pendingUrlRequest = req;
            pendingRequest = null;
        }
        Intent intent = new Intent(ctx, AudioPlaybackService.class);
        intent.setAction(ACTION_START_URL);
        ContextCompat.startForegroundService(ctx, intent);
    }

    public static void seekTo(Context ctx, int positionMs) {
        Intent intent = new Intent(ctx, AudioPlaybackService.class);
        intent.setAction(ACTION_SEEK_TO);
        intent.putExtra(EXTRA_POSITION_MS, Math.max(0, positionMs));
        sendAction(ctx, intent);
    }

    public static void pause(Context ctx) {
        sendAction(ctx, new Intent(ctx, AudioPlaybackService.class).setAction(ACTION_PAUSE));
    }

    public static void resume(Context ctx) {
        sendAction(ctx, new Intent(ctx, AudioPlaybackService.class).setAction(ACTION_RESUME));
    }

    public static void stop(Context ctx) {
        sendAction(ctx, new Intent(ctx, AudioPlaybackService.class).setAction(ACTION_STOP));
    }

    public static void skipTo(Context ctx, int index) {
        Intent intent = new Intent(ctx, AudioPlaybackService.class);
        intent.setAction(ACTION_SKIP_TO);
        intent.putExtra(EXTRA_INDEX, index);
        sendAction(ctx, intent);
    }

    public static void updateSpeed(Context ctx, float speed) {
        Intent intent = new Intent(ctx, AudioPlaybackService.class);
        intent.setAction(ACTION_SET_SPEED);
        intent.putExtra(EXTRA_SPEED, speed);
        sendAction(ctx, intent);
    }

    public static void updateVoice(Context ctx, String voice) {
        Intent intent = new Intent(ctx, AudioPlaybackService.class);
        intent.setAction(ACTION_SET_VOICE);
        intent.putExtra(EXTRA_VOICE, voice);
        sendAction(ctx, intent);
    }

    private static void sendAction(Context ctx, Intent intent) {
        try {
            ctx.startService(intent);
        } catch (Exception ignored) {
            // Service may not be running (e.g., after stop/idle); ignore safely
        }
    }

    private static float clampSpeed(float speed) {
        if (Float.isNaN(speed) || Float.isInfinite(speed)) return 1.0f;
        return Math.max(0.5f, Math.min(2.0f, speed));
    }

    // Instance state
    private final Object playerLock = new Object();
    private final AtomicLong sessionGen = new AtomicLong(0);
    private final ExecutorService workerExecutor = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService prefetchExecutor = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> pendingPrefetchTask;
    private ScheduledFuture<?> urlProgressTask;
    private boolean isUrlStreamMode = false;
    private String currentStreamUrl = "";
    private double urlCurrentTimeSec = 0.0;
    private double urlDurationSec = 0.0;

    private NotificationManager notificationManager;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;

    private MediaPlayer mediaPlayer;
    private TextToSpeech deviceTts;
    private final AtomicBoolean ttsReady = new AtomicBoolean(false);
    private final AtomicBoolean ttsInitializing = new AtomicBoolean(false);
    private CountDownLatch ttsInitLatch;

    private List<QueueItem> items = Collections.emptyList();
    private String currentQueueId = "";
    private String currentTitle = "Selah Bible";
    private String currentSubtitle = "";
    private String currentVoice = EdgeTtsClient.DEFAULT_VOICE;
    private float playbackSpeed = 1.0f;
    private int currentIndex = 0;
    private String currentStatus = "idle";
    private String currentEngine = "edge";
    private String lastError = null;
    private boolean pausedDuringTts = false;
    private boolean resumeOnFocusGain = false;
    private boolean audioDucked = false;
    private boolean hasMediaErrorRetried = false;
    private int consecutiveEdgeFailures = 0;
    private long edgeCooldownUntilMs = 0L;
    private boolean noisyReceiverRegistered = false;

    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            resumeOnFocusGain = false;
            if ("playing".equals(currentStatus) || "loading".equals(currentStatus)) {
                pauseInternal();
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            if ("playing".equals(currentStatus) || "loading".equals(currentStatus)) {
                resumeOnFocusGain = true;
                pauseInternal();
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            audioDucked = true;
            synchronized (playerLock) {
                if (mediaPlayer != null) {
                    try {
                        mediaPlayer.setVolume(0.25f, 0.25f);
                    } catch (Exception ignored) {}
                }
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
            audioDucked = false;
            synchronized (playerLock) {
                if (mediaPlayer != null) {
                    try {
                        mediaPlayer.setVolume(1.0f, 1.0f);
                    } catch (Exception ignored) {}
                }
            }
            if (resumeOnFocusGain) {
                resumeOnFocusGain = false;
                resumeInternal();
            }
        }
    };

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                if ("playing".equals(currentStatus) || "loading".equals(currentStatus)) {
                    pauseInternal();
                }
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        ensureNotificationChannel();
        initWakeAndWifiLocks();
        initMediaSession();
        registerNoisyReceiver();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_NOT_STICKY;
        }
        String action = intent.getAction();

        if (ACTION_START_QUEUE.equals(action)) {
            PlaybackRequest req;
            synchronized (STATIC_LOCK) {
                req = pendingRequest;
                pendingRequest = null;
            }
            if (req == null || req.items.isEmpty()) {
                stopAndShutdown();
                return START_NOT_STICKY;
            }
            startRequestInternal(req);
        } else if (ACTION_START_URL.equals(action)) {
            UrlPlaybackRequest req;
            synchronized (STATIC_LOCK) {
                req = pendingUrlRequest;
                pendingUrlRequest = null;
            }
            if (req == null || req.url.isEmpty()) {
                stopAndShutdown();
                return START_NOT_STICKY;
            }
            startUrlRequestInternal(req);
        } else if (ACTION_SEEK_TO.equals(action)) {
            int posMs = intent.getIntExtra(EXTRA_POSITION_MS, 0);
            seekToInternal(posMs);
        } else if (ACTION_PAUSE.equals(action)) {
            pauseInternal();
        } else if (ACTION_RESUME.equals(action)) {
            resumeInternal();
        } else if (ACTION_TOGGLE.equals(action)) {
            if ("playing".equals(currentStatus) || "loading".equals(currentStatus)) {
                pauseInternal();
            } else {
                resumeInternal();
            }
        } else if (ACTION_NEXT.equals(action)) {
            if (!items.isEmpty()) {
                int nextIdx = Math.min(items.size() - 1, currentIndex + 1);
                if (nextIdx != currentIndex || !"playing".equals(currentStatus)) {
                    skipToInternal(nextIdx);
                }
            }
        } else if (ACTION_PREV.equals(action)) {
            if (!items.isEmpty()) {
                int prevIdx = Math.max(0, currentIndex - 1);
                skipToInternal(prevIdx);
            }
        } else if (ACTION_SKIP_TO.equals(action)) {
            int idx = intent.getIntExtra(EXTRA_INDEX, 0);
            skipToInternal(idx);
        } else if (ACTION_SET_SPEED.equals(action)) {
            float speed = intent.getFloatExtra(EXTRA_SPEED, playbackSpeed);
            setSpeedInternal(speed);
        } else if (ACTION_SET_VOICE.equals(action)) {
            String voice = intent.getStringExtra(EXTRA_VOICE);
            setVoiceInternal(voice);
        } else if (ACTION_STOP.equals(action)) {
            stopAndShutdown();
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopAndShutdown();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        releaseAllResources();
        unregisterNoisyReceiver();
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Exception ignored) {}
            mediaSession = null;
        }
        workerExecutor.shutdownNow();
        prefetchExecutor.shutdownNow();
        super.onDestroy();
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager != null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Keeps Scripture and devotional read-aloud playing when your screen sleeps.");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            notificationManager.createNotificationChannel(channel);
        }
    }

    private void initWakeAndWifiLocks() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SelahBible:AudioWakeLock");
                wakeLock.setReferenceCounted(false);
            }
        } catch (Exception ignored) {}

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                int wifiMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wm.createWifiLock(wifiMode, "SelahBible:AudioWifiLock");
                wifiLock.setReferenceCounted(false);
            }
        } catch (Exception ignored) {}
    }

    private void acquireLocks() {
        try {
            if (wakeLock != null) {
                if (wakeLock.isHeld()) {
                    wakeLock.release();
                }
                wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
            }
        } catch (Exception ignored) {}
        try {
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {}
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {}
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {}
    }

    private boolean requestAudioFocus() {
        if (audioManager == null) return true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest == null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build();
                    audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(attrs)
                        .setWillPauseWhenDucked(false)
                        .setOnAudioFocusChangeListener(focusChangeListener)
                        .build();
                }
                return audioManager.requestAudioFocus(audioFocusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            } else {
                //noinspection deprecation
                return audioManager.requestAudioFocus(
                    focusChangeListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
        } catch (Exception ignored) {
            return true;
        }
    }

    private void abandonAudioFocus() {
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                }
            } else {
                //noinspection deprecation
                audioManager.abandonAudioFocus(focusChangeListener);
            }
        } catch (Exception ignored) {}
    }

    private void initMediaSession() {
        mediaSession = new MediaSession(this, "SelahBibleAudio");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                resumeInternal();
            }

            @Override
            public void onPause() {
                pauseInternal();
            }

            @Override
            public void onStop() {
                stopAndShutdown();
            }

            @Override
            public void onSkipToNext() {
                if (!items.isEmpty()) {
                    skipToInternal(Math.min(items.size() - 1, currentIndex + 1));
                }
            }

            @Override
            public void onSkipToPrevious() {
                if (!items.isEmpty()) {
                    skipToInternal(Math.max(0, currentIndex - 1));
                }
            }
        });
        mediaSession.setActive(true);
    }

    private void registerNoisyReceiver() {
        if (noisyReceiverRegistered) return;
        try {
            IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(noisyReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(noisyReceiver, filter);
            }
            noisyReceiverRegistered = true;
        } catch (Exception ignored) {}
    }

    private void unregisterNoisyReceiver() {
        if (!noisyReceiverRegistered) return;
        try {
            unregisterReceiver(noisyReceiver);
        } catch (Exception ignored) {}
        noisyReceiverRegistered = false;
    }

    private void startRequestInternal(PlaybackRequest req) {
        cancelPrefetch();
        stopUrlProgressTicker();
        isUrlStreamMode = false;
        currentStreamUrl = "";
        urlCurrentTimeSec = 0.0;
        urlDurationSec = 0.0;
        currentQueueId = req.queueId;
        currentTitle = req.title;
        currentSubtitle = req.subtitle;
        currentVoice = req.voice;
        playbackSpeed = req.speed;
        items = req.items;
        currentIndex = Math.max(0, Math.min(req.startIndex, Math.max(0, items.size() - 1)));
        lastError = null;
        pausedDuringTts = false;
        resumeOnFocusGain = false;
        hasMediaErrorRetried = false;

        long gen = sessionGen.incrementAndGet();
        stopActiveMedia();
        requestAudioFocus();
        acquireLocks();

        currentStatus = "loading";
        promoteToForeground();
        emitState();

        workerExecutor.execute(() -> playIndex(currentIndex, gen));
    }

    private void skipToInternal(int index) {
        if (items.isEmpty()) return;
        cancelPrefetch();
        currentIndex = Math.max(0, Math.min(index, items.size() - 1));
        pausedDuringTts = false;
        hasMediaErrorRetried = false;
        lastError = null;
        long gen = sessionGen.incrementAndGet();
        stopActiveMedia();
        requestAudioFocus();
        acquireLocks();
        currentStatus = "loading";
        promoteToForeground();
        emitState();
        workerExecutor.execute(() -> playIndex(currentIndex, gen));
    }

    private void startUrlRequestInternal(UrlPlaybackRequest req) {
        cancelPrefetch();
        stopUrlProgressTicker();
        isUrlStreamMode = true;
        currentStreamUrl = req.url;
        urlCurrentTimeSec = 0.0;
        urlDurationSec = 0.0;
        currentQueueId = req.queueId;
        currentTitle = req.title;
        currentSubtitle = req.subtitle;
        playbackSpeed = req.speed;
        items = Collections.emptyList();
        currentIndex = 0;
        currentEngine = "url";
        lastError = null;
        pausedDuringTts = false;
        resumeOnFocusGain = false;

        long gen = sessionGen.incrementAndGet();
        stopActiveMedia();
        requestAudioFocus();
        acquireLocks();

        currentStatus = "loading";
        promoteToForeground();
        emitState();

        workerExecutor.execute(() -> playUrlStream(req.url, gen));
    }

    private void playUrlStream(String streamUrl, long gen) {
        if (gen != sessionGen.get()) return;
        MediaPlayer mp = null;
        try {
            mp = new MediaPlayer();
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            mp.setAudioAttributes(attrs);
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mp.setDataSource(streamUrl);
            mp.setVolume(audioDucked ? 0.25f : 1.0f, audioDucked ? 0.25f : 1.0f);

            mp.setOnCompletionListener(player -> {
                if (gen != sessionGen.get()) return;
                if (!"playing".equals(currentStatus)) return;
                stopUrlProgressTicker();
                String finishedId = currentQueueId;
                PlaybackListener l = listener;
                if (l != null) {
                    l.onQueueCompleted(finishedId);
                }
                stopAndShutdown();
            });

            mp.setOnErrorListener((player, what, extra) -> {
                if (gen != sessionGen.get()) return true;
                stopUrlProgressTicker();
                currentStatus = "error";
                lastError = "ESV studio audio unavailable right now. Tap Play to retry.";
                releaseLocks();
                abandonAudioFocus();
                updateNotificationAndSession();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(Service.STOP_FOREGROUND_DETACH);
                } else {
                    //noinspection deprecation
                    stopForeground(false);
                }
                emitState();
                return true;
            });

            mp.prepare();

            int durMs = 0;
            try {
                durMs = mp.getDuration();
            } catch (Exception ignored) {}

            synchronized (playerLock) {
                if (gen != sessionGen.get()) {
                    try { mp.release(); } catch (Exception ignored) {}
                    return;
                }
                releaseMediaPlayerLocked();
                stopDeviceTtsLocked();
                mediaPlayer = mp;
                mp.start();
                applyMediaPlayerSpeed(mp, playbackSpeed);
            }

            urlDurationSec = durMs > 0 ? durMs / 1000.0 : 0.0;
            urlCurrentTimeSec = 0.0;
            currentEngine = "url";
            currentStatus = "playing";
            lastError = null;
            updateNotificationAndSession();
            emitState();
            startUrlProgressTicker(gen);
        } catch (Exception ex) {
            if (mp != null) {
                try { mp.release(); } catch (Exception ignored) {}
            }
            if (gen != sessionGen.get()) return;
            stopUrlProgressTicker();
            currentStatus = "error";
            lastError = "Unable to stream ESV studio audio. Tap Play to retry.";
            releaseLocks();
            abandonAudioFocus();
            updateNotificationAndSession();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(Service.STOP_FOREGROUND_DETACH);
            } else {
                //noinspection deprecation
                stopForeground(false);
            }
            emitState();
        }
    }

    private void seekToInternal(int positionMs) {
        if (!isUrlStreamMode) return;
        synchronized (playerLock) {
            if (mediaPlayer != null) {
                try {
                    int clamped = Math.max(0, positionMs);
                    mediaPlayer.seekTo(clamped);
                    urlCurrentTimeSec = clamped / 1000.0;
                } catch (Exception ignored) {}
            }
        }
        emitState();
    }

    private void startUrlProgressTicker(long gen) {
        stopUrlProgressTicker();
        urlProgressTask = prefetchExecutor.scheduleAtFixedRate(() -> {
            if (gen != sessionGen.get() || !isUrlStreamMode || !"playing".equals(currentStatus)) {
                stopUrlProgressTicker();
                return;
            }
            synchronized (playerLock) {
                if (mediaPlayer != null) {
                    try {
                        urlCurrentTimeSec = mediaPlayer.getCurrentPosition() / 1000.0;
                        int durMs = mediaPlayer.getDuration();
                        if (durMs > 0) {
                            urlDurationSec = durMs / 1000.0;
                        }
                    } catch (Exception ignored) {
                        return;
                    }
                }
            }
            emitState();
        }, 1000L, 1000L, TimeUnit.MILLISECONDS);
    }

    private void stopUrlProgressTicker() {
        if (urlProgressTask != null) {
            urlProgressTask.cancel(false);
            urlProgressTask = null;
        }
    }

    private void pauseInternal() {
        resumeOnFocusGain = false;
        cancelPrefetch();
        stopUrlProgressTicker();
        if ("idle".equals(currentStatus) || "paused".equals(currentStatus)) return;

        // Invalidate any in-flight load/completion callback for loading state
        boolean wasLoading = "loading".equals(currentStatus);
        if (wasLoading) {
            sessionGen.incrementAndGet();
        }

        boolean pausedPlayer = false;
        synchronized (playerLock) {
            if (mediaPlayer != null) {
                try {
                    if (mediaPlayer.isPlaying()) {
                        mediaPlayer.pause();
                        pausedPlayer = true;
                        pausedDuringTts = false;
                    }
                } catch (Exception ignored) {}
            }
            if (!pausedPlayer && deviceTts != null && "device".equals(currentEngine)) {
                try {
                    deviceTts.stop();
                } catch (Exception ignored) {}
                pausedDuringTts = true;
                sessionGen.incrementAndGet();
            } else if (wasLoading) {
                pausedDuringTts = true;
            }
        }

        currentStatus = "paused";
        releaseLocks();
        abandonAudioFocus();
        updateNotificationAndSession();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(Service.STOP_FOREGROUND_DETACH);
        } else {
            //noinspection deprecation
            stopForeground(false);
        }
        emitState();
    }

    private void resumeInternal() {
        if (isUrlStreamMode) {
            if (currentStreamUrl.isEmpty()) {
                stopAndShutdown();
                return;
            }
            lastError = null;
            requestAudioFocus();
            acquireLocks();
            synchronized (playerLock) {
                if (mediaPlayer != null) {
                    try {
                        mediaPlayer.setVolume(audioDucked ? 0.25f : 1.0f, audioDucked ? 0.25f : 1.0f);
                        mediaPlayer.start();
                        applyMediaPlayerSpeed(mediaPlayer, playbackSpeed);
                        currentStatus = "playing";
                        promoteToForeground();
                        emitState();
                        startUrlProgressTicker(sessionGen.get());
                        return;
                    } catch (Exception ignored) {
                        // Fall through to re-stream URL
                    }
                }
            }
            long gen = sessionGen.incrementAndGet();
            stopActiveMedia();
            currentStatus = "loading";
            promoteToForeground();
            emitState();
            workerExecutor.execute(() -> playUrlStream(currentStreamUrl, gen));
            return;
        }

        if (items.isEmpty()) {
            stopAndShutdown();
            return;
        }
        lastError = null;
        requestAudioFocus();
        acquireLocks();

        if (!pausedDuringTts && "edge".equals(currentEngine)) {
            synchronized (playerLock) {
                if (mediaPlayer != null) {
                    try {
                        mediaPlayer.setVolume(audioDucked ? 0.25f : 1.0f, audioDucked ? 0.25f : 1.0f);
                        mediaPlayer.start();
                        applyMediaPlayerSpeed(mediaPlayer, playbackSpeed);
                        currentStatus = "playing";
                        promoteToForeground();
                        emitState();
                        schedulePrefetch(currentIndex + 1, sessionGen.get());
                        return;
                    } catch (Exception ignored) {
                        // Fall through to full replay of currentIndex
                    }
                }
            }
        }

        pausedDuringTts = false;
        hasMediaErrorRetried = false;
        long gen = sessionGen.incrementAndGet();
        stopActiveMedia();
        currentStatus = "loading";
        promoteToForeground();
        emitState();
        workerExecutor.execute(() -> playIndex(currentIndex, gen));
    }

    private void setSpeedInternal(float speed) {
        playbackSpeed = clampSpeed(speed);
        synchronized (playerLock) {
            if (mediaPlayer != null) {
                try {
                    if (mediaPlayer.isPlaying()) {
                        applyMediaPlayerSpeed(mediaPlayer, playbackSpeed);
                    }
                } catch (Exception ignored) {}
            }
            if (deviceTts != null) {
                try {
                    deviceTts.setSpeechRate(playbackSpeed);
                } catch (Exception ignored) {}
            }
        }
        emitState();
    }

    private void setVoiceInternal(@Nullable String voice) {
        String nextVoice = EdgeTtsClient.normalizeVoiceId(voice);
        if (nextVoice.equals(currentVoice)) return;
        currentVoice = nextVoice;
        edgeCooldownUntilMs = 0L;
        consecutiveEdgeFailures = 0;

        if ("playing".equals(currentStatus) || "loading".equals(currentStatus)) {
            cancelPrefetch();
            pausedDuringTts = false;
            hasMediaErrorRetried = false;
            long gen = sessionGen.incrementAndGet();
            stopActiveMedia();
            currentStatus = "loading";
            updateNotificationAndSession();
            emitState();
            workerExecutor.execute(() -> playIndex(currentIndex, gen));
        } else {
            emitState();
        }
    }

    private void stopAndShutdown() {
        sessionGen.incrementAndGet();
        cancelPrefetch();
        stopUrlProgressTicker();
        isUrlStreamMode = false;
        currentStreamUrl = "";
        urlCurrentTimeSec = 0.0;
        urlDurationSec = 0.0;
        resumeOnFocusGain = false;
        pausedDuringTts = false;
        currentStatus = "idle";
        lastError = null;
        stopActiveMedia();
        releaseLocks();
        abandonAudioFocus();
        updateMediaSessionState();
        emitState();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(Service.STOP_FOREGROUND_REMOVE);
            } else {
                //noinspection deprecation
                stopForeground(true);
            }
        } catch (Exception ignored) {}
        if (notificationManager != null) {
            notificationManager.cancel(NOTIFICATION_ID);
        }
        stopSelf();
    }

    private void cancelPrefetch() {
        if (pendingPrefetchTask != null) {
            pendingPrefetchTask.cancel(false);
            pendingPrefetchTask = null;
        }
    }

    private void schedulePrefetch(int startNextIdx, long gen) {
        cancelPrefetch();
        if (startNextIdx < 0 || startNextIdx >= items.size()) return;
        if (System.currentTimeMillis() < edgeCooldownUntilMs) return;
        final String nextVoice = currentVoice;
        final int endIdx = Math.min(items.size(), startNextIdx + 3);
        final List<String> textsToWarm = new ArrayList<>(endIdx - startNextIdx);
        for (int i = startNextIdx; i < endIdx; i++) {
            textsToWarm.add(items.get(i).text);
        }

        pendingPrefetchTask = prefetchExecutor.schedule(() -> {
            for (String nextText : textsToWarm) {
                if (gen != sessionGen.get()) return;
                if (!"playing".equals(currentStatus)) return;
                if (System.currentTimeMillis() < edgeCooldownUntilMs) return;
                if (nextText == null || nextText.isEmpty()) continue;
                if (EdgeTtsClient.getCachedFileIfExists(getApplicationContext(), nextText, nextVoice) != null) {
                    continue;
                }
                try {
                    EdgeTtsClient.synthesizeToFile(getApplicationContext(), nextText, nextVoice);
                } catch (Exception ignored) {
                    // Stop rolling ahead if Microsoft Edge is temporarily unreachable
                    return;
                }
            }
        }, 50L, TimeUnit.MILLISECONDS);
    }

    private void playIndex(int idx, long gen) {
        if (gen != sessionGen.get()) return;

        if (idx >= items.size()) {
            String finishedId = currentQueueId;
            PlaybackListener l = listener;
            if (l != null) {
                l.onQueueCompleted(finishedId);
            }
            stopAndShutdown();
            return;
        }

        QueueItem item = items.get(idx);
        currentIndex = idx;
        lastError = null;
        pausedDuringTts = false;
        acquireLocks(); // Refresh WakeLock timeout on each verse

        // Fast path: play immediately from disk cache without flashing a loading spinner
        File cachedFile = EdgeTtsClient.getCachedFileIfExists(
            getApplicationContext(),
            item.text,
            currentVoice
        );
        if (cachedFile != null) {
            consecutiveEdgeFailures = 0;
            playMp3File(cachedFile, item, idx, gen);
            return;
        }

        boolean tryEdge = System.currentTimeMillis() >= edgeCooldownUntilMs;
        if (!tryEdge) {
            // During offline TTS cooldown, transition directly without flashing a loading spinner
            speakWithDeviceTts(item, idx, gen);
            return;
        }

        currentStatus = "loading";
        updateNotificationAndSession();
        emitState();

        File mp3File = null;
        try {
            mp3File = EdgeTtsClient.synthesizeToFile(getApplicationContext(), item.text, currentVoice);
            consecutiveEdgeFailures = 0;
        } catch (Exception ex) {
            if (gen != sessionGen.get()) return;
            consecutiveEdgeFailures += 1;
            if (consecutiveEdgeFailures >= 2) {
                // Cool down briefly so we don't stall every verse in a dead zone, then retry Edge automatically
                edgeCooldownUntilMs = System.currentTimeMillis() + EDGE_COOLDOWN_MS;
            }
        }

        if (gen != sessionGen.get()) return;

        if (mp3File != null && mp3File.exists()) {
            playMp3File(mp3File, item, idx, gen);
            return;
        }

        // Seamless fallback to built-in Android offline TextToSpeech so playback never dies mid-chapter
        speakWithDeviceTts(item, idx, gen);
    }

    private void playMp3File(File mp3File, QueueItem item, int idx, long gen) {
        if (gen != sessionGen.get()) return;
        MediaPlayer mp = null;
        try {
            mp = new MediaPlayer();
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            mp.setAudioAttributes(attrs);
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            mp.setDataSource(mp3File.getAbsolutePath());
            mp.setVolume(audioDucked ? 0.25f : 1.0f, audioDucked ? 0.25f : 1.0f);

            mp.setOnCompletionListener(player -> {
                if (gen != sessionGen.get()) return;
                if (!"playing".equals(currentStatus)) return;
                hasMediaErrorRetried = false;
                workerExecutor.execute(() -> playIndex(idx + 1, gen));
            });

            mp.setOnErrorListener((player, what, extra) -> {
                if (gen != sessionGen.get()) return true;
                EdgeTtsClient.deleteCachedFile(getApplicationContext(), item.text, currentVoice);
                if (!hasMediaErrorRetried) {
                    hasMediaErrorRetried = true;
                    workerExecutor.execute(() -> playIndex(idx, gen));
                } else {
                    hasMediaErrorRetried = false;
                    workerExecutor.execute(() -> speakWithDeviceTts(item, idx, gen));
                }
                return true;
            });

            mp.prepare();

            synchronized (playerLock) {
                if (gen != sessionGen.get()) {
                    try {
                        mp.release();
                    } catch (Exception ignored) {}
                    return;
                }
                releaseMediaPlayerLocked();
                stopDeviceTtsLocked();
                mediaPlayer = mp;
                mp.start();
                applyMediaPlayerSpeed(mp, playbackSpeed);
            }

            currentEngine = "edge";
            currentStatus = "playing";
            lastError = null;
            hasMediaErrorRetried = false;
            updateNotificationAndSession();
            emitState();

            // Only prefetch next verse AFTER current verse is playing cleanly
            schedulePrefetch(idx + 1, gen);
        } catch (Exception ex) {
            if (mp != null) {
                try {
                    mp.release();
                } catch (Exception ignored) {}
            }
            if (gen != sessionGen.get()) return;
            EdgeTtsClient.deleteCachedFile(getApplicationContext(), item.text, currentVoice);
            if (!hasMediaErrorRetried) {
                hasMediaErrorRetried = true;
                playIndex(idx, gen);
            } else {
                hasMediaErrorRetried = false;
                speakWithDeviceTts(item, idx, gen);
            }
        }
    }

    private void applyMediaPlayerSpeed(MediaPlayer mp, float speed) {
        try {
            PlaybackParams params = mp.getPlaybackParams();
            params.setSpeed(clampSpeed(speed));
            mp.setPlaybackParams(params);
        } catch (Exception ignored) {
            // Some Android OEM decoders reject live PlaybackParams tweaks
        }
    }

    private boolean ensureDeviceTtsReady() {
        if (ttsReady.get() && deviceTts != null) return true;
        CountDownLatch latch;
        synchronized (this) {
            if (ttsReady.get() && deviceTts != null) return true;
            if (!ttsInitializing.get()) {
                ttsInitializing.set(true);
                ttsInitLatch = new CountDownLatch(1);
                final CountDownLatch createdLatch = ttsInitLatch;
                try {
                    deviceTts = new TextToSpeech(getApplicationContext(), status -> {
                        if (status == TextToSpeech.SUCCESS && deviceTts != null) {
                            try {
                                deviceTts.setLanguage(Locale.US);
                                AudioAttributes attrs = new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_MEDIA)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                    .build();
                                deviceTts.setAudioAttributes(attrs);
                            } catch (Exception ignored) {}
                            ttsReady.set(true);
                        } else {
                            ttsReady.set(false);
                        }
                        ttsInitializing.set(false);
                        createdLatch.countDown();
                    });
                } catch (Exception ex) {
                    ttsReady.set(false);
                    ttsInitializing.set(false);
                    createdLatch.countDown();
                }
            }
            latch = ttsInitLatch;
        }
        if (latch == null) return false;
        try {
            latch.await(6, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            return false;
        }
        return ttsReady.get() && deviceTts != null;
    }

    private void speakWithDeviceTts(QueueItem item, int idx, long gen) {
        if (gen != sessionGen.get()) return;

        if (!ensureDeviceTtsReady()) {
            handleTotalFailure(item, idx);
            return;
        }

        final String utteranceId = "selah_" + gen + "_" + idx;
        synchronized (playerLock) {
            if (gen != sessionGen.get()) return;
            releaseMediaPlayerLocked();
            try {
                deviceTts.setSpeechRate(playbackSpeed);
                deviceTts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String id) {}

                    @Override
                    public void onDone(String id) {
                        if (!utteranceId.equals(id)) return;
                        if (gen != sessionGen.get()) return;
                        if (!"playing".equals(currentStatus)) return;
                        workerExecutor.execute(() -> playIndex(idx + 1, gen));
                    }

                    @Override
                    public void onError(String id) {
                        if (!utteranceId.equals(id)) return;
                        if (gen != sessionGen.get()) return;
                        handleTotalFailure(item, idx);
                    }
                });

                Bundle params = new Bundle();
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, audioDucked ? 0.25f : 1.0f);
                int result = deviceTts.speak(item.text, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
                if (result != TextToSpeech.SUCCESS) {
                    handleTotalFailure(item, idx);
                    return;
                }
            } catch (Exception ex) {
                handleTotalFailure(item, idx);
                return;
            }
        }

        currentEngine = "device";
        currentStatus = "playing";
        lastError = null;
        pausedDuringTts = false;
        updateNotificationAndSession();
        emitState();
    }

    private void handleTotalFailure(QueueItem item, int idx) {
        currentIndex = idx;
        currentStatus = "error";
        lastError = "Audio paused at v" + Math.max(1, item.verse) + ". Tap Play to resume.";
        releaseLocks();
        abandonAudioFocus();
        updateNotificationAndSession();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(Service.STOP_FOREGROUND_DETACH);
        } else {
            //noinspection deprecation
            stopForeground(false);
        }
        emitState();
    }

    private void stopActiveMedia() {
        synchronized (playerLock) {
            releaseMediaPlayerLocked();
            stopDeviceTtsLocked();
        }
    }

    private void releaseMediaPlayerLocked() {
        if (mediaPlayer != null) {
            try {
                mediaPlayer.setOnCompletionListener(null);
                mediaPlayer.setOnErrorListener(null);
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {}
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    private void stopDeviceTtsLocked() {
        if (deviceTts != null) {
            try {
                deviceTts.stop();
            } catch (Exception ignored) {}
        }
    }

    private void releaseAllResources() {
        cancelPrefetch();
        stopUrlProgressTicker();
        stopActiveMedia();
        if (deviceTts != null) {
            try {
                deviceTts.shutdown();
            } catch (Exception ignored) {}
            deviceTts = null;
            ttsReady.set(false);
        }
        releaseLocks();
        abandonAudioFocus();
    }

    private void promoteToForeground() {
        Notification notification = buildNotification();
        updateMediaSessionState();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void updateNotificationAndSession() {
        updateMediaSessionState();
        if (notificationManager != null && !"idle".equals(currentStatus)) {
            notificationManager.notify(NOTIFICATION_ID, buildNotification());
        }
    }

    private void updateMediaSessionState() {
        if (mediaSession == null) return;
        int state = PlaybackState.STATE_STOPPED;
        if ("playing".equals(currentStatus)) {
            state = PlaybackState.STATE_PLAYING;
        } else if ("loading".equals(currentStatus)) {
            state = PlaybackState.STATE_BUFFERING;
        } else if ("paused".equals(currentStatus)) {
            state = PlaybackState.STATE_PAUSED;
        } else if ("error".equals(currentStatus)) {
            state = PlaybackState.STATE_ERROR;
        }

        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_STOP
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS;

        PlaybackState pbState = new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, playbackSpeed)
            .build();
        mediaSession.setPlaybackState(pbState);

        int verseNum = getCurrentVerse();
        String displaySubtitle = buildNotificationSubtitle(verseNum);
        MediaMetadata metadata = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, displaySubtitle)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "Selah Bible")
            .build();
        mediaSession.setMetadata(metadata);
    }

    private int getCurrentVerse() {
        if (items.isEmpty() || currentIndex < 0 || currentIndex >= items.size()) {
            return 0;
        }
        return items.get(currentIndex).verse;
    }

    private String buildNotificationSubtitle(int verseNum) {
        String engineLabel = "device".equals(currentEngine)
            ? "Offline Voice"
            : currentSubtitle;
        if (items.size() > 1 && verseNum > 0) {
            return (engineLabel.isEmpty() ? "" : engineLabel + " · ") + "v" + verseNum + " / " + items.get(items.size() - 1).verse;
        }
        return engineLabel.isEmpty() ? "Selah Read-Aloud" : engineLabel;
    }

    private Notification buildNotification() {
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean active = "playing".equals(currentStatus) || "loading".equals(currentStatus);
        Notification.Action prevAction = new Notification.Action.Builder(
            Icon.createWithResource(this, android.R.drawable.ic_media_previous),
            "Previous",
            actionPendingIntent(ACTION_PREV, 101)
        ).build();
        Notification.Action toggleAction = new Notification.Action.Builder(
            Icon.createWithResource(
                this,
                active ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play
            ),
            active ? "Pause" : "Play",
            actionPendingIntent(ACTION_TOGGLE, 102)
        ).build();
        Notification.Action nextAction = new Notification.Action.Builder(
            Icon.createWithResource(this, android.R.drawable.ic_media_next),
            "Next",
            actionPendingIntent(ACTION_NEXT, 103)
        ).build();
        Notification.Action stopAction = new Notification.Action.Builder(
            Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel),
            "Stop",
            actionPendingIntent(ACTION_STOP, 104)
        ).build();

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        Notification.MediaStyle style = new Notification.MediaStyle()
            .setShowActionsInCompactView(0, 1, 2);
        if (mediaSession != null) {
            style.setMediaSession(mediaSession.getSessionToken());
        }

        int verseNum = getCurrentVerse();
        String subtitle = lastError != null && "error".equals(currentStatus)
            ? lastError
            : buildNotificationSubtitle(verseNum);

        builder
            .setSmallIcon(R.drawable.ic_stat_audio)
            .setContentTitle(currentTitle)
            .setContentText(subtitle)
            .setContentIntent(contentIntent)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(active)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .addAction(prevAction)
            .addAction(toggleAction)
            .addAction(nextAction)
            .addAction(stopAction)
            .setStyle(style);

        return builder.build();
    }

    private PendingIntent actionPendingIntent(String action, int requestCode) {
        Intent intent = new Intent(this, AudioPlaybackService.class);
        intent.setAction(action);
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void emitState() {
        PlaybackSnapshot snap = new PlaybackSnapshot(
            currentQueueId,
            currentStatus,
            currentEngine,
            lastError,
            currentVoice,
            currentIndex,
            getCurrentVerse(),
            items.size(),
            playbackSpeed,
            isUrlStreamMode ? urlCurrentTimeSec : 0.0,
            isUrlStreamMode ? urlDurationSec : 0.0
        );
        currentSnapshot = snap;
        PlaybackListener l = listener;
        if (l != null) {
            l.onStateChanged(snap);
        }
    }
}
