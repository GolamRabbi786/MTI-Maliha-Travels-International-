import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('firestore.rules enforces default-deny catch-all and rules_version 2', () => {
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('firestore.rules includes validation helpers and path ID hardening on every entity', () => {
  for (const helper of [
    'isValidId(',
    'isValidEmailDocId(',
    'isManager(',
    'isStaff(',
    'isValidUserProfile(',
    'isValidSavedTraveler(',
    'isValidSavedItem(',
    'isValidAdminRecord(',
    'isValidBooking(',
    'isValidPackage(',
    'isValidPromotion(',
    'isValidManualFlight(',
    'isValidVisaCountry(',
    'isValidInquiry(',
    'isValidReview(',
    'isValidSettings(',
    'isValidAuditLog(',
    'isValidStaffInvite(',
  ]) {
    assert.ok(rulesContent.includes(helper), `Missing helper: ${helper}`);
  }
});

test('firestore.rules forbids client-side list scraping and enforces verified email checks', () => {
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));
  assert.ok(!rulesContent.includes('allow list: if isSignedIn();'));
  assert.ok(!rulesContent.includes('allow read: if isSignedIn();'));
});

test('firestore.rules blocks immutable audit log tampering, non-owner profile escalation, and customer booking price edits', () => {
  assert.match(rulesContent, /match \/audit_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rulesContent, /match \/staff_invites\/\{emailKey\}[\s\S]*allow list: if isAdmin\(\);/);
  assert.ok(rulesContent.includes("incoming().diff(existing()).affectedKeys().hasOnly(['status', 'notes', 'updatedAt'])"));
  assert.ok(rulesContent.includes('incoming().role == existing().role'));
  assert.ok(rulesContent.includes('incoming().accountStatus == existing().accountStatus'));
  assert.ok(rulesContent.includes("'abubokkor3.1416@gmail.com'"));
  assert.ok(rulesContent.includes("'mdharunorroshid2000786@gmail.com'"));
  assert.ok(rulesContent.includes("'golamrabbiofficial786@gmail.com'"));
  assert.ok(rulesContent.includes("'husanayarabegum@gmail.com'"));
  assert.ok(rulesContent.includes('request.auth.token.email.lower()'));
  assert.ok(rulesContent.includes("'itineraryMeta'"));
  assert.ok(rulesContent.includes('isValidBookingPassenger('));
  assert.ok(rulesContent.includes("'passengers'"));
  assert.ok(rulesContent.includes("incoming().diff(existing()).affectedKeys().hasOnly(['paymentMethod', 'notes', 'updatedAt'])"));
  assert.ok(rulesContent.includes('incoming().paymentStatus == existing().paymentStatus'));
  assert.ok(rulesContent.includes("'airlineManageUrl'"));
  assert.ok(rulesContent.includes("'airlineTicketUrl'"));
  assert.ok(rulesContent.includes("'enabledCardNetworks'"));
});
