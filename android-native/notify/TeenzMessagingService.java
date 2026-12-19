package com.teenz.chatroom;

import android.app.ActivityManager;
import android.app.Notification;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Base64;

import androidx.core.app.NotificationCompat;

import com.google.firebase.messaging.RemoteMessage;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Shows chat notifications with the REAL message text while the app is closed.
 * The server sends only the locked message; this phone unlocks it with its own key.
 * Anything else (calls, group alerts, ordinary notifications) goes to the normal push plugin untouched.
 */
public class TeenzMessagingService extends com.capacitorjs.plugins.pushnotifications.MessagingService {
    private static final Map<String, List<String>> LINES = new HashMap<>();

    @Override
    public void onMessageReceived(RemoteMessage msg) {
        Map<String, String> data = msg.getData();
        try {
            if (data != null && "1".equals(data.get("callCancel"))) { cancelCall(); return; }
            if (data != null && "1".equals(data.get("callRing")) && !appInForeground()) { showCall(msg, data); return; }
            if (data != null && "1".equals(data.get("nativeText")) && !appInForeground()) {
                show(msg, data);
                return;
            }
        } catch (Throwable t) { /* fall through to the normal handling */ }
        super.onMessageReceived(msg);
    }

    public static final int CALL_NOTIFICATION_ID = 7001;

    private void cancelCall() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(CALL_NOTIFICATION_ID);
    }

    /** Incoming call while the app is closed: rings, vibrates and opens full screen, even over the lock screen. */
    private void showCall(RemoteMessage msg, Map<String, String> data) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        android.content.SharedPreferences rp = getSharedPreferences("teenz_notify", MODE_PRIVATE);
        String ringUri = "custom".equals(rp.getString("ring_mode", "default")) ? rp.getString("ring_uri", null) : null;
        android.net.Uri ringSound = ringUri != null ? android.net.Uri.parse(ringUri) : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (ringUri != null) { try { grantUriPermission("com.android.systemui", ringSound, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Throwable t) { /* ignore */ } }
        // a channel's sound cannot change once made, so each chosen song gets its own channel
        String chId = ringUri != null ? "incoming_calls_c" + Math.abs(ringUri.hashCode()) : "incoming_calls_v1";
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(chId) == null) {
            NotificationChannel ch = new NotificationChannel(chId, ringUri != null ? "Incoming calls (my music)" : "Incoming calls", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(ringSound, new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[] { 0, 800, 600, 800, 600, 800, 600 });
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) return;
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        for (Map.Entry<String, String> e : data.entrySet()) open.putExtra(e.getKey(), e.getValue());
        open.putExtra("callRing", "1");
        open.putExtra("google.message_id", msg.getMessageId() != null ? msg.getMessageId() : "teenz-call-" + System.currentTimeMillis());
        PendingIntent pi = PendingIntent.getActivity(this, CALL_NOTIFICATION_ID, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent decline = new Intent(this, CallDeclineReceiver.class);
        decline.putExtra("callId", data.get("callId") != null ? data.get("callId") : "");
        PendingIntent declinePi = PendingIntent.getBroadcast(this, CALL_NOTIFICATION_ID + 1, decline, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String title = data.get("title") != null ? data.get("title") : "Amiko";
        String body = data.get("body") != null ? data.get("body") : "Incoming call";
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, chId)
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setContentTitle(title)
                .setContentText(body)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(true)
                .setTimeoutAfter(35000)
                .setFullScreenIntent(pi, true)
                .setContentIntent(pi)
                .addAction(android.R.drawable.sym_action_call, "Answer", pi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi);
        Notification n = b.build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing until answered, cancelled or timed out
        nm.notify(CALL_NOTIFICATION_ID, n);
    }

    private boolean appInForeground() {
        ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (am == null) return false;
        List<ActivityManager.RunningAppProcessInfo> ps = am.getRunningAppProcesses();
        if (ps == null) return false;
        for (ActivityManager.RunningAppProcessInfo p : ps) {
            if (p.processName.equals(getPackageName())) return p.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
        }
        return false;
    }

    /** the real text, or null if this phone cannot open it (then the generic text is shown) */
    private void why(String r) {
        try { getSharedPreferences("teenz_notify", MODE_PRIVATE).edit().putString("unlock_fail", r + " @" + System.currentTimeMillis()).apply(); } catch (Throwable t) { /* ignore */ }
    }

    private String unlock(Map<String, String> data) {
        try {
            if (data.get("enc") == null) { why("no-enc: the sender's app sent no locked text"); return null; }
            NotifyStore st = new NotifyStore(this);
            NotifyStore.Me me = st.me();
            if (me == null) { why("no-keys: this phone has no chat key stored, open the app once"); return null; }
            JSONObject enc = new JSONObject(data.get("enc"));
            String from = enc.getString("from");
            JSONObject mine = enc.getJSONObject("keys").optJSONObject(me.deviceId);
            if (mine == null) { why("not-for-this-phone: the message was locked for other devices only"); return null; }
            byte[] x, y;
            if (from.equals(me.deviceId)) { x = me.x; y = me.y; }
            else {
                byte[][] pk = st.peer(data.get("senderId"), from);
                if (pk == null) { why("unknown-sender-key: this phone has not stored the sender's key yet"); return null; } // never seen this sender device in the app: do not trust a key sent by the server
                x = pk[0]; y = pk[1];
            }
            int std = Base64.NO_WRAP;
            byte[] plain = NotifyCrypto.open(me.d, x, y,
                    Base64.decode(mine.getString("iv"), std), Base64.decode(mine.getString("w"), std),
                    Base64.decode(enc.getString("iv"), std), Base64.decode(enc.getString("ct"), std),
                    (from + "|" + me.deviceId).getBytes(StandardCharsets.UTF_8),
                    (data.get("conversationId") + "|" + data.get("senderId")).getBytes(StandardCharsets.UTF_8));
            String text = new JSONObject(new String(plain, StandardCharsets.UTF_8)).optString("text", "");
            // a "Plan it" card travels as text with a hidden marker: show its question, not the raw code
            if (text.startsWith("\u2063PLAN\u2063")) {
                try { text = "\uD83D\uDCC5 Plan: " + new JSONObject(text.substring(6)).optString("q", ""); } catch (Throwable t) { text = "\uD83D\uDCC5 Plan"; }
            }
            if (text.startsWith("\u2063WALK\u2063")) text = "\uD83D\uDEB6 Safe walk started. Open Amiko to follow it.";
            if (text.isEmpty()) { why("empty-text"); return null; }
            why("ok");
            return text;
        } catch (Throwable t) { why("error: " + t.getClass().getSimpleName()); return null; }
    }

    private static final Map<String, android.graphics.Bitmap> PICS = new HashMap<>();

    /** the sender's profile picture as a small round image (a few seconds at most; nothing shown if it cannot be loaded) */
    private android.graphics.Bitmap avatar(String url) {
        try {
            if (url == null || !url.startsWith("https://")) return null;
            synchronized (PICS) { if (PICS.containsKey(url)) return PICS.get(url); }
            java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
            c.setConnectTimeout(3000);
            c.setReadTimeout(3000);
            android.graphics.Bitmap src = android.graphics.BitmapFactory.decodeStream(c.getInputStream());
            if (src == null) return null;
            int n = 128;
            int side = Math.min(src.getWidth(), src.getHeight());
            android.graphics.Bitmap sq = android.graphics.Bitmap.createBitmap(src, (src.getWidth() - side) / 2, (src.getHeight() - side) / 2, side, side);
            sq = android.graphics.Bitmap.createScaledBitmap(sq, n, n, true);
            android.graphics.Bitmap out = android.graphics.Bitmap.createBitmap(n, n, android.graphics.Bitmap.Config.ARGB_8888);
            android.graphics.Canvas cv = new android.graphics.Canvas(out);
            android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            cv.drawCircle(n / 2f, n / 2f, n / 2f, p);
            p.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.SRC_IN));
            cv.drawBitmap(sq, 0, 0, p);
            synchronized (PICS) { if (PICS.size() > 30) PICS.clear(); PICS.put(url, out); }
            return out;
        } catch (Throwable t) { return null; }
    }

    private void show(RemoteMessage msg, Map<String, String> data) {
        boolean showText = getSharedPreferences("teenz_notify", MODE_PRIVATE).getBoolean("show_preview", true);
        String text = showText ? unlock(data) : null;
        String title = data.get("title") != null ? data.get("title") : "Amiko";
        String body = !showText ? "New message" : (text != null ? text : (data.get("body") != null ? data.get("body") : "New message"));
        String convo = data.get("conversationId") != null ? data.get("conversationId") : "chat";

        List<String> lines;
        synchronized (LINES) {
            lines = LINES.get(convo);
            if (lines == null) { lines = new ArrayList<>(); LINES.put(convo, lines); }
            lines.add(body);
            while (lines.size() > 6) lines.remove(0);
        }

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("messages") == null) {
            NotificationChannel ch = new NotificationChannel("messages", "Messages", NotificationManager.IMPORTANCE_HIGH);
            nm.createNotificationChannel(ch);
        }

        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open == null) return;
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        for (Map.Entry<String, String> e : data.entrySet()) { if (!"enc".equals(e.getKey())) open.putExtra(e.getKey(), e.getValue()); }
        open.putExtra("google.message_id", msg.getMessageId() != null ? msg.getMessageId() : "teenz-" + System.currentTimeMillis());
        int id = Math.abs(convo.hashCode());
        PendingIntent pi = PendingIntent.getActivity(this, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        androidx.core.app.Person me = new androidx.core.app.Person.Builder().setName("You").build();
        android.graphics.Bitmap pic = avatar(data.get("photo"));
        androidx.core.app.Person.Builder pb = new androidx.core.app.Person.Builder().setName(title);
        if (pic != null) pb.setIcon(androidx.core.graphics.drawable.IconCompat.createWithBitmap(pic));
        androidx.core.app.Person them = pb.build();
        NotificationCompat.MessagingStyle style = new NotificationCompat.MessagingStyle(me);
        long now = System.currentTimeMillis();
        for (int i = 0; i < lines.size(); i++) style.addMessage(lines.get(i), now - (lines.size() - i) * 1000L, them);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, "messages")
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setColor(0xFF6C4DFF)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(style)
                .setNumber(lines.size())
                .setWhen(now)
                .setShowWhen(true)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setContentIntent(pi);
        if (pic != null) b.setLargeIcon(pic);
        nm.notify(id, b.build());
    }
}
