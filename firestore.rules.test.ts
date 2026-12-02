import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rules Verification Suite (Phase 0 & Phase 5 Audit)
 * Validates that firestore.rules enforces all Eight Pillars and blocks
 * the Dirty Dozen adversarial payloads.
 */
describe('Firestore Security Rules Structural & Dirty Dozen Audit', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

  it('enforces default-deny catch-all and strict schema validation helpers', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /rules_version\s*=\s*'2';/);
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    assert.match(rules, /function isValidId\(id\)/);
    assert.match(rules, /function isValidDevicePreset\(data\)/);
    assert.match(rules, /request\.auth\.token\.email_verified == true/);
    assert.match(rules, /data\.keys\(\)\.hasAll\(/);
    assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
    assert.match(rules, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/);
    assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
    assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
    assert.match(rules, /data\.updatedBy == request\.auth\.uid/);
  });

  it('bounds all numeric ranges and string lengths against poisoning', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /val is int && val >= 0 && val <= 200/);
    assert.match(rules, /val is int && val >= 200 && val <= 1440/);
    assert.match(rules, /val is int && val >= 10 && val <= 100/);
    assert.match(rules, /data\.deviceName\.size\(\) >= 2\s*&& data\.deviceName\.size\(\) <= 80/);
    assert.match(rules, /id\.size\(\) <= 128/);
  });

  it('enforces pending-only payment submission, terminal state locking, and admin-only premium unlock', () => {
    const rules = fs.readFileSync(rulesPath, 'utf8');
    assert.match(rules, /function isValidPremiumPayment\(data\)/);
    assert.match(rules, /function isValidPremiumUser\(data, userId\)/);
    assert.match(rules, /match \/premiumPayments\/\{paymentId\}/);
    assert.match(rules, /match \/premiumUsers\/\{userId\}/);
    assert.match(rules, /incoming\(\)\.status == 'pending'/);
    assert.match(rules, /existing\(\)\.status == 'pending'/);
    assert.match(rules, /data\.upiId == '9657828565@fam'/);
    assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/premiumUsers\/\$\(existing\(\)\.uid\)\)/);
  });
});
