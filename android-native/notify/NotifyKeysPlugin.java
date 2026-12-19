package com.teenz.chatroom;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;

/** Lets the app hand this phone's chat key to the notification service (kept in Android's secure keystore). */
@CapacitorPlugin(name = "NotifyKeys")
public class NotifyKeysPlugin extends Plugin {
    private static volatile NotifyKeysPlugin current;

    @Override public void load() { current = this; }

    /** called by the walk service for every new position: handed to the app, which saves it for the person following */
    public static void deliverWalk(double lat, double lng, int acc, long at) {
        try {
            NotifyKeysPlugin p = current;
            if (p == null) return;
            com.getcapacitor.JSObject o = new com.getcapacitor.JSObject();
            o.put("lat", lat);
            o.put("lng", lng);
            o.put("acc", acc);
            o.put("at", at);
            p.notifyListeners("walkLocation", o, true);
        } catch (Throwable t) { /* ignore */ }
    }

    /** ask Android to wake Amiko's receiver whenever the phone gets a connection (works while the app is closed) */
    @PluginMethod
    public void watchNetwork(PluginCall call) {
        try {
            android.net.ConnectivityManager cm = (android.net.ConnectivityManager) getContext().getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
            android.content.Intent i = new android.content.Intent(getContext(), NetworkReceiver.class);
            int fl = android.app.PendingIntent.FLAG_UPDATE_CURRENT;
            if (android.os.Build.VERSION.SDK_INT >= 31) fl |= android.app.PendingIntent.FLAG_MUTABLE;
            android.app.PendingIntent pi = android.app.PendingIntent.getBroadcast(getContext(), 1704, i, fl);
            android.net.NetworkRequest req = new android.net.NetworkRequest.Builder().addCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET).build();
            if (android.os.Build.VERSION.SDK_INT >= 26 && cm != null) cm.registerNetworkCallback(req, pi);
            call.resolve();
        } catch (Throwable t) { call.reject("network-watch-failed"); }
    }

    /** show the message text in alerts (true) or only "New message" (false) */
    @PluginMethod
    public void setNotifyPreview(PluginCall call) {
        try {
            getContext().getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE).edit().putBoolean("show_preview", call.getBoolean("on", true)).apply();
        } catch (Throwable t) { /* ignore */ }
        call.resolve();
    }

    /** turn the "Checking for new messages" notice on or off */
    @PluginMethod
    public void setNetNotice(PluginCall call) {
        try {
            getContext().getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE).edit().putBoolean("net_notice", call.getBoolean("on", true)).apply();
        } catch (Throwable t) { /* ignore */ }
        call.resolve();
    }

    /** start keeping track of the position while the app is in the background (shows a notification) */
    @PluginMethod
    public void startWalkService(PluginCall call) {
        try {
            android.content.Intent i = new android.content.Intent(getContext(), WalkLocationService.class);
            i.putExtra("who", call.getString("who", "your friend"));
            if (android.os.Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i);
            call.resolve();
        } catch (Throwable t) { call.reject("walk-service-failed"); }
    }

    @PluginMethod
    public void stopWalkService(PluginCall call) {
        try {
            android.content.Intent i = new android.content.Intent(getContext(), WalkLocationService.class);
            i.setAction("STOP");
            getContext().startService(i);
        } catch (Throwable t) { /* ignore */ }
        call.resolve();
    }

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

    /** the call id of a call declined from the notification (then cleared), so the app can tell the caller */
    @PluginMethod
    public void takeDeclinedCall(PluginCall call) {
        com.getcapacitor.JSObject r = new com.getcapacitor.JSObject();
        try {
            android.content.SharedPreferences sp = getContext().getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE);
            String id = sp.getString("declined_call", "");
            if (id != null && !id.isEmpty()) sp.edit().remove("declined_call").apply();
            r.put("callId", id == null ? "" : id);
        } catch (Throwable t) { r.put("callId", ""); }
        call.resolve(r);
    }

    /** why the last message notification could (or could not) show its real text */
    @PluginMethod
    public void lastUnlock(PluginCall call) {
        com.getcapacitor.JSObject r = new com.getcapacitor.JSObject();
        try {
            r.put("reason", getContext().getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE).getString("unlock_fail", ""));
        } catch (Throwable t) { r.put("reason", ""); }
        call.resolve(r);
    }

    /** wake the phone at a set time (reminder or time capsule), even when the app is closed */
    @PluginMethod
    public void scheduleAlarm(PluginCall call) {
        try {
            int id = call.getInt("id", 0);
            long at = call.getLong("at", 0L);
            android.content.Context c = getContext();
            android.content.Intent in = new android.content.Intent(c, AlarmReceiver.class);
            in.putExtra("id", id);
            in.putExtra("title", call.getString("title", "Amiko"));
            in.putExtra("body", call.getString("body", ""));
            android.app.PendingIntent pi = android.app.PendingIntent.getBroadcast(c, id, in, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(android.content.Context.ALARM_SERVICE);
            if (am == null || at <= System.currentTimeMillis()) { call.resolve(); return; }
            boolean exact = android.os.Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
            if (exact) am.setExactAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, at, pi);
            else am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, at, pi);
            call.resolve();
        } catch (Throwable t) { call.reject("alarm-failed"); }
    }

    @PluginMethod
    public void cancelAlarm(PluginCall call) {
        try {
            int id = call.getInt("id", 0);
            android.content.Context c = getContext();
            android.content.Intent in = new android.content.Intent(c, AlarmReceiver.class);
            android.app.PendingIntent pi = android.app.PendingIntent.getBroadcast(c, id, in, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(android.content.Context.ALARM_SERVICE);
            if (am != null) am.cancel(pi);
        } catch (Throwable t) { /* ignore */ }
        call.resolve();
    }

    /** which of the permissions that wake a closed phone are on */
    @PluginMethod
    public void alarmStatus(PluginCall call) {
        com.getcapacitor.JSObject r = new com.getcapacitor.JSObject();
        try {
            android.content.Context c = getContext();
            android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(android.content.Context.ALARM_SERVICE);
            android.app.NotificationManager nm = (android.app.NotificationManager) c.getSystemService(android.content.Context.NOTIFICATION_SERVICE);
            r.put("exact", android.os.Build.VERSION.SDK_INT < 31 || (am != null && am.canScheduleExactAlarms()));
            r.put("notifications", androidx.core.app.NotificationManagerCompat.from(c).areNotificationsEnabled());
            r.put("fullscreen", android.os.Build.VERSION.SDK_INT < 34 || (nm != null && nm.canUseFullScreenIntent()));
        } catch (Throwable t) { r.put("exact", true); r.put("notifications", true); r.put("fullscreen", true); }
        call.resolve(r);
    }

    /** opens the exact Android settings page for one permission: exact | notifications | fullscreen */
    @PluginMethod
    public void openAlarmSettings(PluginCall call) {
        try {
            String kind = call.getString("kind", "notifications");
            android.content.Context c = getContext();
            android.net.Uri pkg = android.net.Uri.parse("package:" + c.getPackageName());
            android.content.Intent i;
            if ("exact".equals(kind) && android.os.Build.VERSION.SDK_INT >= 31) i = new android.content.Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg);
            else if ("fullscreen".equals(kind) && android.os.Build.VERSION.SDK_INT >= 34) i = new android.content.Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg);
            else i = new android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName());
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(i);
            call.resolve();
        } catch (Throwable t) { call.reject("settings-failed"); }
    }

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

    /** let the person pick a song from the phone as the ring for calls that arrive while Amiko is closed */
    @PluginMethod
    public void pickRingtone(PluginCall call) {
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
            i.setType("audio/*");
            i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION | android.content.Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            startActivityForResult(call, i, "ringtonePicked");
        } catch (Throwable t) { call.reject("picker-failed"); }
    }

    @ActivityCallback
    private void ringtonePicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) { call.reject("cancelled"); return; }
            android.content.Context ctx = getContext();
            android.net.Uri src = result.getData().getData();
            String name = "My music";
            try (android.database.Cursor c = ctx.getContentResolver().query(src, new String[] { android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
            } catch (Throwable t) { /* keep default name */ }
            android.content.SharedPreferences sp = ctx.getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE);
            android.net.Uri use = src;
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                // copy into the phone's Ringtones folder so the system can play it for the call notification
                String old = sp.getString("ring_uri", null);
                if (old != null && old.contains("/media/")) { try { ctx.getContentResolver().delete(android.net.Uri.parse(old), null, null); } catch (Throwable t) { /* ignore */ } }
                android.content.ContentValues cv = new android.content.ContentValues();
                cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, "Amiko ring - " + name);
                cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "audio/mpeg");
                cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_RINGTONES);
                cv.put(android.provider.MediaStore.Audio.Media.IS_RINGTONE, 1);
                android.net.Uri out = ctx.getContentResolver().insert(android.provider.MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, cv);
                if (out == null) { call.reject("save-failed"); return; }
                long total = 0;
                try (java.io.InputStream in = ctx.getContentResolver().openInputStream(src); java.io.OutputStream os = ctx.getContentResolver().openOutputStream(out)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while (in != null && os != null && (n = in.read(buf)) > 0) {
                        total += n;
                        if (total > 25L * 1024 * 1024) { try { ctx.getContentResolver().delete(out, null, null); } catch (Throwable t) { /* ignore */ } call.reject("too-big"); return; }
                        os.write(buf, 0, n);
                    }
                }
                use = out;
            } else {
                try { ctx.getContentResolver().takePersistableUriPermission(src, android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Throwable t) { /* ignore */ }
            }
            sp.edit().putString("ring_uri", use.toString()).putString("ring_name", name).putString("ring_mode", "custom").apply();
            com.getcapacitor.JSObject o = new com.getcapacitor.JSObject();
            o.put("name", name);
            call.resolve(o);
        } catch (Throwable t) { call.reject("ringtone-failed"); }
    }

    /** mode: "custom" (the picked song) or "default" (the phone's normal ring) */
    @PluginMethod
    public void setCallRingtone(PluginCall call) {
        try {
            String mode = "custom".equals(call.getString("mode", "default")) ? "custom" : "default";
            getContext().getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE).edit().putString("ring_mode", mode).apply();
        } catch (Throwable t) { /* ignore */ }
        call.resolve();
    }

    @PluginMethod
    public void getCallRingtone(PluginCall call) {
        com.getcapacitor.JSObject o = new com.getcapacitor.JSObject();
        try {
            android.content.SharedPreferences sp = getContext().getSharedPreferences("teenz_notify", android.content.Context.MODE_PRIVATE);
            o.put("mode", sp.getString("ring_mode", "default"));
            o.put("name", sp.getString("ring_name", ""));
        } catch (Throwable t) { /* ignore */ }
        call.resolve(o);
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
            if (i != null && ("1".equals(i.getStringExtra("callRing")) || "1".equals(i.getStringExtra("wake")))) {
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
