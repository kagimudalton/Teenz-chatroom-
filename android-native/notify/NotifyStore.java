package com.teenz.chatroom;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Keeps this phone's private chat key so a notification can be unlocked while the app is closed.
 * The key is locked with a key that lives inside Android's secure keystore (it never leaves the chip),
 * so reading the saved file alone is useless. Other people's PUBLIC keys are kept as plain text (they are public).
 */
public final class NotifyStore {
    private static final String ALIAS = "teenz_notify_key";
    private static final String PREFS = "teenz_notify";
    private final SharedPreferences sp;

    public static final class Me { public String uid, deviceId; public byte[] d, x, y; }

    public NotifyStore(Context c) { sp = c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256).build());
            g.generateKey();
        }
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    public void setMe(String uid, String deviceId, String d, String x, String y) throws Exception {
        JSONObject o = new JSONObject();
        o.put("uid", uid); o.put("deviceId", deviceId); o.put("d", d); o.put("x", x); o.put("y", y);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, key());
        byte[] ct = c.doFinal(o.toString().getBytes(StandardCharsets.UTF_8));
        sp.edit().putString("me", Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + "." + Base64.encodeToString(ct, Base64.NO_WRAP)).apply();
    }

    public Me me() {
        try {
            String s = sp.getString("me", null);
            if (s == null) return null;
            String[] p = s.split("\\.");
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
            JSONObject o = new JSONObject(new String(c.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), StandardCharsets.UTF_8));
            Me m = new Me();
            m.uid = o.getString("uid"); m.deviceId = o.getString("deviceId");
            int f = Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP;
            m.d = Base64.decode(o.getString("d"), f); m.x = Base64.decode(o.getString("x"), f); m.y = Base64.decode(o.getString("y"), f);
            return m;
        } catch (Throwable t) { return null; }
    }

    public void rememberPeer(String uid, String deviceId, String x, String y) {
        String k = "peer:" + uid + "/" + deviceId;
        if (sp.contains(k)) return;
        SharedPreferences.Editor e = sp.edit();
        if (sp.getAll().size() > 600) { for (String old : sp.getAll().keySet()) if (old.startsWith("peer:")) e.remove(old); }
        e.putString(k, x + "." + y).apply();
    }

    /** returns {x, y} as raw bytes, or null if this sender device has never been seen by the app */
    public byte[][] peer(String uid, String deviceId) {
        String s = sp.getString("peer:" + uid + "/" + deviceId, null);
        if (s == null) return null;
        String[] p = s.split("\\.");
        int f = Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP;
        return new byte[][] { Base64.decode(p[0], f), Base64.decode(p[1], f) };
    }

    public void clear() { sp.edit().clear().apply(); }
}
