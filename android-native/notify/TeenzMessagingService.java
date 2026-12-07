package com.teenz.chatroom;

import android.app.ActivityManager;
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
            if (data != null && "1".equals(data.get("nativeText")) && !appInForeground()) {
                show(msg, data);
                return;
            }
        } catch (Throwable t) { /* fall through to the normal handling */ }
        super.onMessageReceived(msg);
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
    private String unlock(Map<String, String> data) {
        try {
            NotifyStore st = new NotifyStore(this);
            NotifyStore.Me me = st.me();
            if (me == null) return null;
            JSONObject enc = new JSONObject(data.get("enc"));
            String from = enc.getString("from");
            JSONObject mine = enc.getJSONObject("keys").optJSONObject(me.deviceId);
            if (mine == null) return null;
            byte[] x, y;
            if (from.equals(me.deviceId)) { x = me.x; y = me.y; }
            else {
                byte[][] pk = st.peer(data.get("senderId"), from);
                if (pk == null) return null; // never seen this sender device in the app: do not trust a key sent by the server
                x = pk[0]; y = pk[1];
            }
            int std = Base64.NO_WRAP;
            byte[] plain = NotifyCrypto.open(me.d, x, y,
                    Base64.decode(mine.getString("iv"), std), Base64.decode(mine.getString("w"), std),
                    Base64.decode(enc.getString("iv"), std), Base64.decode(enc.getString("ct"), std),
                    (from + "|" + me.deviceId).getBytes(StandardCharsets.UTF_8),
                    (data.get("conversationId") + "|" + data.get("senderId")).getBytes(StandardCharsets.UTF_8));
            String text = new JSONObject(new String(plain, StandardCharsets.UTF_8)).optString("text", "");
            return text.isEmpty() ? null : text;
        } catch (Throwable t) { return null; }
    }

    private void show(RemoteMessage msg, Map<String, String> data) {
        String text = unlock(data);
        String title = data.get("title") != null ? data.get("title") : "Teenz";
        String body = text != null ? text : (data.get("body") != null ? data.get("body") : "New message");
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

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, "messages")
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(lines.size() > 1 ? title + " (" + lines.size() + " new)" : title)
                .setContentText(body)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setContentIntent(pi);
        if (lines.size() > 1) {
            NotificationCompat.InboxStyle in = new NotificationCompat.InboxStyle();
            for (String l : lines) in.addLine(l);
            b.setStyle(in);
        } else {
            b.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
        }
        nm.notify(id, b.build());
    }
}
