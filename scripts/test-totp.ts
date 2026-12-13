import assert from 'node:assert/strict';
import {
  createTotpProvisioningUri,
  generateTotpSecret,
  verifyTotpCode,
} from '../server/totp';
import { ErrorCorrectLevel } from '../src/vendor/qrcode-generator/ErrorCorrectLevel';
import { QRCode } from '../src/vendor/qrcode-generator/QRCode';

// RFC 6238 SHA-1 test vector: at 59 seconds, the six-digit code is 287082.
const vectorSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
assert.equal(verifyTotpCode(vectorSecret, '287082', 59_000), 1);
assert.equal(verifyTotpCode(vectorSecret, '111111', 59_000), null);

const generatedSecret = generateTotpSecret();
assert.match(generatedSecret, /^[A-Z2-7]{32}$/);
const uri = createTotpProvisioningUri(generatedSecret, 'owner@example.com');
const parsedUri = new URL(uri);
assert.equal(parsedUri.protocol, 'otpauth:');
assert.equal(parsedUri.searchParams.get('secret'), generatedSecret);
assert.equal(parsedUri.searchParams.get('issuer'), 'Tapachula Store');

let matrixCreated = false;
for (let version = 5; version <= 12 && !matrixCreated; version += 1) {
  try {
    const qr = new QRCode();
    qr.setTypeNumber(version);
    qr.setErrorCorrectLevel(ErrorCorrectLevel.M);
    qr.addData(uri);
    qr.make();
    assert.equal(qr.getModuleCount(), version * 4 + 17);
    assert.equal(qr.isDark(0, 0), true);
    matrixCreated = true;
  } catch {
    // Try the next QR version if the provisioning URI needs more capacity.
  }
}
assert.equal(matrixCreated, true, 'TOTP provisioning URI must fit into a local QR matrix');

process.stdout.write('Security tests passed: RFC 6238, TOTP URI and local QR matrix.\n');
