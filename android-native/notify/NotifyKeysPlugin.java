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

    @PluginMethod
    public void clear(PluginCall call) {
        new NotifyStore(getContext()).clear();
        call.resolve();
    }
}
