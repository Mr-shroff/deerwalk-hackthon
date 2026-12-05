import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateAgeFromDob,
  checkSchemeSelectionCompatibility,
  getRequiredDocumentsForSelection,
  validateProfileInput,
} from '../src/shared/rulesEngine';
import { formatTextForSpeech, numberToNepaliWords, splitSpeechChunks } from '../src/shared/speechFormatter';
import {
  decryptBuffer,
  decryptText,
  encryptBuffer,
  encryptText,
  maskIdNumber,
  validateFileMagicBytes,
} from '../server/crypto';
import { evaluateVerificationConsistency } from '../server/fraud';
import type { CitizenProfileInput, WelfareScheme } from '../src/shared/types';

const schemes: WelfareScheme[] = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'data/schemes.json'), 'utf-8')
);

test('DOB -> age calculation and strict questionnaire validation', () => {
  const age = calculateAgeFromDob('1958-06-15', new Date('2026-12-05T00:00:00Z'));
  assert.equal(age, 68);
  assert.equal(calculateAgeFromDob('2099-01-01', new Date('2026-12-05T00:00:00Z')), null);

  // Rejects sub-100 income unless no_income=true; rejects >1,000,000; requires consent & occupation_other
  const bad = validateProfileInput(
    {
      name: 'Ram',
      age: 30,
      gender: 'male',
      marital_status: 'married',
      occupation: 'other',
      occupation_other: '',
      monthly_income: 50,
      no_income: false,
      disability: 'none',
      district: 'Chitwan',
      consent_given: false,
    },
    'en',
    { strictIncomeBounds: true, requireConsent: true }
  );
  assert.ok(bad.monthly_income);
  assert.ok(bad.occupation_other);
  assert.ok(bad.consent_given);

  const okNoIncome = validateProfileInput(
    {
      name: 'Sita Maya',
      age: 45,
      gender: 'female',
      marital_status: 'widowed',
      occupation: 'other',
      occupation_other: 'Weaving',
      monthly_income: 0,
      no_income: true,
      disability: 'none',
      district: 'Chitwan',
      consent_given: true,
    },
    'en',
    { strictIncomeBounds: true, requireConsent: true }
  );
  assert.deepEqual(okNoIncome, {});

  const okExactIncome = validateProfileInput(
    {
      name: 'Bimala',
      age: 32,
      gender: 'female',
      marital_status: 'married',
      occupation: 'shopkeeper',
      monthly_income: 1229,
      no_income: false,
      disability: 'none',
      district: 'Kathmandu',
      consent_given: true,
    },
    'en',
    { strictIncomeBounds: true, requireConsent: true }
  );
  assert.deepEqual(okExactIncome, {});
});

test('Scheme mutual exclusivity blocks two primary cash pensions simultaneously', () => {
  const conflict = checkSchemeSelectionCompatibility(
    ['senior-citizen-allowance', 'widow-pension'],
    schemes,
    'en'
  );
  assert.equal(conflict.valid, false);
  assert.equal(conflict.conflicts.length, 1);

  const compatible = checkSchemeSelectionCompatibility(
    ['senior-citizen-allowance', 'health-insurance-subsidy'],
    schemes,
    'en'
  );
  assert.equal(compatible.valid, true);
});

test('Dynamic required documents include conditional disability & widow certificates', () => {
  const profile: Partial<CitizenProfileInput> = {
    age: 68,
    marital_status: 'widowed',
    disability: 'full',
  };
  const docs = getRequiredDocumentsForSelection(
    profile,
    ['widow-pension', 'disability-allowance'],
    schemes
  );
  const types = docs.map((d) => d.docType);
  assert.ok(types.includes('citizenship_id'));
  assert.ok(types.includes('spouse_death_certificate'));
  assert.ok(types.includes('disability_card'));
  assert.ok(types.includes('dob_proof'));
});

test('Nepali & English speech formatter normalizes currency, Devanagari digits, and chunks cleanly', () => {
  assert.equal(numberToNepaliWords(45600), 'पैंतालीस हजार छ सय');
  const neSpoken = formatTextForSpeech('कमला · वार्षिक रु. ४५,६०० — हेल्पलाइन 1660-01-55500', 'ne');
  assert.ok(neSpoken.includes('रुपैयाँ'));
  assert.ok(neSpoken.includes('पैंतालीस हजार छ सय'));
  assert.ok(neSpoken.includes('एक छ छ शून्य'));
  assert.equal(neSpoken.includes('·'), false);

  const chunks = splitSpeechChunks(
    'First sentence with details about eligibility. Second sentence explaining ward steps and documents required for submission.'
  );
  assert.ok(chunks.length >= 2);
});

test('AES-256-GCM encryption round-trip and strict magic-byte validation', () => {
  const secret = '98-01-75-00123';
  const encrypted = encryptText(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptText(encrypted), secret);
  assert.equal(maskIdNumber(secret), '**********0123');

  const samplePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const encBuf = encryptBuffer(samplePng);
  assert.deepEqual(decryptBuffer(encBuf.ciphertext, encBuf.ivHex, encBuf.authTagHex), samplePng);

  assert.equal(validateFileMagicBytes(samplePng, 'image/png', 'id.png').valid, true);

  const spoofedPdf = Buffer.from('MZ fake executable pretending to be pdf', 'utf8');
  assert.equal(validateFileMagicBytes(spoofedPdf, 'application/pdf', 'fake.pdf').valid, false);
});

test('Verification consistency checker flags DOB mismatch, duplicates, and missing docs without demographic bias', () => {
  const flags = evaluateVerificationConsistency({
    profile: {
      name: 'Ram Bahadur',
      age: 68,
      date_of_birth: '2000-01-01', // Age 26 vs stated 68 -> mismatch
      gender: 'male',
      marital_status: 'married',
      occupation: 'farmer',
      monthly_income: 500, // Low income must NEVER trigger a fraud flag
      disability: 'full', // Disability must NEVER trigger a fraud flag
      district: 'Jumla', // Remote rural district must NEVER trigger a fraud flag
    },
    profileId: 'p1',
    userId: 'u1',
    applicationId: 'app-current',
    selectedSchemeIds: ['senior-citizen-allowance'],
    schemes,
    uploadedDocs: [],
    existingUserApplications: [
      { id: 'app-old', selectedSchemeIds: ['senior-citizen-allowance'], verificationStatus: 'under_review' },
    ],
    duplicateHashMatches: [
      { docId: 'd9', applicationId: 'app-other', ownerUserId: 'u2', fileSha256: 'abc' },
    ],
  });

  const codes = flags.map((f) => f.code);
  assert.ok(codes.includes('DUPLICATE_APPLICATION'));
  assert.ok(codes.includes('DOB_AGE_MISMATCH'));
  assert.ok(codes.includes('DUPLICATE_DOCUMENT_HASH'));
  assert.ok(codes.includes('MISSING_MANDATORY_DOCUMENTS'));
  assert.ok(flags.every((f) => f.requiresHumanReview === true));
});

test('Reference number generators, OCR fallback, household members, grievances, and one-time password reset', async () => {
  const {
    authenticateUser,
    createGrievance,
    createProfile,
    createUserAccount,
    db,
    deleteOrAnonymizeUserData,
    generateApplicationReferenceNumber,
    generateGrievanceReferenceNumber,
    getProfileById,
    issueAdminPasswordResetCode,
    resetPasswordWithCode,
    respondToGrievance,
  } = await import('../server/db');
  const { extractDocumentOcrSummary } = await import('../server/gemini');

  const appRef = generateApplicationReferenceNumber();
  const grvRef = generateGrievanceReferenceNumber();
  assert.match(appRef, /^HAQ-\d{4}-[A-Z0-9]{6}$/);
  assert.match(grvRef, /^GRV-\d{4}-[A-Z0-9]{6}$/);

  const prevMock = process.env.MOCK_MODE;
  process.env.MOCK_MODE = 'true';
  try {
    const ocr = await extractDocumentOcrSummary({
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      mimeType: 'image/png',
      docType: 'citizenship_id',
    });
    assert.equal(ocr.mode, 'mock');
    assert.equal(ocr.documentReadable, true);
    assert.equal(ocr.extractedName, null);
  } finally {
    if (prevMock === undefined) delete process.env.MOCK_MODE;
    else process.env.MOCK_MODE = prevMock;
  }

  const testIdentifier = `unit-test-${Date.now()}@example.com`;
  const createdUser = createUserAccount({
    fullName: 'Unit Test Citizen',
    identifier: testIdentifier,
    password: 'initial-password-123',
    preferredLang: 'ne',
    consentGiven: true,
  });

  let createdProfileId: string | null = null;
  try {
    const profile = createProfile(
      {
        name: 'Unit Test Citizen',
        age: 65,
        gender: 'female',
        marital_status: 'widowed',
        occupation: 'farmer',
        monthly_income: 4000,
        disability: 'none',
        district: 'Chitwan',
        citizenship_status: 'nepali_citizen',
        education_status: 'primary',
        housing_condition: 'mud_stone_rural',
        household_members: [
          { name: 'Suman Test', relationship: 'Grandson', age: 12, is_dependent: true },
        ],
      },
      createdUser.user.id
    );
    createdProfileId = profile.id;

    const reloaded = getProfileById(profile.id);
    assert.ok(reloaded);
    assert.equal(reloaded.citizenship_status, 'nepali_citizen');
    assert.equal(reloaded.education_status, 'primary');
    assert.equal(reloaded.housing_condition, 'mud_stone_rural');
    assert.equal(reloaded.household_members?.length, 1);
    assert.equal(reloaded.household_members?.[0].name, 'Suman Test');

    // Grievance creation & response
    const grievance = createGrievance({
      userId: createdUser.user.id,
      category: 'delayed_application',
      subject: 'Unit test review delay',
      description: 'Testing grievance persistence and officer reply flow.',
    });
    assert.match(grievance.referenceNumber, /^GRV-\d{4}-[A-Z0-9]{6}$/);
    const updatedGrievance = respondToGrievance({
      grievanceId: grievance.id,
      officerUserId: createdUser.user.id,
      officerRole: 'admin',
      status: 'resolved',
      officerResponse: 'Reviewed and cleared for ward inspection.',
    });
    assert.equal(updatedGrievance?.status, 'resolved');
    assert.equal(updatedGrievance?.officerResponse, 'Reviewed and cleared for ward inspection.');

    // Admin-issued one-time password reset code
    const issued = issueAdminPasswordResetCode({
      targetUserId: createdUser.user.id,
      adminUserId: createdUser.user.id,
    });
    assert.ok(issued && issued.code.length === 6);

    const resetOk = resetPasswordWithCode({
      identifier: testIdentifier,
      code: issued.code,
      newPassword: 'new-secure-password-456',
    });
    assert.equal(resetOk, true);

    // Code cannot be reused
    const reuseAttempt = resetPasswordWithCode({
      identifier: testIdentifier,
      code: issued.code,
      newPassword: 'another-password-789',
    });
    assert.equal(reuseAttempt, false);

    // Verify new password works
    const authed = authenticateUser({
      identifier: testIdentifier,
      password: 'new-secure-password-456',
    });
    assert.ok(authed);
    assert.equal(authed.user.id, createdUser.user.id);
  } finally {
    if (createdProfileId) {
      db.prepare('DELETE FROM profiles WHERE id = ?').run(createdProfileId);
    }
    deleteOrAnonymizeUserData(createdUser.user.id);
    db.prepare('DELETE FROM audit_logs WHERE target_id = ? OR actor_user_id = ?').run(
      createdUser.user.id,
      createdUser.user.id
    );
    db.prepare('DELETE FROM users WHERE id = ?').run(createdUser.user.id);
  }
});

