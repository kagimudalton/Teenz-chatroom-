package com.teenz.chatroom;

import android.speech.tts.TextToSpeech;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

/** Speaks a short phrase with the phone's own text-to-speech engine (the web view has no voice of its own). */
@CapacitorPlugin(name = "Speak")
public class SpeakPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ready = false;

    private void say(String text) {
        tts.setLanguage(Locale.US);
        tts.setPitch(1.1f);
        tts.setSpeechRate(0.95f);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "teenz-greeting");
    }

    @PluginMethod
    public void speak(final PluginCall call) {
        final String text = call.getString("text", "");
        if (text == null || text.isEmpty()) { call.resolve(); return; }
        if (tts != null && ready) { say(text); call.resolve(); return; }
        tts = new TextToSpeech(getContext().getApplicationContext(), new TextToSpeech.OnInitListener() {
            @Override public void onInit(int status) {
                if (status == TextToSpeech.SUCCESS) { ready = true; say(text); call.resolve(); }
                else call.reject("no-engine");
            }
        });
    }
}
