package com.selahbible.tracker;

import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

@CapacitorPlugin(name = "EdgeTts")
public class EdgeTtsPlugin extends Plugin {

    private final ExecutorService synthExecutor = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        super.load();
        AudioPlaybackService.setListener(new AudioPlaybackService.PlaybackListener() {
            @Override
            public void onStateChanged(AudioPlaybackService.PlaybackSnapshot snapshot) {
                notifyListeners("playbackState", toJsObject(snapshot));
            }

            @Override
            public void onQueueCompleted(String queueId) {
                JSObject payload = new JSObject();
                payload.put("queueId", queueId);
                notifyListeners("queueCompleted", payload);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        AudioPlaybackService.setListener(null);
        synthExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void synthesize(PluginCall call) {
        String url = call.getString("url", "");
        String origin = call.getString("origin", EdgeTtsClient.EDGE_ORIGIN);
        String userAgent = call.getString("userAgent", EdgeTtsClient.EDGE_UA);
        String configMessage = call.getString("configMessage", "");
        String ssmlMessage = call.getString("ssmlMessage", "");

        if (url == null || url.isEmpty() || configMessage == null || ssmlMessage == null) {
            call.reject("Missing Edge TTS synthesis parameters.");
            return;
        }

        synthExecutor.execute(() -> {
            try {
                byte[] mp3 = EdgeTtsClient.synthesizeRaw(url, origin, userAgent, configMessage, ssmlMessage);
                JSObject ret = new JSObject();
                ret.put("audioBase64", Base64.encodeToString(mp3, Base64.NO_WRAP));
                call.resolve(ret);
            } catch (Exception ex) {
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Microsoft Edge TTS failed.");
            }
        });
    }

    @PluginMethod
    public void startPlayback(PluginCall call) {
        String queueId = call.getString("queueId", "");
        String title = call.getString("title", "Selah Bible");
        String subtitle = call.getString("subtitle", "");
        String voice = call.getString("voice", EdgeTtsClient.DEFAULT_VOICE);
        Double speedDouble = call.getDouble("speed", 1.0);
        float speed = speedDouble != null ? speedDouble.floatValue() : 1.0f;
        Integer startIdxObj = call.getInt("startIndex", 0);
        int startIndex = startIdxObj != null ? startIdxObj : 0;
        JSArray rawItems = call.getArray("items");

        if (rawItems == null || rawItems.length() == 0) {
            call.reject("Missing playback items.");
            return;
        }

        List<AudioPlaybackService.QueueItem> items = new ArrayList<>(rawItems.length());
        try {
            for (int i = 0; i < rawItems.length(); i++) {
                JSONObject obj = rawItems.getJSONObject(i);
                String text = obj.optString("text", "");
                int verse = obj.optInt("verse", i + 1);
                if (!text.trim().isEmpty()) {
                    items.add(new AudioPlaybackService.QueueItem(text, verse));
                }
            }
        } catch (Exception ex) {
            call.reject("Invalid playback items payload: " + ex.getMessage());
            return;
        }

        if (items.isEmpty()) {
            call.reject("No speakable items provided.");
            return;
        }

        AudioPlaybackService.PlaybackRequest req = new AudioPlaybackService.PlaybackRequest(
            queueId,
            title,
            subtitle,
            voice,
            speed,
            startIndex,
            items
        );
        try {
            AudioPlaybackService.startQueue(getContext(), req);
            JSObject ret = new JSObject();
            ret.put("queueId", req.queueId);
            ret.put("status", "loading");
            ret.put("engine", "edge");
            ret.put("error", JSONObject.NULL);
            ret.put("voice", req.voice);
            ret.put("index", Math.min(req.startIndex, items.size() - 1));
            ret.put("verse", items.get(Math.min(req.startIndex, items.size() - 1)).verse);
            ret.put("total", items.size());
            ret.put("speed", req.speed);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to start background audio service: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void startUrlPlayback(PluginCall call) {
        String queueId = call.getString("queueId", "");
        String title = call.getString("title", "Selah Bible");
        String subtitle = call.getString("subtitle", "ESV Studio Audio");
        String url = call.getString("url", "");
        Double speedDouble = call.getDouble("speed", 1.0);
        float speed = speedDouble != null ? speedDouble.floatValue() : 1.0f;

        if (url == null || url.trim().isEmpty()) {
            call.reject("Missing audio stream URL.");
            return;
        }

        AudioPlaybackService.UrlPlaybackRequest req = new AudioPlaybackService.UrlPlaybackRequest(
            queueId,
            title,
            subtitle,
            url.trim(),
            speed
        );
        try {
            AudioPlaybackService.startUrlStream(getContext(), req);
            JSObject ret = new JSObject();
            ret.put("queueId", req.queueId);
            ret.put("status", "loading");
            ret.put("engine", "url");
            ret.put("error", JSONObject.NULL);
            ret.put("voice", EdgeTtsClient.DEFAULT_VOICE);
            ret.put("index", 0);
            ret.put("verse", 0);
            ret.put("total", 0);
            ret.put("speed", req.speed);
            ret.put("currentTimeSec", 0.0);
            ret.put("durationSec", 0.0);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Failed to start ESV background audio: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void seekPlayback(PluginCall call) {
        Double posSec = call.getDouble("positionSec", 0.0);
        int posMs = posSec != null ? (int) Math.max(0, Math.round(posSec * 1000.0)) : 0;
        AudioPlaybackService.seekTo(getContext(), posMs);
        call.resolve();
    }

    @PluginMethod
    public void pausePlayback(PluginCall call) {
        AudioPlaybackService.pause(getContext());
        call.resolve();
    }

    @PluginMethod
    public void resumePlayback(PluginCall call) {
        AudioPlaybackService.resume(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stopPlayback(PluginCall call) {
        AudioPlaybackService.stop(getContext());
        call.resolve();
    }

    @PluginMethod
    public void setSpeed(PluginCall call) {
        Double speedDouble = call.getDouble("speed", 1.0);
        float speed = speedDouble != null ? speedDouble.floatValue() : 1.0f;
        AudioPlaybackService.updateSpeed(getContext(), speed);
        call.resolve();
    }

    @PluginMethod
    public void setVoice(PluginCall call) {
        String voice = call.getString("voice", EdgeTtsClient.DEFAULT_VOICE);
        AudioPlaybackService.updateVoice(getContext(), voice);
        call.resolve();
    }

    @PluginMethod
    public void skipToIndex(PluginCall call) {
        Integer idx = call.getInt("index", 0);
        AudioPlaybackService.skipTo(getContext(), idx != null ? idx : 0);
        call.resolve();
    }

    @PluginMethod
    public void getPlaybackState(PluginCall call) {
        call.resolve(toJsObject(AudioPlaybackService.getCurrentSnapshot()));
    }

    private static JSObject toJsObject(AudioPlaybackService.PlaybackSnapshot snap) {
        JSObject obj = new JSObject();
        obj.put("queueId", snap.queueId);
        obj.put("status", snap.status);
        obj.put("engine", snap.engine);
        obj.put("error", snap.error != null ? snap.error : JSONObject.NULL);
        obj.put("voice", snap.voice);
        obj.put("index", snap.index);
        obj.put("verse", snap.verse);
        obj.put("total", snap.total);
        obj.put("speed", snap.speed);
        obj.put("currentTimeSec", snap.currentTimeSec);
        obj.put("durationSec", snap.durationSec);
        return obj;
    }
}
