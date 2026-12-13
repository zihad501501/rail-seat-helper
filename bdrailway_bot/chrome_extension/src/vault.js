// The saved sign-in for early login. It never leaves this device and is never logged.
// The key sits beside the data, so this only hides the password from a casual look: anyone who can
// use this computer account could read it. The Android app replaces this with the phone's own key store.
(function (root) {
  'use strict';

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  async function getOrCreateKey(storage) {
    const { vaultKey } = await storage.get('vaultKey');
    if (vaultKey) {
      return crypto.subtle.importKey('raw', fromB64(vaultKey), 'AES-GCM', false, ['encrypt', 'decrypt']);
    }
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const raw = await crypto.subtle.exportKey('raw', key);
    await storage.set({ vaultKey: toB64(raw) });
    return key;
  }

  function maskPhone(phone) {
    const p = String(phone || '').trim();
    if (!p) return '';
    if (p.length <= 4) return '*'.repeat(p.length);
    return `${p.slice(0, 3)}${'*'.repeat(Math.max(2, p.length - 7))}${p.slice(-4)}`;
  }

  async function saveCredentials(storage, { phone, password }) {
    const cleanPhone = String(phone || '').trim();
    const cleanPass = String(password || '');
    if (!cleanPhone && !cleanPass) {
      await clearCredentials(storage);
      return { saved: false, maskedPhone: '' };
    }
    // Allow updating phone while keeping previously saved password if password left blank.
    let finalPass = cleanPass;
    if (!finalPass) {
      const existing = await loadCredentials(storage);
      finalPass = existing?.password || '';
    }
    if (!cleanPhone || !finalPass) {
      throw new Error('Enter both mobile number and password for early auto-login.');
    }
    const key = await getOrCreateKey(storage);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = enc.encode(JSON.stringify({ phone: cleanPhone, password: finalPass }));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
    await storage.set({
      vaultCreds: { iv: toB64(iv), data: toB64(cipher), maskedPhone: maskPhone(cleanPhone) },
    });
    return { saved: true, maskedPhone: maskPhone(cleanPhone) };
  }

  async function loadCredentials(storage) {
    const { vaultCreds } = await storage.get('vaultCreds');
    if (!vaultCreds?.iv || !vaultCreds?.data) return null;
    try {
      const key = await getOrCreateKey(storage);
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromB64(vaultCreds.iv) },
        key,
        fromB64(vaultCreds.data),
      );
      return JSON.parse(dec.decode(plain));
    } catch {
      return null;
    }
  }

  async function credentialStatus(storage) {
    const { vaultCreds } = await storage.get('vaultCreds');
    return {
      saved: Boolean(vaultCreds?.data),
      maskedPhone: vaultCreds?.maskedPhone || '',
    };
  }

  async function clearCredentials(storage) {
    await storage.remove(['vaultCreds', 'vaultKey']);
    return { saved: false, maskedPhone: '' };
  }

  root.SeatVault = { maskPhone, saveCredentials, loadCredentials, credentialStatus, clearCredentials };
  if (typeof module !== 'undefined') module.exports = root.SeatVault;
})(globalThis);
