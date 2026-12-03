package io.github.jonasverzockt.romme;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.CombinedVibration;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.VibratorManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Alerts in the Android app ("your turn", "time is running out"): vibration and a short tone,
 * played natively instead of in the WebView.
 *
 * Audio focus: the tone asks only for transient focus that lets others duck
 * (AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK) and gives it back right after, so music of other apps
 * (e.g. Spotify) gets quieter for a moment instead of stopping, and the app holds no focus
 * while nothing sounds.
 * https://developer.android.com/media/optimize/audio-focus
 */
@CapacitorPlugin(name = "RommeAlert")
public class RommeAlertPlugin extends Plugin {
    private static final int RATE = 44100;
    private static final float PEAK = 0.25f;
    private static final long[] VIBRATE_TURN = { 0, 120 };
    private static final long[] VIBRATE_TIMER = { 0, 80, 60, 80, 60, 80 };
    // Same tones as packages/ui/src/alerts.ts: {Hz, ms}, 0 Hz = pause.
    private static final int[][] TONES_TURN = { { 660, 120 }, { 880, 160 } };
    private static final int[][] TONES_TIMER = { { 1040, 90 }, { 0, 60 }, { 1040, 90 }, { 0, 60 }, { 1040, 90 } };

    private final Handler main = new Handler(Looper.getMainLooper());
    private final AudioAttributes attributes = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build();
    private AudioFocusRequest focus;
    private int sounding = 0;

    @PluginMethod
    public void alert(PluginCall call) {
        boolean timer = "timer".equals(call.getString("kind"));
        if (Boolean.TRUE.equals(call.getBoolean("vibrate", false))) vibrate(timer ? VIBRATE_TIMER : VIBRATE_TURN);
        if (Boolean.TRUE.equals(call.getBoolean("sound", false))) play(timer ? TONES_TIMER : TONES_TURN);
        call.resolve();
    }

    private void vibrate(long[] pattern) {
        try {
            VibratorManager vm = (VibratorManager) getContext().getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            if (vm == null) return;
            vm.vibrate(CombinedVibration.createParallel(VibrationEffect.createWaveform(pattern, -1)));
        } catch (RuntimeException e) {
            // no vibrator
        }
    }

    private void play(int[][] tones) {
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return;
        short[] pcm = synth(tones);
        long ms = pcm.length * 1000L / RATE;
        AudioTrack track;
        try {
            track = new AudioTrack.Builder()
                .setAudioAttributes(attributes)
                .setAudioFormat(
                    new AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(pcm.length * 2)
                .build();
            track.write(pcm, 0, pcm.length);
        } catch (RuntimeException e) {
            return;
        }
        requestFocus(am);
        sounding++;
        track.play();
        final AudioTrack done = track;
        main.postDelayed(
            () -> {
                done.release();
                sounding--;
                if (sounding == 0) abandonFocus(am);
            },
            ms + 150
        );
    }

    private void requestFocus(AudioManager am) {
        if (focus != null) return;
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(attributes)
            .setOnAudioFocusChangeListener(change -> {}, main)
            .build();
        am.requestAudioFocus(focus);
    }

    private void abandonFocus(AudioManager am) {
        if (focus == null) return;
        am.abandonAudioFocusRequest(focus);
        focus = null;
    }

    /** Sine tones with a short fade in and out (no clicks). */
    private static short[] synth(int[][] tones) {
        int total = 0;
        for (int[] t : tones) total += RATE * t[1] / 1000;
        short[] out = new short[total];
        int pos = 0;
        for (int[] t : tones) {
            int n = RATE * t[1] / 1000;
            int fade = Math.min(n / 2, RATE / 100);
            for (int i = 0; i < n && t[0] > 0; i++) {
                float env = Math.min(1f, Math.min(i, n - 1 - i) / (float) fade);
                out[pos + i] = (short) (Math.sin(2 * Math.PI * t[0] * i / RATE) * env * PEAK * Short.MAX_VALUE);
            }
            pos += n;
        }
        return out;
    }
}
