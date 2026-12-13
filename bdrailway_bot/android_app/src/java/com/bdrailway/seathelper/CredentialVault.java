package com.bdrailway.seathelper;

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

/** The saved sign-in, encrypted with a key that never leaves the phone's key store. */
final class CredentialVault {
    private static final String STORE = "AndroidKeyStore";
    private static final String ALIAS = "bdrail_seat_helper_aes_v1";

    private final SharedPreferences prefs;

    CredentialVault(Context context) {
        prefs = context.getSharedPreferences("bdrail_secure_vault", Context.MODE_PRIVATE);
    }

    synchronized JSONObject save(String phone, String password) throws Exception {
        phone = phone.trim();
        if (phone.isEmpty() && password.isEmpty()) return clear();
        if (password.isEmpty()) { // Left blank to change only the number.
            JSONObject old = load();
            if (old != null) password = old.getString("password");
        }
        if (phone.isEmpty() || password.isEmpty()) {
            throw new IllegalArgumentException("Enter both mobile number and password for early auto-login.");
        }
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] data = cipher.doFinal(new JSONObject().put("phone", phone).put("password", password)
                .toString().getBytes(StandardCharsets.UTF_8));
        prefs.edit()
                .putString("cipher_iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString("cipher_data", Base64.encodeToString(data, Base64.NO_WRAP))
                .putString("masked_phone", mask(phone))
                .apply();
        return status();
    }

    /** Null when nothing is saved, or when the phone's key store no longer has the key. */
    synchronized JSONObject load() {
        String iv = prefs.getString("cipher_iv", null);
        String data = prefs.getString("cipher_data", null);
        if (iv == null || data == null) return null;
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new JSONObject(new String(cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    JSONObject status() throws Exception {
        return new JSONObject().put("saved", prefs.contains("cipher_data")).put("maskedPhone", prefs.getString("masked_phone", ""));
    }

    synchronized JSONObject clear() throws Exception {
        prefs.edit().clear().apply();
        return status();
    }

    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        SecretKey key = (SecretKey) store.getKey(ALIAS, null);
        if (key != null) return key;
        KeyGenerator maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        maker.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return maker.generateKey();
    }

    private static String mask(String phone) {
        if (phone.length() <= 4) return "****";
        StringBuilder masked = new StringBuilder(phone.substring(0, 3));
        for (int i = 0; i < Math.max(2, phone.length() - 7); i++) masked.append('*');
        return masked.append(phone.substring(phone.length() - 4)).toString();
    }
}
