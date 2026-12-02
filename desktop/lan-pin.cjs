const { X509Certificate } = require('node:crypto');
const { isIP } = require('node:net');
exports.acceptPinnedCertificate = (configuration, url, error, certificate, now = Date.now()) => {
  try {
    const expected = new URL(configuration.origin); const destination = new URL(url);
    if (expected.protocol !== 'https:' || destination.origin !== expected.origin || error !== 'net::ERR_CERT_AUTHORITY_INVALID') return false;
    const parsed = new X509Certificate(certificate.data);
    return parsed.fingerprint256 === configuration.fingerprint && Boolean(isIP(expected.hostname) ? parsed.checkIP(expected.hostname) : parsed.checkHost(expected.hostname)) && Date.parse(parsed.validFrom) <= now && now < Date.parse(parsed.validTo);
  } catch { return false; }
};
