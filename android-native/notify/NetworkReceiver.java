package com.teenz.chatroom;

import android.app.ActivityManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;

import androidx.core.app.NotificationCompat;

import java.util.List;

/**
 * Like WhatsApp: when the phone gets its connection back while Amiko is closed, a quiet
 * "Checking for new messages…" notification shows for a few seconds and then goes away.
 * Android wakes this receiver by itself (it is registered with the system, not with a running app).
 */
public class NetworkReceiver extends BroadcastReceiver {
    private static final String CHANNEL = "sync";

    @Override public void onReceive(Context ctx, Intent intent) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences("teenz_notify", Context.MODE_PRIVATE);
            if (!sp.getBoolean("net_notice", true)) return;

            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return;
            Network active = cm.getActiveNetwork();
            NetworkCapabilities caps = active == null ? null : cm.getNetworkCapabilities(active);
            boolean online = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            if (!online) { sp.edit().putBoolean("was_offline", true).apply(); return; }

            // only after a real gap, and not more than once a minute
            long now = System.currentTimeMillis();
            boolean gap = sp.getBoolean("was_offline", false);
            if (!gap || now - sp.getLong("net_notice_at", 0L) < 60000L) return;
            sp.edit().putBoolean("was_offline", false).putLong("net_notice_at", now).apply();

            if (inForeground(ctx)) return; // the app is open: it shows its own strip

            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "Checking for messages", NotificationManager.IMPORTANCE_MIN);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            PendingIntent pi = open == null ? null : PendingIntent.getActivity(ctx, 1703, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            nm.notify(1703, new NotificationCompat.Builder(ctx, CHANNEL)
                    .setSmallIcon(android.R.drawable.stat_notify_sync)
                    .setColor(0xFF6C4DFF)
                    .setContentTitle("Amiko")
                    .setContentText("Checking for new messages…")
                    .setPriority(NotificationCompat.PRIORITY_MIN)
                    .setOnlyAlertOnce(true)
                    .setAutoCancel(true)
                    .setTimeoutAfter(6000L)
                    .setContentIntent(pi)
                    .build());
        } catch (Throwable t) { /* a status notice must never crash anything */ }
    }

    private static boolean inForeground(Context ctx) {
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            List<ActivityManager.RunningAppProcessInfo> ps = am == null ? null : am.getRunningAppProcesses();
            if (ps == null) return false;
            for (ActivityManager.RunningAppProcessInfo p : ps) {
                if (p.processName.equals(ctx.getPackageName())) return p.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
            }
        } catch (Throwable t) { /* ignore */ }
        return false;
    }
}
