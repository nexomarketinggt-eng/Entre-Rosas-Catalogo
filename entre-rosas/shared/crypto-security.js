/* Cifrado funcional para DEMO LOCAL. No sustituye Firebase Auth, reglas ni KMS. */
(() => {
  'use strict';
  const VAULT_KEY = 'entrerosas_vault_v1';
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const bytes = n => crypto.getRandomValues(new Uint8Array(n));
  const b64 = a => { const arr=new Uint8Array(a); let out=''; for(let i=0;i<arr.length;i+=32768)out+=String.fromCharCode(...arr.subarray(i,i+32768)); return btoa(out); };
  const from64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const asText = x => typeof x === 'string' ? x.trim() : '';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  let keys = null;

  async function derive(passphrase, salt) {
    const raw = await crypto.subtle.importKey('raw', enc.encode(passphrase), { name: 'PBKDF2' }, false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function encryptWith(key, data) {
    const iv = bytes(12);
    const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)));
    return {alg:'AES-256-GCM',iv:b64(iv),ciphertext:b64(ciphertext)};
  }
  async function decryptWith(key, sealed) {
    const plaintext = await crypto.subtle.decrypt({name:'AES-GCM',iv:from64(sealed.iv)},key,from64(sealed.ciphertext));
    return JSON.parse(dec.decode(plaintext));
  }
  async function setup(passphrase) {
    if (localStorage.getItem(VAULT_KEY)) throw Error('La bóveda ya está creada.');
    if (typeof passphrase !== 'string' || passphrase.length < 12) throw Error('Usa una clave de al menos 12 caracteres.');
    const pair = await crypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:3072,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['encrypt','decrypt']);
    const aes = await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    const privateJwk = await crypto.subtle.exportKey('jwk',pair.privateKey);
    const publicJwk = await crypto.subtle.exportKey('jwk',pair.publicKey);
    const aesRaw = b64(await crypto.subtle.exportKey('raw',aes));
    const salt = bytes(16);
    const wrapKey = await derive(passphrase,salt);
    const sealed = await encryptWith(wrapKey,{privateJwk,aesRaw});
    localStorage.setItem(VAULT_KEY,JSON.stringify({salt:b64(salt),...sealed}));
    keys = {privateKey:pair.privateKey,masterKey:aes};
    return publicJwk;
  }
  async function unlock(passphrase) {
    const vault = JSON.parse(localStorage.getItem(VAULT_KEY) || 'null');
    if (!vault) throw Error('Primero debes configurar una bóveda.');
    let data;
    try { data = await decryptWith(await derive(passphrase,from64(vault.salt)),vault); }
    catch { throw Error('Clave incorrecta o bóveda alterada.'); }
    keys = {
      privateKey:await crypto.subtle.importKey('jwk',data.privateJwk,{name:'RSA-OAEP',hash:'SHA-256'},false,['decrypt']),
      masterKey:await crypto.subtle.importKey('raw',from64(data.aesRaw),{name:'AES-GCM'},false,['encrypt','decrypt'])
    };
    return true;
  }
  function logout() { keys = null; }
  function hasVault() { return Boolean(localStorage.getItem(VAULT_KEY)); }
  function requireUnlock() { if (!keys) throw Error('Desbloquea el panel administrativo primero.'); return keys; }
  async function encryptInternal(data) { return encryptWith(requireUnlock().masterKey,data); }
  async function decryptInternal(blob) { if (!blob) return {}; return decryptWith(requireUnlock().masterKey,blob); }
  // El cliente genera una AES aleatoria por pedido; la clave se sella con RSA pública.
  // Nunca se entrega al cliente la clave privada administrativa.
  async function encryptClient(data,publicJwk) {
    if (!publicJwk) throw Error('El catálogo todavía no está habilitado para pedidos. Configura el panel.');
    const publicKey = await crypto.subtle.importKey('jwk',publicJwk,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    const sessionKey = await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
    const body = await encryptWith(sessionKey,data);
    const wrapped = await crypto.subtle.encrypt({name:'RSA-OAEP'},publicKey,await crypto.subtle.exportKey('raw',sessionKey));
    return {...body,wrappedKey:b64(wrapped),keyAlg:'RSA-OAEP-3072-SHA256'};
  }
  async function decryptClient(blob) {
    const raw = await crypto.subtle.decrypt({name:'RSA-OAEP'},requireUnlock().privateKey,from64(blob.wrappedKey));
    const key = await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']);
    return decryptWith(key,blob);
  }
  function validImageURL(raw) {
    if (!raw) return '';
    if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(raw)) return raw;
    try { const u = new URL(raw,location.href); return ['https:','http:'].includes(u.protocol) ? u.href : ''; }
    catch { return ''; }
  }
  window.Seguridad = Object.freeze({esc,asText,validImageURL,hasVault,setup,unlock,logout,isUnlocked:()=>Boolean(keys),encryptInternal,decryptInternal,encryptClient,decryptClient});
})();
