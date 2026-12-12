package com.teenz.chatroom;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** "Decline" tapped on the incoming-call notification: stop the ringing at once, without opening the app.
 *  The call id is remembered so the app can tell the caller the next time it runs. */
public class CallDeclineReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent in) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(TeenzMessagingService.CALL_NOTIFICATION_ID);
            String id = in.getStringExtra("callId");
            if (id != null && !id.isEmpty()) ctx.getSharedPreferences("teenz_notify", Context.MODE_PRIVATE).edit().putString("declined_call", id).apply();
        } catch (Throwable t) { /* ignore */ }
    }
}
