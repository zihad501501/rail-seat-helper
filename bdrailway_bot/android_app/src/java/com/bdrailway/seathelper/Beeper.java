package com.bdrailway.seathelper;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Three beeps for a reminder, a longer run when seats are held. Uses the alarm volume, so silent mode doesn't hide it. */
final class Beeper {
    private static final int RATE = 22050;

    static void play(Context context, boolean isLong) {
        int beeps = isLong ? 14 : 3;
        AudioAttributes alarm = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        long[] pattern = new long[beeps * 2];
        for (int i = 0; i < pattern.length; i++) pattern[i] = i % 2 == 0 ? 100 : 350; // Off, on, off, on.
        context.getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(pattern, -1), alarm);

        new Thread(() -> {
            short[] sound = sound(beeps);
            AudioTrack track = new AudioTrack.Builder().setAudioAttributes(alarm)
                    .setAudioFormat(new AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(sound.length * 2).setTransferMode(AudioTrack.MODE_STATIC).build();
            track.write(sound, 0, sound.length);
            track.play();
            try {
                Thread.sleep(beeps * 450L + 300);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            track.release();
        }, "beeps").start();
    }

    private static short[] sound(int beeps) {
        int step = (int) (RATE * 0.45);
        int length = (int) (RATE * 0.35);
        short[] sound = new short[beeps * step];
        for (int beep = 0; beep < beeps; beep++) {
            double tone = beep % 2 == 0 ? 880 : 1175;
            for (int i = 0; i < length; i++) {
                double fade = Math.min(1, Math.min(i, length - i) / (RATE * 0.02)); // Without it every beep clicks.
                sound[beep * step + i] = (short) (Math.sin(2 * Math.PI * tone * i / RATE) * fade * 20000);
            }
        }
        return sound;
    }
}
