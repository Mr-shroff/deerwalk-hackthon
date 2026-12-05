import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { validateFileMagicBytes } from './server/crypto.js';
import {
  authenticateUser,
  bootstrapAdminAccount,
  confirmSelectedSchemesForProfile,
  createGrievance,
  createPasswordResetRequest,
  createProfile,
  createUserAccount,
  deleteOrAnonymizeUserData,
  exportUserDataBundle,
  findDuplicateDocumentHashes,
  getAdminStatsSummary,
  getApplicationById,
  getDocumentRecordById,
  getProfileById,
  getUserBySessionToken,
  hasAnyAdminAccount,
  issueAdminPasswordResetCode,
  listAllApplicationsForAdmin,
  listAllGrievancesForAdmin,
  listAllPaymentsForAdmin,
  listAllUsersForAdmin,
  listApplicationsForProfile,
  listApplicationsForUser,
  listAuditLogs,
  listDocumentsForApplication,
  listGovernmentSchemes,
  listGrievancesForUser,
  listNotificationsForUser,
  listPaymentsForUser,
  listProfilesForUser,
  markAllNotificationsRead,
  markNotificationRead,
  markSchemeApplied,
  readDecryptedDocumentBytes,
  recordAuditLog,
  resetPasswordWithCode,
  respondToGrievance,
  reviewApplicationByOfficer,
  revokeSessionToken,
  saveEncryptedDocument,
  saveFeedback,
  submitApplicationAppeal,
  submitApplicationForReview,
  unmarkSchemeApplied,
  updatePaymentRecordByAdmin,
  updateProfileById,
  updateUserRole,
  upsertGovernmentScheme,
  db,
} from './server/db.js';
import { evaluateVerificationConsistency } from './server/fraud.js';
import {
  answerGroundedQuestion,
  extractDocumentOcrSummary,
  generateGroundedExplanation,
  isMockModeEnabled,
} from './server/gemini.js';
import { generateFamilySummaryPdf, generateSchemeApplicationPdf } from './server/pdf.js';
import {
  checkSchemeSelectionCompatibility,
  getRequiredDocumentsForSelection,
  matchSchemes,
  validateProfileInput,
} from './src/shared/rulesEngine.js';
import type {
  AuthUser,
  CitizenProfileInput,
  DistrictOffice,
  DocumentType,
  GrievanceCategory,
  GrievanceStatus,
  Language,
  PaymentStatus,
  UserRole,
  VerificationDocumentRecord,
  VerificationStatus,
  WelfareScheme,
} from './src/shared/types.js';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');

const officesData: DistrictOffice[] = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, 'offices.json'), 'utf-8')
);

const ALLOWED_UPLOAD_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const validExt = ['.pdf', '.jpg', '.jpeg', '.png'].includes(ext);
    if (!validExt || !ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
      cb(new Error('INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req);
  return cookies.haq_session || null;
}

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(res: Response, req: Request, token: string): void {
  const attrs = isHttpsRequest(req)
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `haq_session=${encodeURIComponent(token)}; ${attrs}; Max-Age=${14 * 24 * 60 * 60}`
  );
}

function clearSessionCookie(res: Response, req: Request): void {
  const attrs = isHttpsRequest(req)
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader('Set-Cookie', `haq_session=; ${attrs}; Max-Age=0`);
}

function verifySameOriginForCookieMutation(req: Request): boolean {
  if (req.headers.authorization?.startsWith('Bearer ')) return true;
  if (req.headers['x-requested-with'] === 'HaqApp') return true;
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === String(host).split(',')[0].trim();
  } catch {
    return false;
  }
}

interface AuthedRequest extends Request {
  authUser?: AuthUser | null;
}

function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  req.authUser = getUserBySessionToken(token);
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient permissions.' });
      return;
    }
    next();
  };
}

function findOfficeForDistrict(district: string): DistrictOffice | null {
  const clean = district.trim().toLowerCase();
  return (
    officesData.find((o) => o.district.toLowerCase() === clean) ||
    officesData.find((o) => o.district.toLowerCase() === 'kathmandu') ||
    officesData[0] ||
    null
  );
}

function createRateLimiter(options: { windowMs: number; max: number }) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.path}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const windowStart = now - options.windowMs;
    const recent = (hits.get(key) || []).filter((ts) => ts > windowStart);
    if (recent.length >= options.max) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 2000) {
      for (const [k, arr] of hits.entries()) {
        if (arr.every((ts) => ts <= windowStart)) hits.delete(k);
      }
    }
    next();
  };
}

const authRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40 });
const uploadAndWriteRateLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 35 });

function sanitizeProfilePayload(input: Partial<CitizenProfileInput>): Partial<CitizenProfileInput> {
  const noIncome = Boolean(input.no_income);
  const householdNoIncome = Boolean(input.household_no_income);
  const householdMembers = Array.isArray(input.household_members)
    ? input.household_members
        .filter((m) => m && typeof m.name === 'string' && m.name.trim().length > 0)
        .slice(0, 25)
        .map((m) => ({
          name: String(m.name).trim().slice(0, 100),
          relationship: String(m.relationship || 'family_member').trim().slice(0, 60),
          age:
            m.age !== undefined && m.age !== null && String(m.age) !== '' && Number.isFinite(Number(m.age))
              ? Math.max(0, Math.min(125, Number(m.age)))
              : null,
          is_dependent: Boolean(m.is_dependent),
        }))
    : undefined;

  return {
    name: String(input.name ?? ''),
    age: Number(input.age),
    gender: input.gender,
    marital_status: input.marital_status,
    occupation: input.occupation,
    monthly_income: noIncome ? 0 : Number(input.monthly_income),
    disability: input.disability,
    district: String(input.district ?? ''),

    date_of_birth: input.date_of_birth ? String(input.date_of_birth) : undefined,
    country: input.country ? String(input.country) : 'Nepal',
    province: input.province ? String(input.province) : undefined,
    municipality: input.municipality ? String(input.municipality) : undefined,
    ward_number: input.ward_number ? String(input.ward_number) : undefined,
    permanent_address: input.permanent_address ? String(input.permanent_address) : undefined,
    current_address: input.current_address ? String(input.current_address) : undefined,
    mobile_number: input.mobile_number ? String(input.mobile_number) : undefined,
    email: input.email ? String(input.email) : undefined,
    family_size:
      input.family_size !== undefined && input.family_size !== null && String(input.family_size) !== ''
        ? Number(input.family_size)
        : undefined,
    citizenship_status: input.citizenship_status,
    education_status: input.education_status,
    housing_condition: input.housing_condition,
    household_members: householdMembers,

    no_income: noIncome,
    household_no_income: householdNoIncome,
    household_monthly_income: householdNoIncome
      ? 0
      : input.household_monthly_income !== undefined &&
        input.household_monthly_income !== null &&
        String(input.household_monthly_income) !== ''
      ? Number(input.household_monthly_income)
      : undefined,
    employment_status: input.employment_status,
    occupation_other: input.occupation_other ? String(input.occupation_other) : undefined,
    dependents_count:
      input.dependents_count !== undefined && input.dependents_count !== null && String(input.dependents_count) !== ''
        ? Number(input.dependents_count)
        : undefined,
    receives_other_allowances: Boolean(input.receives_other_allowances),
    other_allowances_detail: input.other_allowances_detail
      ? String(input.other_allowances_detail)
      : undefined,
    financial_notes: input.financial_notes ? String(input.financial_notes) : undefined,

    disability_category: input.disability_category,
    has_disability_card: Boolean(input.has_disability_card),
    disability_card_color: input.disability_card_color,
    is_widow_or_widower: Boolean(input.is_widow_or_widower),
    is_senior_citizen: Boolean(input.is_senior_citizen),
    is_single_woman: Boolean(input.is_single_woman),
    is_orphan_or_vulnerable_child: Boolean(input.is_orphan_or_vulnerable_child),
    other_eligibility_category: input.other_eligibility_category
      ? String(input.other_eligibility_category)
      : undefined,
    citizenship_number: input.citizenship_number ? String(input.citizenship_number) : undefined,
    consent_given: input.consent_given,
    consent_timestamp: input.consent_timestamp,
  };
}

function runConsistencyChecksForApp(
  appId: string,
  extraWarnings: string[] = []
) {
  const app = getApplicationById(appId);
  if (!app) return [];
  const profile = getProfileById(app.profileId);
  if (!profile) return [];

  const schemes = listGovernmentSchemes();
  const docs = listDocumentsForApplication(appId);
  const existingApps = app.userId
    ? listApplicationsForUser(app.userId)
    : listApplicationsForProfile(app.profileId);
  const dupHashes = findDuplicateDocumentHashes(
    appId,
    docs.map((d) => d.fileSha256)
  );

  const flags = evaluateVerificationConsistency({
    profile,
    profileId: profile.id,
    userId: app.userId,
    applicationId: appId,
    selectedSchemeIds: app.selectedSchemeIds,
    schemes,
    uploadedDocs: docs,
    existingUserApplications: existingApps,
    duplicateHashMatches: dupHashes,
    magicByteWarnings: extraWarnings,
  });

  db.prepare('UPDATE applications SET fraud_flags_json = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(flags),
    new Date().toISOString(),
    appId
  );

  return flags;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));
  app.use(attachAuth);

  // Runtime config
  app.get('/api/config', (_req, res) => {
    res.json({
      demoMode: process.env.DEMO_MODE !== 'false',
      mockMode: isMockModeEnabled(),
      adminClaimed: hasAnyAdminAccount(),
      adminPasscodeRequired: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
    });
  });

  // Public scheme & office datasets (backed by SQLite so Admin edits show immediately)
  app.get('/api/schemes', (_req, res) => {
    res.json({ schemes: listGovernmentSchemes(false) });
  });

  app.get('/api/offices', (_req, res) => {
    res.json({ offices: officesData });
  });

  // Auth routes
  app.post('/api/auth/signup', authRateLimiter, (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const { fullName, identifier, password, preferredLang, consentGiven } = req.body ?? {};
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!identifier || typeof identifier !== 'string' || identifier.trim().length < 4) {
      res.status(400).json({ error: 'Please enter a valid mobile number or email address.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    try {
      const lang: Language = preferredLang === 'en' ? 'en' : 'ne';
      const result = createUserAccount({
        fullName,
        identifier,
        password,
        preferredLang: lang,
        consentGiven: consentGiven !== false,
      });
      setSessionCookie(res, req, result.token);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_EXISTS') {
        res.status(409).json({
          error: 'An account with this phone number or email already exists. Please log in.',
        });
        return;
      }
      throw err;
    }
  });

  app.post('/api/auth/login', authRateLimiter, (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const { identifier, password } = req.body ?? {};
    if (!identifier || !password || typeof identifier !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Please enter both your phone/email and password.' });
      return;
    }

    const authResult = authenticateUser({ identifier, password });
    if (!authResult) {
      res.status(401).json({ error: 'Incorrect phone/email or password. Please try again.' });
      return;
    }

    setSessionCookie(res, req, authResult.token);
    res.json(authResult);
  });

  app.post('/api/auth/request-reset', authRateLimiter, (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const { identifier } = req.body ?? {};
    if (!identifier || typeof identifier !== 'string' || identifier.trim().length < 4) {
      res.status(400).json({ error: 'Please enter your registered mobile number or email.' });
      return;
    }
    const result = createPasswordResetRequest(identifier);
    res.json({
      ok: result.accepted,
      deliveryMode: result.deliveryMode,
      message:
        'Password reset request recorded. Please obtain your 6-character one-time reset code from your Ward / Haq Admin desk (external SMS/email delivery is not active).',
    });
  });

  app.post('/api/auth/reset-password', authRateLimiter, (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const { identifier, code, newPassword } = req.body ?? {};
    if (!identifier || !code || !newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({
        error: 'Registered phone/email, 6-character reset code, and a 6+ character password are required.',
      });
      return;
    }
    const success = resetPasswordWithCode({
      identifier: String(identifier),
      code: String(code),
      newPassword,
    });
    if (!success) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractSessionToken(req);
    revokeSessionToken(token);
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    res.json({ user: req.authUser ?? null });
  });

  // Citizen profile routes
  app.get('/api/profiles', requireAuth, (req: AuthedRequest, res) => {
    const schemes = listGovernmentSchemes(false);
    const profiles = listProfilesForUser(req.authUser!.id);
    const enriched = profiles.map((p) => ({
      profile: p,
      summary: matchSchemes(p, schemes),
    }));
    res.json({ profiles: enriched });
  });

  app.get('/api/profiles/:id', (req: AuthedRequest, res) => {
    const profile = getProfileById(req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Saved profile not found.' });
      return;
    }
    const schemes = listGovernmentSchemes(false);
    const summary = matchSchemes(profile, schemes);
    const office = findOfficeForDistrict(profile.district);
    const apps = listApplicationsForProfile(profile.id);
    res.json({
      profile,
      summary,
      office,
      latestApplication: apps[0] || null,
    });
  });

  app.post('/api/profiles', (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const lang: Language = req.body?.lang === 'en' ? 'en' : 'ne';
    const input = req.body?.profile as Partial<CitizenProfileInput> | undefined;
    if (!input) {
      res.status(400).json({ error: 'Profile details are required.' });
      return;
    }

    const parsed = sanitizeProfilePayload(input);
    const validationErrors = validateProfileInput(parsed, lang, {
      strictIncomeBounds: Boolean(req.body?.strictIncomeBounds),
      requireConsent: Boolean(req.body?.requireConsent),
    });
    if (Object.keys(validationErrors).length > 0) {
      res.status(400).json({
        error: Object.values(validationErrors)[0] || 'Please fix the highlighted fields.',
        fields: validationErrors,
      });
      return;
    }

    const saved = createProfile(parsed as CitizenProfileInput, req.authUser?.id ?? null);
    const summary = matchSchemes(saved, listGovernmentSchemes(false));
    res.status(201).json({ profile: saved, summary });
  });

  app.put('/api/profiles/:id', (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    if (req.params.id === 'kamala') {
      res.status(400).json({
        error: 'Demo profile Kamala cannot be overwritten; save a new profile instead.',
      });
      return;
    }

    const lang: Language = req.body?.lang === 'en' ? 'en' : 'ne';
    const input = req.body?.profile as Partial<CitizenProfileInput> | undefined;
    if (!input) {
      res.status(400).json({ error: 'Profile details are required.' });
      return;
    }

    const parsed = sanitizeProfilePayload(input);
    const validationErrors = validateProfileInput(parsed, lang, {
      strictIncomeBounds: Boolean(req.body?.strictIncomeBounds),
      requireConsent: Boolean(req.body?.requireConsent),
    });
    if (Object.keys(validationErrors).length > 0) {
      res.status(400).json({
        error: Object.values(validationErrors)[0] || 'Please fix the highlighted fields.',
        fields: validationErrors,
      });
      return;
    }

    try {
      const updated = updateProfileById(
        req.params.id,
        parsed as CitizenProfileInput,
        req.authUser?.id ?? null
      );
      if (!updated) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      res.json({ profile: updated, summary: matchSchemes(updated, listGovernmentSchemes(false)) });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'You do not have permission to edit this profile.' });
        return;
      }
      throw err;
    }
  });

  // Bind an anonymous profile (and its draft applications) to newly signed-in user
  app.post('/api/profiles/:id/claim', requireAuth, (req: AuthedRequest, res) => {
    const profile = getProfileById(req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    if (profile.id === 'kamala') {
      res.status(400).json({ error: 'Demo profile cannot be claimed.' });
      return;
    }
    if (profile.userId && profile.userId !== req.authUser!.id) {
      res.status(403).json({ error: 'This profile belongs to another account.' });
      return;
    }
    if (!profile.userId) {
      db.prepare('UPDATE profiles SET user_id = ? WHERE id = ?').run(req.authUser!.id, profile.id);
      db.prepare('UPDATE user_profiles SET user_id = ? WHERE profile_id = ?').run(
        req.authUser!.id,
        profile.id
      );
      db.prepare('UPDATE applications SET user_id = ? WHERE profile_id = ? AND user_id IS NULL').run(
        req.authUser!.id,
        profile.id
      );
      db.prepare('UPDATE payment_records SET user_id = ? WHERE profile_id = ? AND user_id IS NULL').run(
        req.authUser!.id,
        profile.id
      );
    }
    res.json({ profile: getProfileById(profile.id) });
  });

  // Part 4: Confirm selected allowances & prepare document verification application
  app.post('/api/profiles/:id/confirm-schemes', (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const { schemeIds, lang } = req.body ?? {};
    const language: Language = lang === 'en' ? 'en' : 'ne';
    if (!Array.isArray(schemeIds) || schemeIds.length === 0) {
      res.status(400).json({
        error:
          language === 'ne'
            ? 'कृपया कम्तीमा एउटा भत्ता वा योजना छान्नुहोस्।'
            : 'Please select at least one allowance or scheme to confirm.',
      });
      return;
    }

    const schemes = listGovernmentSchemes(false);
    const validIds = schemeIds.filter(
      (id): id is string => typeof id === 'string' && schemes.some((s) => s.id === id)
    );
    if (validIds.length === 0) {
      res.status(400).json({ error: 'Selected scheme IDs are invalid.' });
      return;
    }

    const compatibility = checkSchemeSelectionCompatibility(validIds, schemes, language);
    if (!compatibility.valid) {
      res.status(400).json({
        error: compatibility.conflicts[0].message,
        conflicts: compatibility.conflicts,
      });
      return;
    }

    try {
      const profile = getProfileById(req.params.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      const application = confirmSelectedSchemesForProfile({
        profileId: req.params.id,
        userId: req.authUser?.id ?? null,
        schemeIds: validIds,
      });
      const requiredDocuments = getRequiredDocumentsForSelection(profile, validIds, schemes);
      res.status(201).json({ application, requiredDocuments });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'Please sign in as the profile owner.' });
        return;
      }
      throw err;
    }
  });

  app.post('/api/profiles/:id/apply', (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const { schemeId } = req.body ?? {};
    const schemes = listGovernmentSchemes(false);
    if (!schemeId || !schemes.some((s) => s.id === schemeId)) {
      res.status(400).json({ error: 'Valid schemeId is required.' });
      return;
    }

    try {
      const updated = markSchemeApplied(req.params.id, schemeId, req.authUser?.id ?? null);
      if (!updated) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      res.json({ profile: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({
          error: 'Please sign in as the profile owner to update application status.',
        });
        return;
      }
      throw err;
    }
  });

  app.delete('/api/profiles/:id/apply/:schemeId', (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    try {
      const updated = unmarkSchemeApplied(
        req.params.id,
        req.params.schemeId,
        req.authUser?.id ?? null
      );
      if (!updated) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      res.json({ profile: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({
          error: 'Please sign in as the profile owner to update application status.',
        });
        return;
      }
      throw err;
    }
  });

  // Part 5 & 6: Applications, Encrypted Document Uploads & Verification Submission
  app.get('/api/applications', requireAuth, (req: AuthedRequest, res) => {
    const applications = listApplicationsForUser(req.authUser!.id);
    res.json({ applications });
  });

  app.get('/api/applications/:id', requireAuth, (req: AuthedRequest, res) => {
    const application = getApplicationById(req.params.id);
    if (!application) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    const isStaff =
      req.authUser!.role === 'admin' || req.authUser!.role === 'verification_officer';
    if (!isStaff && application.userId !== req.authUser!.id) {
      res.status(403).json({ error: 'You do not have permission to view this application.' });
      return;
    }
    const profile = getProfileById(application.profileId);
    const schemes = listGovernmentSchemes(true);
    const requiredDocuments = getRequiredDocumentsForSelection(
      profile,
      application.selectedSchemeIds,
      schemes
    );
    res.json({ application, profile, requiredDocuments });
  });

  app.post(
    '/api/applications/:id/documents',
    requireAuth,
    uploadAndWriteRateLimiter,
    (req: AuthedRequest, res, next) => {
      upload.single('file')(req, res, (err) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ error: 'File size must be 5 MB or smaller.' });
            return;
          }
          if (err instanceof Error && err.message === 'INVALID_FILE_TYPE') {
            res.status(400).json({ error: 'Only PDF, JPG, JPEG, and PNG files are allowed.' });
            return;
          }
          next(err);
          return;
        }
        next();
      });
    },
    async (req: AuthedRequest, res) => {
      if (!verifySameOriginForCookieMutation(req)) {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }

      const application = getApplicationById(req.params.id);
      if (!application) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }
      if (application.userId && application.userId !== req.authUser!.id) {
        res.status(403).json({ error: 'Forbidden: you do not own this application.' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Please select a file to upload.' });
        return;
      }

      const docType = String(req.body?.docType || 'supporting_other') as DocumentType;
      const magicCheck = validateFileMagicBytes(
        req.file.buffer,
        req.file.mimetype,
        req.file.originalname
      );

      if (!magicCheck.valid || !magicCheck.detectedMime) {
        runConsistencyChecksForApp(application.id, [
          magicCheck.reason || 'Invalid file signature detected.',
        ]);
        res.status(400).json({
          error:
            magicCheck.reason ||
            'Uploaded file failed security format validation. Please upload an authentic PDF, JPG, or PNG.',
        });
        return;
      }

      // Bind application ownership if previously anonymous
      if (!application.userId) {
        db.prepare('UPDATE applications SET user_id = ? WHERE id = ?').run(
          req.authUser!.id,
          application.id
        );
      }

      const ocrSummary = await extractDocumentOcrSummary({
        buffer: req.file.buffer,
        mimeType: magicCheck.detectedMime,
        docType,
      });

      const savedDoc: VerificationDocumentRecord = saveEncryptedDocument({
        applicationId: application.id,
        userId: req.authUser!.id,
        docType,
        originalFilename: req.file.originalname,
        mimeType: magicCheck.detectedMime,
        buffer: req.file.buffer,
        ocrSummary,
      });

      const fraudFlags = runConsistencyChecksForApp(application.id);
      const updatedApp = getApplicationById(application.id)!;
      res.status(201).json({
        document: savedDoc,
        application: updatedApp,
        fraudFlags,
      });
    }
  );

  app.get('/api/documents/:docId', requireAuth, (req: AuthedRequest, res) => {
    const docRecord = getDocumentRecordById(req.params.docId);
    if (!docRecord) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const application = getApplicationById(docRecord.applicationId);
    const isStaff =
      req.authUser!.role === 'admin' || req.authUser!.role === 'verification_officer';
    const isOwner =
      docRecord.userId === req.authUser!.id || application?.userId === req.authUser!.id;

    if (!isStaff && !isOwner) {
      res.status(403).json({ error: 'Forbidden: authorized owner or verification staff only.' });
      return;
    }

    const decrypted = readDecryptedDocumentBytes(docRecord.id);
    if (!decrypted) {
      res.status(404).json({ error: 'Encrypted document file missing.' });
      return;
    }

    recordAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: req.authUser!.role,
      action: 'DOCUMENT_ACCESSED',
      targetType: 'verification_document',
      targetId: docRecord.id,
    });

    res.setHeader('Content-Type', decrypted.record.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${decrypted.record.originalFilename}"`
    );
    res.send(decrypted.buffer);
  });

  app.post('/api/applications/:id/submit', requireAuth, (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const application = getApplicationById(req.params.id);
    if (!application) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    if (application.userId && application.userId !== req.authUser!.id) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }

    if (!application.userId) {
      db.prepare('UPDATE applications SET user_id = ? WHERE id = ?').run(
        req.authUser!.id,
        application.id
      );
    }

    const fraudFlags = runConsistencyChecksForApp(application.id);
    const submitted = submitApplicationForReview({
      applicationId: application.id,
      fraudFlags,
      actorUserId: req.authUser!.id,
    });
    res.json({ application: submitted, fraudFlags });
  });

  app.post('/api/applications/:id/appeal', requireAuth, (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const { appealNote } = req.body ?? {};
    if (!appealNote || typeof appealNote !== 'string' || appealNote.trim().length < 5) {
      res.status(400).json({ error: 'Please write a short explanation or correction note.' });
      return;
    }
    try {
      const updated = submitApplicationAppeal({
        applicationId: req.params.id,
        userId: req.authUser!.id,
        appealNote,
      });
      res.json({ application: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }
      res.status(404).json({ error: 'Application not found.' });
    }
  });

  // Part 7 & 11: Personal Dashboard Summary, Grievances, Notifications & DSAR
  app.get('/api/dashboard/summary', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const schemes = listGovernmentSchemes(false);
    const profiles = listProfilesForUser(user.id).map((p) => ({
      profile: p,
      summary: matchSchemes(p, schemes),
    }));
    const applications = listApplicationsForUser(user.id);
    const payments = listPaymentsForUser(user.id);
    const notifications = listNotificationsForUser(user.id);
    const grievances = listGrievancesForUser(user.id);
    const unreadCount = notifications.filter((n) => !n.readAt).length;

    res.json({
      user,
      profiles,
      applications,
      payments,
      notifications,
      grievances,
      unreadCount,
    });
  });

  app.get('/api/grievances', requireAuth, (req: AuthedRequest, res) => {
    res.json({ grievances: listGrievancesForUser(req.authUser!.id) });
  });

  app.post('/api/grievances', requireAuth, uploadAndWriteRateLimiter, (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const { category, subject, description, applicationId } = req.body ?? {};
    const validCategories: GrievanceCategory[] = [
      'delayed_application',
      'incorrect_information',
      'rejection_dispute',
      'payment_issue',
      'accessibility_help',
      'other',
    ];
    const cleanCategory: GrievanceCategory = validCategories.includes(category)
      ? category
      : 'other';

    if (!subject || typeof subject !== 'string' || subject.trim().length < 3) {
      res.status(400).json({ error: 'Please enter a short grievance subject.' });
      return;
    }
    if (!description || typeof description !== 'string' || description.trim().length < 10) {
      res.status(400).json({ error: 'Please describe your issue (at least 10 characters).' });
      return;
    }

    let linkedAppId: string | null = null;
    if (applicationId && typeof applicationId === 'string') {
      const app = getApplicationById(applicationId);
      if (!app || (app.userId && app.userId !== req.authUser!.id)) {
        res.status(403).json({ error: 'Invalid or unauthorized application reference.' });
        return;
      }
      linkedAppId = app.id;
    }

    const grievance = createGrievance({
      userId: req.authUser!.id,
      applicationId: linkedAppId,
      category: cleanCategory,
      subject,
      description,
    });
    res.status(201).json({ grievance });
  });

  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const notifications = listNotificationsForUser(req.authUser!.id);
    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.readAt).length,
    });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    markNotificationRead(req.params.id, req.authUser!.id);
    res.json({ ok: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    markAllNotificationsRead(req.authUser!.id);
    res.json({ ok: true });
  });

  app.get('/api/account/export', requireAuth, (req: AuthedRequest, res) => {
    const bundle = exportUserDataBundle(req.authUser!.id);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="haq-my-data-export.json"');
    res.send(JSON.stringify(bundle, null, 2));
  });

  app.post('/api/account/delete', requireAuth, (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    deleteOrAnonymizeUserData(req.authUser!.id);
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  // Part 10: Admin & Verification Officer Portal
  app.post('/api/admin/bootstrap', authRateLimiter, (req, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    if (hasAnyAdminAccount()) {
      res.status(409).json({
        error: 'An admin account has already been configured. Please log in normally.',
      });
      return;
    }

    const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    const { fullName, identifier, password, passcode } = req.body ?? {};
    if (configuredPasscode) {
      const provided = String(passcode || '');
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(configuredPasscode, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid admin setup passcode.' });
        return;
      }
    }

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter the admin full name.' });
      return;
    }
    if (!identifier || typeof identifier !== 'string' || identifier.trim().length < 4) {
      res.status(400).json({ error: 'Please enter a valid admin email or mobile identifier.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
      return;
    }

    const result = bootstrapAdminAccount({ fullName, identifier, password });
    setSessionCookie(res, req, result.token);
    res.status(201).json(result);
  });

  app.get(
    '/api/admin/stats',
    requireRole(['admin', 'verification_officer']),
    (_req, res) => {
      res.json({ stats: getAdminStatsSummary() });
    }
  );

  app.get(
    '/api/admin/applications',
    requireRole(['admin', 'verification_officer']),
    (req, res) => {
      const status = typeof req.query.status === 'string' && req.query.status !== 'all'
        ? req.query.status
        : undefined;
      const apps = listAllApplicationsForAdmin(status);
      const enriched = apps.map((a) => ({
        ...a,
        profile: getProfileById(a.profileId),
      }));
      res.json({ applications: enriched });
    }
  );

  app.post(
    '/api/admin/applications/:id/review',
    requireRole(['admin', 'verification_officer']),
    (req: AuthedRequest, res) => {
      if (!verifySameOriginForCookieMutation(req)) {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
      const { decision, notes, rejectionReason, documentStatuses, resolvedFlags } = req.body ?? {};
      const validDecisions: VerificationStatus[] = [
        'under_review',
        'additional_info_required',
        'verified',
        'rejected_with_reason',
      ];
      if (!validDecisions.includes(decision)) {
        res.status(400).json({ error: 'Invalid verification decision.' });
        return;
      }
      if (decision === 'rejected_with_reason' && (!rejectionReason || String(rejectionReason).trim().length < 5)) {
        res.status(400).json({ error: 'Please provide a clear reason when rejecting an application.' });
        return;
      }

      try {
        const updated = reviewApplicationByOfficer({
          applicationId: req.params.id,
          reviewerId: req.authUser!.id,
          reviewerRole: req.authUser!.role,
          decision,
          notes,
          rejectionReason,
          documentStatuses,
          resolvedFlags: Boolean(resolvedFlags),
        });
        res.json({ application: updated });
      } catch {
        res.status(404).json({ error: 'Application not found.' });
      }
    }
  );

  app.get(
    '/api/admin/schemes',
    requireRole(['admin', 'verification_officer']),
    (_req, res) => {
      res.json({ schemes: listGovernmentSchemes(true) });
    }
  );

  app.post('/api/admin/schemes', requireRole(['admin']), (req: AuthedRequest, res) => {
    const scheme = req.body?.scheme as WelfareScheme | undefined;
    if (!scheme || !scheme.id || !scheme.name?.en) {
      res.status(400).json({ error: 'Valid scheme payload with id and name is required.' });
      return;
    }
    upsertGovernmentScheme(scheme);
    recordAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: 'admin',
      action: 'SCHEME_CREATED_OR_UPDATED',
      targetType: 'government_scheme',
      targetId: scheme.id,
      details: { active: scheme.active, is_verified: scheme.is_verified },
    });
    res.status(201).json({ schemes: listGovernmentSchemes(true) });
  });

  app.put('/api/admin/schemes/:id', requireRole(['admin']), (req: AuthedRequest, res) => {
    const scheme = req.body?.scheme as WelfareScheme | undefined;
    if (!scheme || scheme.id !== req.params.id) {
      res.status(400).json({ error: 'Scheme ID mismatch.' });
      return;
    }
    upsertGovernmentScheme(scheme);
    recordAuditLog({
      actorUserId: req.authUser!.id,
      actorRole: 'admin',
      action: 'SCHEME_UPDATED',
      targetType: 'government_scheme',
      targetId: scheme.id,
      details: { active: scheme.active, is_verified: scheme.is_verified },
    });
    res.json({ schemes: listGovernmentSchemes(true) });
  });

  app.get(
    '/api/admin/payments',
    requireRole(['admin', 'verification_officer']),
    (_req, res) => {
      res.json({ payments: listAllPaymentsForAdmin() });
    }
  );

  app.put('/api/admin/payments/:id', requireRole(['admin']), (req: AuthedRequest, res) => {
    const {
      approvedAmount,
      lastPaymentDate,
      nextExpectedPaymentDate,
      authorityConfirmed,
      paymentStatus,
      notes,
    } = req.body ?? {};
    const validStatuses: PaymentStatus[] = [
      'not_yet_approved',
      'application_submitted',
      'under_review',
      'approved',
      'payment_scheduled',
      'payment_processed',
      'payment_delayed',
    ];
    if (!validStatuses.includes(paymentStatus)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }

    const updated = updatePaymentRecordByAdmin({
      paymentId: req.params.id,
      adminUserId: req.authUser!.id,
      approvedAmount:
        approvedAmount !== undefined && approvedAmount !== null && approvedAmount !== ''
          ? Number(approvedAmount)
          : null,
      lastPaymentDate: lastPaymentDate || null,
      nextExpectedPaymentDate: nextExpectedPaymentDate || null,
      authorityConfirmed: Boolean(authorityConfirmed),
      paymentStatus,
      notes,
    });
    if (!updated) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }
    res.json({ payment: updated });
  });

  app.get('/api/admin/users', requireRole(['admin']), (_req, res) => {
    res.json({ users: listAllUsersForAdmin() });
  });

  app.post('/api/admin/users', requireRole(['admin']), (req: AuthedRequest, res) => {
    const { fullName, identifier, password, role, preferredLang } = req.body ?? {};
    if (!fullName || !identifier || !password || String(password).length < 8) {
      res.status(400).json({ error: 'Full name, identifier, and 8+ character password are required.' });
      return;
    }
    const targetRole: UserRole =
      role === 'admin' || role === 'verification_officer' ? role : 'citizen';
    try {
      const created = createUserAccount({
        fullName: String(fullName),
        identifier: String(identifier),
        password: String(password),
        preferredLang: preferredLang === 'en' ? 'en' : 'ne',
        role: targetRole,
        consentGiven: true,
      });
      recordAuditLog({
        actorUserId: req.authUser!.id,
        actorRole: 'admin',
        action: 'STAFF_OR_USER_CREATED',
        targetType: 'user',
        targetId: created.user.id,
        details: { role: targetRole },
      });
      res.status(201).json({ user: created.user });
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_EXISTS') {
        res.status(409).json({ error: 'An account with this identifier already exists.' });
        return;
      }
      throw err;
    }
  });

  app.put('/api/admin/users/:id/role', requireRole(['admin']), (req: AuthedRequest, res) => {
    const { role } = req.body ?? {};
    if (role !== 'citizen' && role !== 'verification_officer' && role !== 'admin') {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }
    const updated = updateUserRole(req.params.id, role, req.authUser!.id);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  });

  app.post('/api/admin/users/:id/reset-code', requireRole(['admin']), (req: AuthedRequest, res) => {
    if (!verifySameOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const issued = issueAdminPasswordResetCode({
      targetUserId: req.params.id,
      adminUserId: req.authUser!.id,
    });
    if (!issued) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json(issued);
  });

  app.get(
    '/api/admin/grievances',
    requireRole(['admin', 'verification_officer']),
    (_req, res) => {
      res.json({ grievances: listAllGrievancesForAdmin() });
    }
  );

  app.put(
    '/api/admin/grievances/:id',
    requireRole(['admin', 'verification_officer']),
    (req: AuthedRequest, res) => {
      if (!verifySameOriginForCookieMutation(req)) {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
      const { status, officerResponse } = req.body ?? {};
      const validStatuses: GrievanceStatus[] = ['submitted', 'in_review', 'resolved', 'closed'];
      if (!validStatuses.includes(status)) {
        res.status(400).json({ error: 'Invalid grievance status.' });
        return;
      }
      if (!officerResponse || typeof officerResponse !== 'string' || officerResponse.trim().length < 3) {
        res.status(400).json({ error: 'Please enter a response note for the citizen.' });
        return;
      }
      const updated = respondToGrievance({
        grievanceId: req.params.id,
        officerUserId: req.authUser!.id,
        officerRole: req.authUser!.role,
        status,
        officerResponse,
      });
      if (!updated) {
        res.status(404).json({ error: 'Grievance not found.' });
        return;
      }
      res.json({ grievance: updated });
    }
  );

  app.get('/api/admin/audit-logs', requireRole(['admin']), (_req, res) => {
    res.json({ logs: listAuditLogs(150) });
  });

  // Pre-filled PDF download (Module 5.5)
  app.get('/api/profiles/:id/schemes/:schemeId/pdf', async (req, res, next) => {
    try {
      const profile = getProfileById(req.params.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      const schemes = listGovernmentSchemes(true);
      const scheme = schemes.find((s) => s.id === req.params.schemeId);
      if (!scheme) {
        res.status(404).json({ error: 'Scheme not found.' });
        return;
      }

      const summary = matchSchemes(profile, [scheme]);
      const match = summary.all[0];
      const office = findOfficeForDistrict(profile.district);
      const buffer = await generateSchemeApplicationPdf({ profile, match, office });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="haq-${scheme.id}-${profile.id.slice(0, 8)}.pdf"`
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  // Family Summary PDF download (Module 4.5)
  app.get('/api/profiles/:id/summary-pdf', async (req, res, next) => {
    try {
      const profile = getProfileById(req.params.id);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      const summary = matchSchemes(profile, listGovernmentSchemes(false));
      const office = findOfficeForDistrict(profile.district);
      const buffer = await generateFamilySummaryPdf({ profile, summary, office });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="haq-summary-${profile.id.slice(0, 8)}.pdf"`
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  // Grounded AI Explanation (Module 5.1)
  app.post('/api/ai/explain', uploadAndWriteRateLimiter, async (req, res, next) => {
    try {
      const { profileId, schemeId, lang } = req.body ?? {};
      const schemes = listGovernmentSchemes(true);
      const scheme = schemes.find((s) => s.id === schemeId);
      if (!scheme) {
        res.status(404).json({ error: 'Scheme not found.' });
        return;
      }
      const language: Language = lang === 'en' ? 'en' : 'ne';
      const profile = profileId ? getProfileById(String(profileId)) : null;
      const match = profile ? matchSchemes(profile, [scheme]).all[0] : null;

      const result = await generateGroundedExplanation({
        profile,
        match,
        scheme,
        lang: language,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Grounded Ask-a-Question Chat (Module 6)
  app.post('/api/ai/chat', uploadAndWriteRateLimiter, async (req, res, next) => {
    try {
      const { question, schemeId, lang } = req.body ?? {};
      if (!question || typeof question !== 'string' || question.trim().length < 2) {
        res.status(400).json({ error: 'Please type a question first.' });
        return;
      }
      const language: Language = lang === 'en' ? 'en' : 'ne';
      const schemes = listGovernmentSchemes(false);
      const activeScheme = schemeId
        ? schemes.find((s) => s.id === String(schemeId)) || null
        : null;

      const result = await answerGroundedQuestion({
        question: question.trim().slice(0, 500),
        schemes,
        activeScheme,
        lang: language,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Feedback endpoint (Module 8.4)
  app.post('/api/feedback', (req: AuthedRequest, res) => {
    const { message } = req.body ?? {};
    if (!message || typeof message !== 'string' || message.trim().length < 3) {
      res.status(400).json({ error: 'Please write a short feedback message.' });
      return;
    }
    saveFeedback(message, req.authUser?.id ?? null);
    res.status(201).json({ ok: true });
  });

  // Global friendly error handler (zero stack traces exposed)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({
      error: 'Something went wrong on our server. Please try again in a moment.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Haq server listening on http://localhost:${PORT}`);
  });
}

startServer();
