// Normalize transport escaping only; the existing WebCrypto import validates RSA DER.
export function normalizeAppPem(value) {
  const invalid = () => { throw new TypeError('invalid GitHub App PEM'); };
  if (typeof value !== 'string' || value.length > 32768) invalid();
  const pem = value.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
  const match = /^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----\n([A-Za-z0-9+/=\n]+)\n-----END \1-----$/.exec(pem);
  if (!match) invalid();
  const base64 = match[2].replace(/\n/g, '');
  if (!base64 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) invalid();
  try {
    if (globalThis.btoa(globalThis.atob(base64)) !== base64) invalid();
  } catch { invalid(); }
  return { isPkcs1: match[1] === 'RSA PRIVATE KEY', base64 };
}
