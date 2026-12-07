package com.teenz.chatroom;

import java.math.BigInteger;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Opens a private message on the phone itself, exactly the way the app does it in the web view
 * (ECDH P-256 -> HKDF-SHA256 -> AES-256-GCM unwrap of the message key -> AES-256-GCM message).
 * Pure Java, no Android classes, so it can be tested on a computer.
 */
public final class NotifyCrypto {
    private NotifyCrypto() {}

    private static ECParameterSpec curve() throws Exception {
        AlgorithmParameters ap = AlgorithmParameters.getInstance("EC");
        ap.init(new ECGenParameterSpec("secp256r1"));
        return ap.getParameterSpec(ECParameterSpec.class);
    }

    private static byte[] hmac(byte[] key, byte[] data) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key, "HmacSHA256"));
        return m.doFinal(data);
    }

    /** Same as the web code: wrap key = HKDF(ECDH(myPrivate, theirPublic), salt 32 zero bytes, info "teenz-e2ee-wrap-v1"). */
    static byte[] wrapKey(byte[] d, byte[] x, byte[] y) throws Exception {
        ECParameterSpec spec = curve();
        KeyFactory kf = KeyFactory.getInstance("EC");
        PrivateKey priv = kf.generatePrivate(new ECPrivateKeySpec(new BigInteger(1, d), spec));
        PublicKey pub = kf.generatePublic(new ECPublicKeySpec(new ECPoint(new BigInteger(1, x), new BigInteger(1, y)), spec));
        KeyAgreement ka = KeyAgreement.getInstance("ECDH");
        ka.init(priv);
        ka.doPhase(pub, true);
        byte[] shared = ka.generateSecret();
        byte[] prk = hmac(new byte[32], shared);
        byte[] info = "teenz-e2ee-wrap-v1".getBytes("UTF-8");
        byte[] t1in = new byte[info.length + 1];
        System.arraycopy(info, 0, t1in, 0, info.length);
        t1in[info.length] = 1;
        return hmac(prk, t1in); // 32 bytes = the AES-256 key
    }

    private static byte[] gcm(boolean encrypt, byte[] key, byte[] iv, byte[] aad, byte[] in) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(encrypt ? Cipher.ENCRYPT_MODE : Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        c.updateAAD(aad);
        return c.doFinal(in);
    }

    /**
     * @param d,x,y        this device's private key (d) and the sender device's public key (x, y), raw bytes
     * @param wrapIv,wrapped  this device's entry from enc.keys
     * @param iv,ct        the message itself (enc.iv, enc.ct)
     * @param aadWrap      "senderDeviceId|myDeviceId"
     * @param aadMsg       "conversationId|senderId"
     * @return the decrypted JSON payload bytes, e.g. {"text":"hi","replyText":null}
     */
    public static byte[] open(byte[] d, byte[] x, byte[] y, byte[] wrapIv, byte[] wrapped, byte[] iv, byte[] ct, byte[] aadWrap, byte[] aadMsg) throws Exception {
        byte[] wk = wrapKey(d, x, y);
        byte[] cek = gcm(false, wk, wrapIv, aadWrap, wrapped);
        return gcm(false, cek, iv, aadMsg, ct);
    }
}
