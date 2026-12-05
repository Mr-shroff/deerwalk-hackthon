import { calculateAgeFromDob, getRequiredDocumentsForSelection } from '../src/shared/rulesEngine.js';
import type {
  CitizenProfileInput,
  FraudFlag,
  VerificationDocumentRecord,
  WelfareScheme,
} from '../src/shared/types.js';

export interface FraudEvaluationInput {
  profile: CitizenProfileInput;
  profileId: string;
  userId: string | null;
  applicationId: string;
  selectedSchemeIds: string[];
  schemes: WelfareScheme[];
  uploadedDocs: VerificationDocumentRecord[];
  existingUserApplications: { id: string; selectedSchemeIds: string[]; verificationStatus: string }[];
  duplicateHashMatches: {
    docId: string;
    applicationId: string;
    ownerUserId: string | null;
    fileSha256: string;
  }[];
  previousProfileSnapshot?: { name: string; age: number; date_of_birth?: string } | null;
  magicByteWarnings?: string[];
}

/**
 * Automated consistency & verification flagging engine.
 * IMPORTANT: Never flags risk based on low income, disability, age, or rural address,
 * and never auto-accuses citizens of fraud. Flags route cases to human officers for review.
 */
export function evaluateVerificationConsistency(input: FraudEvaluationInput): FraudFlag[] {
  const flags: FraudFlag[] = [];

  // 1. Check duplicate active applications for the same user & scheme
  const activeApps = input.existingUserApplications.filter(
    (a) =>
      a.id !== input.applicationId &&
      a.verificationStatus !== 'rejected_with_reason' &&
      a.verificationStatus !== 'not_submitted'
  );
  const overlappingSchemes = input.selectedSchemeIds.filter((sid) =>
    activeApps.some((app) => app.selectedSchemeIds.includes(sid))
  );
  if (overlappingSchemes.length > 0) {
    flags.push({
      code: 'DUPLICATE_APPLICATION',
      severity: 'high',
      title: {
        en: 'Duplicate active application detected',
        ne: 'एउटै योजनामा दोहोरिएको सक्रिय आवेदन भेटियो',
      },
      detail: {
        en: `User already has an active application covering: ${overlappingSchemes.join(', ')}. Officer should verify before approving.`,
        ne: `पहिले नै सक्रिय आवेदन रहेको योजना: ${overlappingSchemes.join(', ')}। स्वीकृति अघि अधिकारीबाट जाँच आवश्यक छ।`,
      },
      requiresHumanReview: true,
    });
  }

  // 2. Check conflicting DOB vs stated age (> 1 year difference)
  if (input.profile.date_of_birth) {
    const derivedAge = calculateAgeFromDob(input.profile.date_of_birth);
    if (derivedAge !== null && Math.abs(derivedAge - Number(input.profile.age)) > 1) {
      flags.push({
        code: 'DOB_AGE_MISMATCH',
        severity: 'medium',
        title: {
          en: 'Date of birth and stated age differ',
          ne: 'जन्म मिति र लेखिएको उमेर फरक देखियो',
        },
        detail: {
          en: `Date of birth calculates age ${derivedAge}, while stated age is ${input.profile.age}. Verify against official ID.`,
          ne: `जन्म मिति अनुसार उमेर ${derivedAge} वर्ष देखिन्छ तर ${input.profile.age} वर्ष लेखिएको छ। आधिकारिक परिचयपत्रसँग मिलान गर्नुहोस्।`,
        },
        requiresHumanReview: true,
      });
    }
  }

  // 3. Check duplicate document SHA-256 across different applications/accounts
  if (input.duplicateHashMatches.length > 0) {
    const crossUser = input.duplicateHashMatches.some(
      (m) => m.ownerUserId && input.userId && m.ownerUserId !== input.userId
    );
    flags.push({
      code: 'DUPLICATE_DOCUMENT_HASH',
      severity: crossUser ? 'high' : 'medium',
      title: {
        en: crossUser
          ? 'Identical document file already used by another account'
          : 'Identical document file detected across another application',
        ne: crossUser
          ? 'यो कागजात फाइल अर्को खातामा पहिले नै प्रयोग भएको भेटियो'
          : 'यो कागजात फाइल अर्को आवेदनमा पनि अपलोड भएको भेटियो',
      },
      detail: {
        en: 'Exact SHA-256 file hash matches another submission. Verification officer must confirm original ownership.',
        ne: 'समान फाइल ह्यास अर्को आवेदनसँग मिलेको छ। प्रमाणिकरण अधिकारीले सक्कल कागजात पुष्टि गर्नुपर्छ।',
      },
      requiresHumanReview: true,
    });
  }

  // 4. File magic-byte / header tampering warnings
  if (input.magicByteWarnings && input.magicByteWarnings.length > 0) {
    flags.push({
      code: 'DOCUMENT_INTEGRITY_WARNING',
      severity: 'high',
      title: {
        en: 'Uploaded file failed format integrity check',
        ne: 'अपलोड गरिएको फाइलको ढाँचा जाँचमा समस्या देखियो',
      },
      detail: {
        en: input.magicByteWarnings.join(' '),
        ne: 'फाइलको भित्री ढाँचा मान्य PDF/JPG/PNG सँग मेल खाएन।',
      },
      requiresHumanReview: true,
    });
  }

  // 5. Missing mandatory required documents for selected schemes
  const requiredDocs = getRequiredDocumentsForSelection(
    input.profile,
    input.selectedSchemeIds,
    input.schemes
  ).filter((d) => d.required);
  const uploadedTypes = new Set(input.uploadedDocs.map((d) => d.docType));
  const missingDocs = requiredDocs.filter((d) => !uploadedTypes.has(d.docType));
  if (missingDocs.length > 0) {
    flags.push({
      code: 'MISSING_MANDATORY_DOCUMENTS',
      severity: 'medium',
      title: {
        en: 'Mandatory supporting documents missing',
        ne: 'आवश्यक प्रमाण कागजात अपलोड हुन बाँकी छ',
      },
      detail: {
        en: `Missing: ${missingDocs.map((d) => d.label.en).join('; ')}.`,
        ne: `बाँकी कागजात: ${missingDocs.map((d) => d.label.ne).join('; ')}।`,
      },
      requiresHumanReview: true,
    });
  }

  // 6. Identity mismatch across updates (e.g. name or DOB altered after prior submission)
  if (input.previousProfileSnapshot) {
    const prevName = input.previousProfileSnapshot.name.trim().toLowerCase();
    const currName = input.profile.name.trim().toLowerCase();
    const dobChanged =
      input.previousProfileSnapshot.date_of_birth &&
      input.profile.date_of_birth &&
      input.previousProfileSnapshot.date_of_birth !== input.profile.date_of_birth;
    if ((prevName && prevName !== currName) || dobChanged) {
      flags.push({
        code: 'IDENTITY_DETAILS_CHANGED',
        severity: 'medium',
        title: {
          en: 'Core identity details changed since earlier profile',
          ne: 'अघिल्लो विवरणको तुलनामा मुख्य पहिचान विवरण परिवर्तन भएको छ',
        },
        detail: {
          en: 'Applicant name or date of birth was modified. Officer should confirm matching citizenship certificate.',
          ne: 'आवेदकको नाम वा जन्म मिति परिवर्तन गरिएको छ। नागरिकता प्रमाणपत्रसँग मिलान जाँच गर्नुहोस्।',
        },
        requiresHumanReview: true,
      });
    }
  }

  return flags;
}
