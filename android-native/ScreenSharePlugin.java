package com.teenz.chatroom;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app share the phone screen during a call, like WhatsApp and Telegram do. */
@CapacitorPlugin(name = "ScreenShare")
public class ScreenSharePlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        MediaProjectionManager m = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        startActivityForResult(call, m.createScreenCaptureIntent(), "onPermission");
    }

    @ActivityCallback
    private void onPermission(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("cancelled");
            return;
        }
        ScreenShareService.listener = new ScreenShareService.Listener() {
            @Override public void onFrame(String base64Jpeg) {
                JSObject o = new JSObject();
                o.put("data", base64Jpeg);
                notifyListeners("frame", o);
            }
            @Override public void onStopped() { notifyListeners("stopped", new JSObject()); }
        };
        Intent s = new Intent(getContext(), ScreenShareService.class);
        s.putExtra("code", result.getResultCode());
        s.putExtra("data", result.getData());
        ContextCompat.startForegroundService(getContext(), s);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent s = new Intent(getContext(), ScreenShareService.class);
        s.setAction("STOP");
        getContext().startService(s);
        call.resolve();
    }
}
