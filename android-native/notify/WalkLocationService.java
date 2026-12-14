package com.teenz.chatroom;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.NotificationCompat;

/**
 * Safe walk: keeps asking the phone for its position while Amiko is in the background.
 * Runs only while a walk is active, always with a visible notification, and hands every position to the app.
 */
public class WalkLocationService extends Service {
    private static final String CHANNEL = "walk";
    private LocationManager lm;
    private final LocationListener listener = new LocationListener() {
        @Override public void onLocationChanged(Location l) {
            if (l == null) return;
            NotifyKeysPlugin.deliverWalk(l.getLatitude(), l.getLongitude(), (int) l.getAccuracy(), System.currentTimeMillis());
        }
        @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
        @Override public void onProviderEnabled(String provider) { }
        @Override public void onProviderDisabled(String provider) { }
    };

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "STOP".equals(intent.getAction())) { stopUpdates(); stopForeground(true); stopSelf(); return START_NOT_STICKY; }

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Safe walk", NotificationManager.IMPORTANCE_LOW));
        }
        String who = intent != null && intent.getStringExtra("who") != null ? intent.getStringExtra("who") : "your friend";
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = open == null ? null : PendingIntent.getActivity(this, 1702, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_dialog_map)
                .setColor(0xFF12B886)
                .setContentTitle("Safe walk is on")
                .setContentText("Sharing your location with " + who + ". Open Amiko and tap I've arrived to stop.")
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1702, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        else startForeground(1702, n);

        startUpdates();
        return START_NOT_STICKY;
    }

    private void startUpdates() {
        try {
            lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return;
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 10000L, 5f, listener, Looper.getMainLooper());
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 15000L, 10f, listener, Looper.getMainLooper());
        } catch (SecurityException e) {
            stopSelf(); // location permission not granted: the app falls back to its own tracking
        } catch (Throwable t) {
            // keep the notification; the app still tracks while open
        }
    }

    private void stopUpdates() {
        try { if (lm != null) lm.removeUpdates(listener); } catch (Throwable t) { /* ignore */ }
    }

    @Override public void onDestroy() { stopUpdates(); super.onDestroy(); }
}
