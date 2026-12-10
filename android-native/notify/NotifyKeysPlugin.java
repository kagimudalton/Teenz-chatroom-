package com.teenz.chatroom;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the app hand this phone's chat key to the notification service (kept in Android's secure keystore). */
@CapacitorPlugin(name = "NotifyKeys")
public class NotifyKeysPlugin extends Plugin {
    @PluginMethod
    public void setKeys(PluginCall call) {
        try {
            new NotifyStore(getContext()).setMe(call.getString("uid"), call.getString("deviceId"), call.getString("d"), call.getString("x"), call.getString("y"));
            call.resolve();
        } catch (Throwable t) { call.reject("store-failed: " + t.getMessage()); }
    }

    @PluginMethod
    public void rememberPeer(PluginCall call) {
        try {
            new NotifyStore(getContext()).rememberPeer(call.getString("uid"), call.getString("deviceId"), call.getString("x"), call.getString("y"));
            call.resolve();
        } catch (Throwable t) { call.reject("peer-failed"); }
    }

    /** lets the app know this build can ring for calls while closed */
    @PluginMethod
    public void ping(PluginCall call) { call.resolve(); }

    /** block screenshots and screen recording while a view-once photo or video is open */
    @PluginMethod
    public void secure(final PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on"));
        try {
            final android.app.Activity a = getActivity();
            a.runOnUiThread(new Runnable() { public void run() {
                try {
                    if (on) a.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                    else a.getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                } catch (Throwable t) { /* ignore */ }
            } });
        } catch (Throwable t) { /* ignore */ }
        call.resolve();
    }

    /** the call screen is up: stop the phone's own ringing notification */
    @PluginMethod
    public void cancelCall(PluginCall call) {
        android.app.NotificationManager nm = (android.app.NotificationManager) getContext().getSystemService(android.content.Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(TeenzMessagingService.CALL_NOTIFICATION_ID);
        call.resolve();
    }

    /** Only a call that rings the phone may open over the lock screen. Ordinary launches stay behind the lock. */
    public static void lockscreen(android.app.Activity a, android.content.Intent i) {
        try {
            if (i != null && "1".equals(i.getStringExtra("callRing"))) {
                if (android.os.Build.VERSION.SDK_INT >= 27) { a.setShowWhenLocked(true); a.setTurnScreenOn(true); }
                else { a.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON); }
            }
        } catch (Throwable t) { /* ignore */ }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        new NotifyStore(getContext()).clear();
        call.resolve();
    }
}
