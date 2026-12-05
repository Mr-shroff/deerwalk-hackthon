import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  decryptBuffer,
  encryptBuffer,
  encryptText,
  maskIdNumber,
  sha256Buffer,
} from './crypto.js';
import { getProvinceForDistrict } from '../src/shared/i18n.js';
import { matchSchemes } from '../src/shared/rulesEngine.js';
import type {
  ApplicationRecord,
  ApplicationStatusHistoryRecord,
  AppliedSchemeRecord,
  AuditLogRecord,
  AuthUser,
  CitizenshipStatus,
  CitizenProfile,
  CitizenProfileInput,
  DisabilityCardColor,
  DisabilityCategory,
  DocumentOcrSummary,
  DocumentType,
  EducationStatus,
  FraudFlag,
  GrievanceCategory,
  GrievanceRecord,
  GrievanceStatus,
  HouseholdMember,
  HousingCondition,
  Language,
  NotificationRecord,
  PaymentRecord,
  PaymentStatus,
  UserRole,
  VerificationDocumentRecord,
  VerificationStatus,
  WelfareScheme,
} from '../src/shared/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'haq.db');
const PROFILES_JSON_PATH = path.join(DATA_DIR, 'profiles.json');
const SCHEMES_JSON_PATH = path.join(DATA_DIR, 'schemes.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true, mode: 0o700 });
}

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  -- 1. users (extended with role, consent tracking, soft-delete)
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    identifier TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    preferred_lang TEXT NOT NULL DEFAULT 'ne',
    role TEXT NOT NULL DEFAULT 'citizen',
    consent_given_at TEXT,
    consent_version TEXT DEFAULT 'v1',
    deleted_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  -- Backwards-compatible profiles table preserved alongside extended normalized entities
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    age INTEGER NOT NULL,
    gender TEXT NOT NULL,
    marital_status TEXT NOT NULL,
    occupation TEXT NOT NULL,
    monthly_income INTEGER NOT NULL,
    disability TEXT NOT NULL,
    district TEXT NOT NULL,
    applied_schemes_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  -- 2. user_profiles (extended personal, location, consent, encrypted ID)
  CREATE TABLE IF NOT EXISTS user_profiles (
    profile_id TEXT PRIMARY KEY,
    user_id TEXT,
    full_legal_name TEXT NOT NULL,
    age INTEGER NOT NULL,
    date_of_birth TEXT,
    gender TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'Nepal',
    province TEXT NOT NULL DEFAULT 'Bagmati',
    district TEXT NOT NULL,
    municipality TEXT,
    ward_number TEXT,
    permanent_address TEXT,
    current_address TEXT,
    mobile_number TEXT,
    email TEXT,
    citizenship_number_enc TEXT,
    citizenship_number_masked TEXT,
    disability_status TEXT NOT NULL,
    is_senior_citizen INTEGER NOT NULL DEFAULT 0,
    other_eligibility_category TEXT,
    consent_given INTEGER NOT NULL DEFAULT 0,
    consent_timestamp TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 3. family_information
  CREATE TABLE IF NOT EXISTS family_information (
    profile_id TEXT PRIMARY KEY,
    family_size INTEGER DEFAULT 1,
    dependents_count INTEGER DEFAULT 0,
    marital_status TEXT NOT NULL,
    is_widow_or_widower INTEGER NOT NULL DEFAULT 0,
    is_single_woman INTEGER NOT NULL DEFAULT 0,
    is_orphan_or_vulnerable_child INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 4. employment_information
  CREATE TABLE IF NOT EXISTS employment_information (
    profile_id TEXT PRIMARY KEY,
    employment_status TEXT,
    occupation TEXT NOT NULL,
    occupation_other TEXT,
    receives_other_allowances INTEGER NOT NULL DEFAULT 0,
    other_allowances_detail TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 5. financial_information
  CREATE TABLE IF NOT EXISTS financial_information (
    profile_id TEXT PRIMARY KEY,
    no_income INTEGER NOT NULL DEFAULT 0,
    individual_monthly_income INTEGER NOT NULL DEFAULT 0,
    household_no_income INTEGER NOT NULL DEFAULT 0,
    household_monthly_income INTEGER DEFAULT 0,
    financial_notes TEXT,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 6. government_schemes
  CREATE TABLE IF NOT EXISTS government_schemes (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_ne TEXT NOT NULL,
    simple_name_en TEXT NOT NULL,
    simple_name_ne TEXT NOT NULL,
    category TEXT NOT NULL,
    government_level TEXT NOT NULL DEFAULT 'federal',
    province_coverage TEXT NOT NULL DEFAULT 'All Nepal',
    target_beneficiaries_en TEXT NOT NULL,
    target_beneficiaries_ne TEXT NOT NULL,
    description_en TEXT NOT NULL,
    description_ne TEXT NOT NULL,
    benefit_amount INTEGER NOT NULL,
    benefit_period TEXT NOT NULL,
    payment_frequency_en TEXT NOT NULL,
    payment_frequency_ne TEXT NOT NULL,
    duration_en TEXT NOT NULL,
    duration_ne TEXT NOT NULL,
    documents_json TEXT NOT NULL,
    required_doc_types_json TEXT NOT NULL DEFAULT '[]',
    application_steps_json TEXT NOT NULL,
    grievance_steps_json TEXT NOT NULL,
    form_name TEXT NOT NULL,
    helpline TEXT NOT NULL,
    official_source TEXT NOT NULL,
    official_url TEXT NOT NULL,
    last_verified_date TEXT NOT NULL,
    is_verified INTEGER NOT NULL DEFAULT 1,
    active INTEGER NOT NULL DEFAULT 1,
    incompatible_with_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  -- 7. scheme_eligibility_rules
  CREATE TABLE IF NOT EXISTS scheme_eligibility_rules (
    scheme_id TEXT PRIMARY KEY,
    criteria_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (scheme_id) REFERENCES government_schemes(id) ON DELETE CASCADE
  );

  -- 8. scheme_recommendations
  CREATE TABLE IF NOT EXISTS scheme_recommendations (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL,
    scheme_id TEXT NOT NULL,
    tier TEXT NOT NULL,
    annual_value INTEGER NOT NULL,
    reasons_json TEXT NOT NULL,
    missing_json TEXT NOT NULL,
    potential_notes_json TEXT NOT NULL DEFAULT '{}',
    evaluated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 9. user_selected_schemes
  CREATE TABLE IF NOT EXISTS user_selected_schemes (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL,
    user_id TEXT,
    scheme_id TEXT NOT NULL,
    selected_at TEXT NOT NULL,
    UNIQUE(profile_id, scheme_id),
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 10. applications
  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL,
    user_id TEXT,
    applicant_name TEXT NOT NULL,
    district TEXT NOT NULL,
    province TEXT,
    selected_schemes_json TEXT NOT NULL DEFAULT '[]',
    verification_status TEXT NOT NULL DEFAULT 'not_submitted',
    fraud_flags_json TEXT NOT NULL DEFAULT '[]',
    reviewer_note TEXT,
    rejection_reason TEXT,
    appeal_note TEXT,
    appealed_at TEXT,
    submitted_at TEXT,
    reviewed_at TEXT,
    reviewed_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 11. verification_documents (AES-256-GCM encrypted files outside public static dir)
  CREATE TABLE IF NOT EXISTS verification_documents (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    user_id TEXT,
    doc_type TEXT NOT NULL,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    encrypted_storage_path TEXT NOT NULL,
    file_sha256 TEXT NOT NULL,
    iv_hex TEXT NOT NULL,
    auth_tag_hex TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'uploaded',
    reviewer_note TEXT,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  -- 12. verification_reviews
  CREATE TABLE IF NOT EXISTS verification_reviews (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    reviewer_id TEXT NOT NULL,
    decision TEXT NOT NULL,
    notes TEXT,
    fraud_flags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  -- 13. allowance_profiles
  CREATE TABLE IF NOT EXISTS allowance_profiles (
    profile_id TEXT PRIMARY KEY,
    user_id TEXT,
    registration_status TEXT NOT NULL DEFAULT 'registered',
    verification_status TEXT NOT NULL DEFAULT 'not_submitted',
    recommended_count INTEGER NOT NULL DEFAULT 0,
    selected_count INTEGER NOT NULL DEFAULT 0,
    approved_count INTEGER NOT NULL DEFAULT 0,
    pending_count INTEGER NOT NULL DEFAULT 0,
    rejected_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 14. payment_records
  CREATE TABLE IF NOT EXISTS payment_records (
    id TEXT PRIMARY KEY,
    application_id TEXT,
    profile_id TEXT NOT NULL,
    user_id TEXT,
    scheme_id TEXT NOT NULL,
    allowance_name TEXT NOT NULL,
    approved_amount INTEGER,
    payment_frequency TEXT NOT NULL,
    last_payment_date TEXT,
    next_expected_payment_date TEXT,
    authority_confirmed INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'not_yet_approved',
    notes TEXT,
    updated_at TEXT NOT NULL
  );

  -- 15. notifications
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  -- 16. audit_logs (never logs sensitive PII or ID numbers)
  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_user_id TEXT,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  -- 17. household_members
  CREATE TABLE IF NOT EXISTS household_members (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL,
    name TEXT NOT NULL,
    relationship TEXT NOT NULL,
    age INTEGER,
    is_dependent INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
  );

  -- 18. application_status_history
  CREATE TABLE IF NOT EXISTS application_status_history (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT,
    changed_by_role TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  -- 19. grievances
  CREATE TABLE IF NOT EXISTS grievances (
    id TEXT PRIMARY KEY,
    reference_number TEXT NOT NULL,
    user_id TEXT NOT NULL,
    application_id TEXT,
    category TEXT NOT NULL,
    subject TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted',
    officer_response TEXT,
    responded_by TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  -- 20. password_reset_tokens
  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Ensure columns exist if upgrading an older data/haq.db created before this schema expansion
function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('users', 'role', "TEXT NOT NULL DEFAULT 'citizen'");
ensureColumn('users', 'consent_given_at', 'TEXT');
ensureColumn('users', 'consent_version', "TEXT DEFAULT 'v1'");
ensureColumn('users', 'deleted_at', 'TEXT');

ensureColumn('user_profiles', 'citizenship_status', 'TEXT');
ensureColumn('user_profiles', 'education_status', 'TEXT');
ensureColumn('user_profiles', 'housing_condition', 'TEXT');
ensureColumn('user_profiles', 'disability_category', 'TEXT');
ensureColumn('user_profiles', 'has_disability_card', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('user_profiles', 'disability_card_color', 'TEXT');

ensureColumn('government_schemes', 'country', "TEXT NOT NULL DEFAULT 'Nepal'");
ensureColumn('government_schemes', 'effective_date', 'TEXT');
ensureColumn('government_schemes', 'processing_info_json', "TEXT NOT NULL DEFAULT '{}'");

ensureColumn('applications', 'reference_number', 'TEXT');
ensureColumn('verification_documents', 'ocr_summary_json', 'TEXT');

// --- Scheme Sync & Management ---

function mapDbSchemeRow(
  row: Record<string, unknown>,
  criteriaJsonStr: string | undefined
): WelfareScheme {
  const parseJson = <T,>(raw: unknown, fallback: T): T => {
    try {
      return JSON.parse(String(raw || ''));
    } catch {
      return fallback;
    }
  };
  return {
    id: String(row.id),
    name: { en: String(row.name_en), ne: String(row.name_ne) },
    simple_name: { en: String(row.simple_name_en), ne: String(row.simple_name_ne) },
    category: String(row.category) as WelfareScheme['category'],
    government_level: String(row.government_level) as WelfareScheme['government_level'],
    country: row.country ? String(row.country) : 'Nepal',
    province_coverage: String(row.province_coverage),
    target_beneficiaries: {
      en: String(row.target_beneficiaries_en),
      ne: String(row.target_beneficiaries_ne),
    },
    description: { en: String(row.description_en), ne: String(row.description_ne) },
    benefit_amount: Number(row.benefit_amount),
    benefit_period: String(row.benefit_period) as WelfareScheme['benefit_period'],
    payment_frequency: {
      en: String(row.payment_frequency_en),
      ne: String(row.payment_frequency_ne),
    },
    duration: { en: String(row.duration_en), ne: String(row.duration_ne) },
    processing_info: parseJson(row.processing_info_json, undefined),
    effective_date: row.effective_date ? String(row.effective_date) : undefined,
    criteria: parseJson(criteriaJsonStr, {}),
    required_document_types: parseJson(row.required_doc_types_json, []),
    documents: parseJson(row.documents_json, { en: [], ne: [] }),
    application_steps: parseJson(row.application_steps_json, { en: [], ne: [] }),
    grievance_steps: parseJson(row.grievance_steps_json, { en: [], ne: [] }),
    form_name: String(row.form_name),
    helpline: String(row.helpline),
    official_source: String(row.official_source),
    official_url: String(row.official_url),
    last_verified_date: String(row.last_verified_date),
    is_verified: Boolean(row.is_verified),
    active: Boolean(row.active),
    incompatible_with: parseJson(row.incompatible_with_json, []),
  };
}

export function upsertGovernmentScheme(scheme: WelfareScheme): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO government_schemes (
      id, name_en, name_ne, simple_name_en, simple_name_ne, category,
      government_level, country, province_coverage, target_beneficiaries_en, target_beneficiaries_ne,
      description_en, description_ne, benefit_amount, benefit_period,
      payment_frequency_en, payment_frequency_ne, duration_en, duration_ne,
      processing_info_json, effective_date,
      documents_json, required_doc_types_json, application_steps_json, grievance_steps_json,
      form_name, helpline, official_source, official_url, last_verified_date,
      is_verified, active, incompatible_with_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name_en=excluded.name_en, name_ne=excluded.name_ne,
      simple_name_en=excluded.simple_name_en, simple_name_ne=excluded.simple_name_ne,
      category=excluded.category, government_level=excluded.government_level,
      country=excluded.country,
      province_coverage=excluded.province_coverage,
      target_beneficiaries_en=excluded.target_beneficiaries_en,
      target_beneficiaries_ne=excluded.target_beneficiaries_ne,
      description_en=excluded.description_en, description_ne=excluded.description_ne,
      benefit_amount=excluded.benefit_amount, benefit_period=excluded.benefit_period,
      payment_frequency_en=excluded.payment_frequency_en,
      payment_frequency_ne=excluded.payment_frequency_ne,
      duration_en=excluded.duration_en, duration_ne=excluded.duration_ne,
      processing_info_json=excluded.processing_info_json,
      effective_date=excluded.effective_date,
      documents_json=excluded.documents_json,
      required_doc_types_json=excluded.required_doc_types_json,
      application_steps_json=excluded.application_steps_json,
      grievance_steps_json=excluded.grievance_steps_json,
      form_name=excluded.form_name, helpline=excluded.helpline,
      official_source=excluded.official_source, official_url=excluded.official_url,
      last_verified_date=excluded.last_verified_date,
      is_verified=excluded.is_verified, active=excluded.active,
      incompatible_with_json=excluded.incompatible_with_json,
      updated_at=excluded.updated_at`
  ).run(
    scheme.id,
    scheme.name.en,
    scheme.name.ne,
    scheme.simple_name.en,
    scheme.simple_name.ne,
    scheme.category,
    scheme.government_level || 'federal',
    scheme.country || 'Nepal',
    scheme.province_coverage || 'All Nepal',
    scheme.target_beneficiaries?.en || '',
    scheme.target_beneficiaries?.ne || '',
    scheme.description.en,
    scheme.description.ne,
    Number(scheme.benefit_amount),
    scheme.benefit_period,
    scheme.payment_frequency?.en || scheme.duration.en,
    scheme.payment_frequency?.ne || scheme.duration.ne,
    scheme.duration.en,
    scheme.duration.ne,
    JSON.stringify(scheme.processing_info || {}),
    scheme.effective_date || null,
    JSON.stringify(scheme.documents),
    JSON.stringify(scheme.required_document_types || []),
    JSON.stringify(scheme.application_steps),
    JSON.stringify(scheme.grievance_steps),
    scheme.form_name,
    scheme.helpline,
    scheme.official_source || 'Government of Nepal',
    scheme.official_url,
    scheme.last_verified_date || '2026-07-15',
    scheme.is_verified === false ? 0 : 1,
    scheme.active === false ? 0 : 1,
    JSON.stringify(scheme.incompatible_with || []),
    now
  );

  db.prepare(
    `INSERT INTO scheme_eligibility_rules (scheme_id, criteria_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(scheme_id) DO UPDATE SET criteria_json=excluded.criteria_json, updated_at=excluded.updated_at`
  ).run(scheme.id, JSON.stringify(scheme.criteria || {}), now);
}

export function seedSchemesFromJson(): void {
  if (!fs.existsSync(SCHEMES_JSON_PATH)) return;
  try {
    const fileSchemes: WelfareScheme[] = JSON.parse(
      fs.readFileSync(SCHEMES_JSON_PATH, 'utf-8')
    );
    const existingRows = db
      .prepare('SELECT id FROM government_schemes')
      .all() as { id: string }[];
    const existingIds = new Set(existingRows.map((r) => r.id));

    for (const s of fileSchemes) {
      if (!existingIds.has(s.id)) {
        upsertGovernmentScheme(s);
      } else {
        const row = db
          .prepare('SELECT required_doc_types_json, processing_info_json FROM government_schemes WHERE id = ?')
          .get(s.id) as { required_doc_types_json?: string; processing_info_json?: string } | undefined;
        if (
          !row ||
          row.required_doc_types_json === '[]' ||
          (s.processing_info && (!row.processing_info_json || row.processing_info_json === '{}'))
        ) {
          upsertGovernmentScheme(s);
        }
      }
    }
  } catch (err) {
    console.error('Failed to seed schemes from JSON:', err);
  }
}

seedSchemesFromJson();

export function listGovernmentSchemes(includeInactive = false): WelfareScheme[] {
  const query = includeInactive
    ? `SELECT s.*, r.criteria_json FROM government_schemes s
       LEFT JOIN scheme_eligibility_rules r ON r.scheme_id = s.id
       ORDER BY s.government_level ASC, s.benefit_amount DESC`
    : `SELECT s.*, r.criteria_json FROM government_schemes s
       LEFT JOIN scheme_eligibility_rules r ON r.scheme_id = s.id
       WHERE s.active = 1
       ORDER BY s.government_level ASC, s.benefit_amount DESC`;
  const rows = db.prepare(query).all() as Record<string, unknown>[];
  return rows.map((r) => mapDbSchemeRow(r, r.criteria_json ? String(r.criteria_json) : '{}'));
}

// --- Audit Logging (Strictly sanitized, no PII/IDs) ---

export function recordAuditLog(params: {
  actorUserId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
}): void {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      params.actorUserId,
      params.actorRole,
      params.action,
      params.targetType,
      params.targetId,
      JSON.stringify(params.details || {}),
      new Date().toISOString()
    );
  } catch (err) {
    console.error('Failed to record audit log:', err);
  }
}

export function listAuditLogs(limit = 100): AuditLogRecord[] {
  const rows = db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as Record<string, unknown>[];
  return rows.map((r) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(String(r.details_json || '{}'));
    } catch {
      details = {};
    }
    return {
      id: String(r.id),
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      actorRole: String(r.actor_role),
      action: String(r.action),
      targetType: String(r.target_type),
      targetId: String(r.target_id),
      details,
      createdAt: String(r.created_at),
    };
  });
}

// --- Profile Mapping & Sync ---

function mapRowToProfile(row: Record<string, unknown>): CitizenProfile {
  const id = String(row.id);
  let appliedSchemes: AppliedSchemeRecord[] = [];
  try {
    appliedSchemes = JSON.parse(String(row.applied_schemes_json || '[]'));
  } catch {
    appliedSchemes = [];
  }

  const ext = db
    .prepare('SELECT * FROM user_profiles WHERE profile_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  const fam = db
    .prepare('SELECT * FROM family_information WHERE profile_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  const emp = db
    .prepare('SELECT * FROM employment_information WHERE profile_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  const fin = db
    .prepare('SELECT * FROM financial_information WHERE profile_id = ?')
    .get(id) as Record<string, unknown> | undefined;
  const selectedRows = db
    .prepare('SELECT scheme_id FROM user_selected_schemes WHERE profile_id = ?')
    .all(id) as { scheme_id: string }[];
  const memberRows = db
    .prepare('SELECT * FROM household_members WHERE profile_id = ? ORDER BY created_at ASC')
    .all(id) as Record<string, unknown>[];

  const householdMembers: HouseholdMember[] = memberRows.map((m) => ({
    id: String(m.id),
    name: String(m.name),
    relationship: String(m.relationship),
    age: m.age !== null && m.age !== undefined ? Number(m.age) : null,
    is_dependent: Boolean(m.is_dependent),
  }));

  return {
    id,
    userId: row.user_id ? String(row.user_id) : null,
    name: String(row.name),
    age: Number(row.age),
    gender: String(row.gender) as CitizenProfile['gender'],
    marital_status: String(row.marital_status) as CitizenProfile['marital_status'],
    occupation: String(row.occupation) as CitizenProfile['occupation'],
    monthly_income: Number(row.monthly_income),
    disability: String(row.disability) as CitizenProfile['disability'],
    district: String(row.district),

    date_of_birth: ext?.date_of_birth ? String(ext.date_of_birth) : undefined,
    country: ext?.country ? String(ext.country) : 'Nepal',
    province: ext?.province ? String(ext.province) : getProvinceForDistrict(String(row.district)),
    municipality: ext?.municipality ? String(ext.municipality) : undefined,
    ward_number: ext?.ward_number ? String(ext.ward_number) : undefined,
    permanent_address: ext?.permanent_address ? String(ext.permanent_address) : undefined,
    current_address: ext?.current_address ? String(ext.current_address) : undefined,
    mobile_number: ext?.mobile_number ? String(ext.mobile_number) : undefined,
    email: ext?.email ? String(ext.email) : undefined,
    citizenship_status: ext?.citizenship_status
      ? (String(ext.citizenship_status) as CitizenshipStatus)
      : undefined,
    education_status: ext?.education_status
      ? (String(ext.education_status) as EducationStatus)
      : undefined,
    housing_condition: ext?.housing_condition
      ? (String(ext.housing_condition) as HousingCondition)
      : undefined,
    disability_category: ext?.disability_category
      ? (String(ext.disability_category) as DisabilityCategory)
      : undefined,
    has_disability_card: ext ? Boolean(ext.has_disability_card) : false,
    disability_card_color: ext?.disability_card_color
      ? (String(ext.disability_card_color) as DisabilityCardColor)
      : undefined,
    citizenship_number_masked: ext?.citizenship_number_masked
      ? String(ext.citizenship_number_masked)
      : null,
    is_senior_citizen: ext ? Boolean(ext.is_senior_citizen) : Number(row.age) >= 60,
    other_eligibility_category: ext?.other_eligibility_category
      ? String(ext.other_eligibility_category)
      : undefined,
    consent_given: ext ? Boolean(ext.consent_given) : true,
    consent_timestamp: ext?.consent_timestamp ? String(ext.consent_timestamp) : undefined,

    family_size: fam?.family_size !== undefined ? Number(fam.family_size) : undefined,
    dependents_count: fam?.dependents_count !== undefined ? Number(fam.dependents_count) : undefined,
    household_members: householdMembers,
    is_widow_or_widower: fam
      ? Boolean(fam.is_widow_or_widower)
      : String(row.marital_status) === 'widowed',
    is_single_woman: fam ? Boolean(fam.is_single_woman) : false,
    is_orphan_or_vulnerable_child: fam ? Boolean(fam.is_orphan_or_vulnerable_child) : false,

    employment_status: emp?.employment_status
      ? (String(emp.employment_status) as CitizenProfile['employment_status'])
      : undefined,
    occupation_other: emp?.occupation_other ? String(emp.occupation_other) : undefined,
    receives_other_allowances: emp ? Boolean(emp.receives_other_allowances) : false,
    other_allowances_detail: emp?.other_allowances_detail
      ? String(emp.other_allowances_detail)
      : undefined,

    no_income: fin ? Boolean(fin.no_income) : Number(row.monthly_income) === 0,
    household_no_income: fin ? Boolean(fin.household_no_income) : false,
    household_monthly_income:
      fin?.household_monthly_income !== undefined && fin?.household_monthly_income !== null
        ? Number(fin.household_monthly_income)
        : undefined,
    financial_notes: fin?.financial_notes ? String(fin.financial_notes) : undefined,

    appliedSchemes,
    selectedSchemes: selectedRows.map((s) => s.scheme_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function syncExtendedProfileTables(
  profileId: string,
  userId: string | null,
  input: CitizenProfileInput,
  now: string
): void {
  const province = input.province?.trim() || getProvinceForDistrict(input.district);
  const encryptedCitizenship = input.citizenship_number?.trim()
    ? encryptText(input.citizenship_number.trim())
    : null;
  const maskedCitizenship = input.citizenship_number?.trim()
    ? maskIdNumber(input.citizenship_number.trim())
    : null;

  const existingExt = db
    .prepare('SELECT citizenship_number_enc, citizenship_number_masked FROM user_profiles WHERE profile_id = ?')
    .get(profileId) as
    | { citizenship_number_enc?: string | null; citizenship_number_masked?: string | null }
    | undefined;

  db.prepare(
    `INSERT INTO user_profiles (
      profile_id, user_id, full_legal_name, age, date_of_birth, gender, country,
      province, district, municipality, ward_number, permanent_address, current_address,
      mobile_number, email, citizenship_status, education_status, housing_condition,
      citizenship_number_enc, citizenship_number_masked,
      disability_status, disability_category, has_disability_card, disability_card_color,
      is_senior_citizen, other_eligibility_category,
      consent_given, consent_timestamp, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id) DO UPDATE SET
      user_id=COALESCE(excluded.user_id, user_profiles.user_id),
      full_legal_name=excluded.full_legal_name,
      age=excluded.age,
      date_of_birth=excluded.date_of_birth,
      gender=excluded.gender,
      country=excluded.country,
      province=excluded.province,
      district=excluded.district,
      municipality=excluded.municipality,
      ward_number=excluded.ward_number,
      permanent_address=excluded.permanent_address,
      current_address=excluded.current_address,
      mobile_number=excluded.mobile_number,
      email=excluded.email,
      citizenship_status=excluded.citizenship_status,
      education_status=excluded.education_status,
      housing_condition=excluded.housing_condition,
      citizenship_number_enc=COALESCE(excluded.citizenship_number_enc, user_profiles.citizenship_number_enc),
      citizenship_number_masked=COALESCE(excluded.citizenship_number_masked, user_profiles.citizenship_number_masked),
      disability_status=excluded.disability_status,
      disability_category=excluded.disability_category,
      has_disability_card=excluded.has_disability_card,
      disability_card_color=excluded.disability_card_color,
      is_senior_citizen=excluded.is_senior_citizen,
      other_eligibility_category=excluded.other_eligibility_category,
      consent_given=excluded.consent_given,
      consent_timestamp=COALESCE(excluded.consent_timestamp, user_profiles.consent_timestamp),
      updated_at=excluded.updated_at`
  ).run(
    profileId,
    userId,
    input.name.trim(),
    Number(input.age),
    input.date_of_birth?.trim() || null,
    input.gender,
    input.country?.trim() || 'Nepal',
    province,
    input.district.trim(),
    input.municipality?.trim() || null,
    input.ward_number?.trim() || null,
    input.permanent_address?.trim() || null,
    input.current_address?.trim() || null,
    input.mobile_number?.trim() || null,
    input.email?.trim() || null,
    input.citizenship_status || null,
    input.education_status || null,
    input.housing_condition || null,
    encryptedCitizenship ?? existingExt?.citizenship_number_enc ?? null,
    maskedCitizenship ?? existingExt?.citizenship_number_masked ?? null,
    input.disability,
    input.disability === 'none' ? null : input.disability_category || null,
    input.disability !== 'none' && input.has_disability_card ? 1 : 0,
    input.disability === 'none' ? null : input.disability_card_color || null,
    input.is_senior_citizen || Number(input.age) >= 60 ? 1 : 0,
    input.other_eligibility_category?.trim() || null,
    input.consent_given === false ? 0 : 1,
    input.consent_timestamp || (input.consent_given ? now : null),
    now,
    now
  );

  // Sync structured household_members if provided
  if (Array.isArray(input.household_members)) {
    db.prepare('DELETE FROM household_members WHERE profile_id = ?').run(profileId);
    const insMem = db.prepare(
      `INSERT INTO household_members (id, profile_id, name, relationship, age, is_dependent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const m of input.household_members.slice(0, 20)) {
      if (!m.name?.trim()) continue;
      insMem.run(
        crypto.randomUUID(),
        profileId,
        m.name.trim().slice(0, 120),
        (m.relationship || 'Family Member').trim().slice(0, 60),
        m.age !== undefined && m.age !== null && !Number.isNaN(Number(m.age)) ? Number(m.age) : null,
        m.is_dependent ? 1 : 0,
        now
      );
    }
  }

  db.prepare(
    `INSERT INTO family_information (
      profile_id, family_size, dependents_count, marital_status,
      is_widow_or_widower, is_single_woman, is_orphan_or_vulnerable_child, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id) DO UPDATE SET
      family_size=excluded.family_size, dependents_count=excluded.dependents_count,
      marital_status=excluded.marital_status, is_widow_or_widower=excluded.is_widow_or_widower,
      is_single_woman=excluded.is_single_woman,
      is_orphan_or_vulnerable_child=excluded.is_orphan_or_vulnerable_child,
      updated_at=excluded.updated_at`
  ).run(
    profileId,
    input.family_size ?? 1,
    input.dependents_count ?? 0,
    input.marital_status,
    input.is_widow_or_widower || input.marital_status === 'widowed' ? 1 : 0,
    input.is_single_woman ? 1 : 0,
    input.is_orphan_or_vulnerable_child ? 1 : 0,
    now
  );

  db.prepare(
    `INSERT INTO employment_information (
      profile_id, employment_status, occupation, occupation_other,
      receives_other_allowances, other_allowances_detail, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id) DO UPDATE SET
      employment_status=excluded.employment_status, occupation=excluded.occupation,
      occupation_other=excluded.occupation_other,
      receives_other_allowances=excluded.receives_other_allowances,
      other_allowances_detail=excluded.other_allowances_detail,
      updated_at=excluded.updated_at`
  ).run(
    profileId,
    input.employment_status || null,
    input.occupation,
    input.occupation_other?.trim() || null,
    input.receives_other_allowances ? 1 : 0,
    input.other_allowances_detail?.trim() || null,
    now
  );

  const effectiveIncome = input.no_income ? 0 : Number(input.monthly_income || 0);
  const effectiveHouseholdIncome = input.household_no_income
    ? 0
    : input.household_monthly_income ?? effectiveIncome;

  db.prepare(
    `INSERT INTO financial_information (
      profile_id, no_income, individual_monthly_income, household_no_income,
      household_monthly_income, financial_notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id) DO UPDATE SET
      no_income=excluded.no_income,
      individual_monthly_income=excluded.individual_monthly_income,
      household_no_income=excluded.household_no_income,
      household_monthly_income=excluded.household_monthly_income,
      financial_notes=excluded.financial_notes,
      updated_at=excluded.updated_at`
  ).run(
    profileId,
    input.no_income || effectiveIncome === 0 ? 1 : 0,
    effectiveIncome,
    input.household_no_income ? 1 : 0,
    effectiveHouseholdIncome,
    input.financial_notes?.trim() || null,
    now
  );

  // Evaluate and store recommendation snapshot + allowance profile summary
  const schemes = listGovernmentSchemes();
  const summary = matchSchemes({ ...input, monthly_income: effectiveIncome }, schemes);

  db.prepare('DELETE FROM scheme_recommendations WHERE profile_id = ?').run(profileId);
  const insertRec = db.prepare(
    `INSERT INTO scheme_recommendations (
      id, profile_id, scheme_id, tier, annual_value, reasons_json, missing_json, potential_notes_json, evaluated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of summary.all) {
    insertRec.run(
      crypto.randomUUID(),
      profileId,
      r.scheme.id,
      r.tier,
      r.annualValue,
      JSON.stringify(r.reasons),
      JSON.stringify(r.missing),
      JSON.stringify(r.potentialNotes),
      now
    );
  }

  const selectedCountRow = db
    .prepare('SELECT COUNT(*) as cnt FROM user_selected_schemes WHERE profile_id = ?')
    .get(profileId) as { cnt: number };
  const appRow = db
    .prepare('SELECT verification_status FROM applications WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 1')
    .get(profileId) as { verification_status?: string } | undefined;

  db.prepare(
    `INSERT INTO allowance_profiles (
      profile_id, user_id, registration_status, verification_status,
      recommended_count, selected_count, approved_count, pending_count, rejected_count, updated_at
    ) VALUES (?, ?, 'registered', ?, ?, ?, 0, 0, 0, ?)
    ON CONFLICT(profile_id) DO UPDATE SET
      user_id=COALESCE(excluded.user_id, allowance_profiles.user_id),
      recommended_count=excluded.recommended_count,
      selected_count=excluded.selected_count,
      verification_status=excluded.verification_status,
      updated_at=excluded.updated_at`
  ).run(
    profileId,
    userId,
    appRow?.verification_status || 'not_submitted',
    summary.matched.length + summary.potential.length,
    selectedCountRow?.cnt || 0,
    now
  );
}

function syncProfilesJson(): void {
  try {
    const rows = db
      .prepare('SELECT * FROM profiles ORDER BY created_at DESC LIMIT 200')
      .all() as Record<string, unknown>[];
    const profiles = rows.map(mapRowToProfile);
    fs.writeFileSync(PROFILES_JSON_PATH, JSON.stringify(profiles, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to sync profiles.json:', err);
  }
}

export function seedInitialProfiles(): void {
  const existingKamala = db.prepare('SELECT id FROM profiles WHERE id = ?').get('kamala');
  if (!existingKamala) {
    let seeded: CitizenProfile[] = [];
    if (fs.existsSync(PROFILES_JSON_PATH)) {
      try {
        seeded = JSON.parse(fs.readFileSync(PROFILES_JSON_PATH, 'utf-8'));
      } catch {
        seeded = [];
      }
    }
    const kamala = seeded.find((p) => p.id === 'kamala') ?? {
      id: 'kamala',
      userId: null,
      name: 'Kamala Devi Thapa (कमला देवी थापा)',
      age: 68,
      gender: 'female' as const,
      marital_status: 'widowed' as const,
      occupation: 'retired' as const,
      monthly_income: 8000,
      disability: 'none' as const,
      district: 'Chitwan',
      province: 'Bagmati',
      appliedSchemes: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    db.prepare(
      `INSERT INTO profiles (
        id, user_id, name, age, gender, marital_status, occupation,
        monthly_income, disability, district, applied_schemes_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      kamala.id,
      null,
      kamala.name,
      kamala.age,
      kamala.gender,
      kamala.marital_status,
      kamala.occupation,
      kamala.monthly_income,
      kamala.disability,
      kamala.district,
      JSON.stringify(kamala.appliedSchemes || []),
      kamala.createdAt,
      kamala.updatedAt
    );
    syncExtendedProfileTables(kamala.id, null, kamala, kamala.updatedAt);
    syncProfilesJson();
  } else {
    const ext = db.prepare('SELECT profile_id FROM user_profiles WHERE profile_id = ?').get('kamala');
    if (!ext) {
      const kRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get('kamala') as Record<string, unknown>;
      syncExtendedProfileTables('kamala', null, mapRowToProfile(kRow), new Date().toISOString());
    }
  }
}

seedInitialProfiles();

// --- Password & Token Utilities ---

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function mapUserRow(row: Record<string, unknown>): AuthUser {
  const roleStr = String(row.role || 'citizen');
  const role: UserRole =
    roleStr === 'admin' || roleStr === 'verification_officer' ? roleStr : 'citizen';
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    identifier: String(row.identifier),
    preferredLang: (String(row.preferred_lang) === 'en' ? 'en' : 'ne') as Language,
    role,
    consentGivenAt: row.consent_given_at ? String(row.consent_given_at) : null,
    createdAt: String(row.created_at),
  };
}

// --- User, RBAC & Session Operations ---

export function hasAnyAdminAccount(): boolean {
  const row = db
    .prepare("SELECT id FROM users WHERE role = 'admin' AND deleted_at IS NULL LIMIT 1")
    .get();
  return Boolean(row);
}

export function bootstrapAdminAccount(params: {
  fullName: string;
  identifier: string;
  password: string;
}): { user: AuthUser; token: string } {
  if (hasAnyAdminAccount()) {
    throw new Error('ADMIN_ALREADY_CLAIMED');
  }
  const normalizedId = params.identifier.trim().toLowerCase();
  const existing = db
    .prepare('SELECT * FROM users WHERE identifier = ?')
    .get(normalizedId) as Record<string, unknown> | undefined;

  const now = new Date().toISOString();
  if (existing) {
    db.prepare(
      "UPDATE users SET role = 'admin', password_hash = ?, full_name = ?, deleted_at = NULL WHERE id = ?"
    ).run(hashPassword(params.password), params.fullName.trim(), String(existing.id));
    const userId = String(existing.id);
    const token = createSessionForUser(userId);
    const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
      string,
      unknown
    >;
    recordAuditLog({
      actorUserId: userId,
      actorRole: 'admin',
      action: 'ADMIN_BOOTSTRAPPED',
      targetType: 'user',
      targetId: userId,
    });
    return { user: mapUserRow(updatedRow), token };
  }

  const userId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO users (id, full_name, identifier, password_hash, preferred_lang, role, consent_given_at, created_at)
     VALUES (?, ?, ?, ?, 'en', 'admin', ?, ?)`
  ).run(userId, params.fullName.trim(), normalizedId, hashPassword(params.password), now, now);

  const token = createSessionForUser(userId);
  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
    string,
    unknown
  >;
  recordAuditLog({
    actorUserId: userId,
    actorRole: 'admin',
    action: 'ADMIN_BOOTSTRAPPED',
    targetType: 'user',
    targetId: userId,
  });
  return { user: mapUserRow(created), token };
}

export function createUserAccount(params: {
  fullName: string;
  identifier: string;
  password: string;
  preferredLang: Language;
  role?: UserRole;
  consentGiven?: boolean;
}): { user: AuthUser; token: string } {
  const normalizedId = params.identifier.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id FROM users WHERE identifier = ?')
    .get(normalizedId);
  if (existing) {
    throw new Error('ACCOUNT_EXISTS');
  }

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(params.password);
  const role: UserRole = params.role || 'citizen';

  db.prepare(
    `INSERT INTO users (id, full_name, identifier, password_hash, preferred_lang, role, consent_given_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    params.fullName.trim(),
    normalizedId,
    passwordHash,
    params.preferredLang,
    role,
    params.consentGiven !== false ? now : null,
    now
  );

  createNotification({
    userId,
    type: 'registration',
    title: params.preferredLang === 'ne' ? 'हक खातामा स्वागत छ' : 'Welcome to HAQ',
    message:
      params.preferredLang === 'ne'
        ? 'तपाईंको खाता सफलतापूर्वक दर्ता भयो। अब योग्यता जाँच सुरु गर्नुहोस्।'
        : 'Your account has been registered. You can now complete your eligibility profile.',
    link: '/quiz',
  });

  recordAuditLog({
    actorUserId: userId,
    actorRole: role,
    action: 'USER_REGISTERED',
    targetType: 'user',
    targetId: userId,
  });

  const token = createSessionForUser(userId);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<
    string,
    unknown
  >;
  return {
    user: mapUserRow(userRow),
    token,
  };
}

export function authenticateUser(params: {
  identifier: string;
  password: string;
}): { user: AuthUser; token: string } | null {
  const normalizedId = params.identifier.trim().toLowerCase();
  const row = db
    .prepare('SELECT * FROM users WHERE identifier = ? AND deleted_at IS NULL')
    .get(normalizedId) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (!verifyPassword(params.password, String(row.password_hash))) {
    return null;
  }

  const token = createSessionForUser(String(row.id));
  return {
    user: mapUserRow(row),
    token,
  };
}

function createSessionForUser(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, userId, expiresAt, now.toISOString());

  return token;
}

export function getUserBySessionToken(token: string | undefined | null): AuthUser | null {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.full_name, u.identifier, u.preferred_lang, u.role, u.consent_given_at, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND u.deleted_at IS NULL`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (new Date(String(row.expires_at)).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  return mapUserRow(row);
}

export function revokeSessionToken(token: string | undefined | null): void {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
}

export function listAllUsersForAdmin(): AuthUser[] {
  const rows = db
    .prepare('SELECT * FROM users WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200')
    .all() as Record<string, unknown>[];
  return rows.map(mapUserRow);
}

export function updateUserRole(
  targetUserId: string,
  newRole: UserRole,
  actorUserId: string
): AuthUser | null {
  const existing = db
    .prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL')
    .get(targetUserId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(newRole, targetUserId);
  recordAuditLog({
    actorUserId,
    actorRole: 'admin',
    action: 'USER_ROLE_UPDATED',
    targetType: 'user',
    targetId: targetUserId,
    details: { newRole },
  });
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as Record<
    string,
    unknown
  >;
  return mapUserRow(updated);
}

// --- Profile Operations ---

export function createProfile(
  input: CitizenProfileInput,
  userId: string | null = null
): CitizenProfile {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const effectiveIncome = input.no_income ? 0 : Number(input.monthly_income || 0);

  db.prepare(
    `INSERT INTO profiles (
      id, user_id, name, age, gender, marital_status, occupation,
      monthly_income, disability, district, applied_schemes_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    input.name.trim(),
    Number(input.age),
    input.gender,
    input.marital_status,
    input.occupation,
    effectiveIncome,
    input.disability,
    input.district.trim(),
    '[]',
    now,
    now
  );

  syncExtendedProfileTables(id, userId, { ...input, monthly_income: effectiveIncome }, now);
  syncProfilesJson();

  if (userId && input.consent_given) {
    db.prepare('UPDATE users SET consent_given_at = COALESCE(consent_given_at, ?) WHERE id = ?').run(
      now,
      userId
    );
  }

  return getProfileById(id)!;
}

export function getProfileById(id: string): CitizenProfile | null {
  const row = db
    .prepare('SELECT * FROM profiles WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapRowToProfile(row);
}

export function listProfilesForUser(userId: string): CitizenProfile[] {
  const rows = db
    .prepare('SELECT * FROM profiles WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50')
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapRowToProfile);
}

export function updateProfileById(
  id: string,
  input: CitizenProfileInput,
  requestingUserId: string | null
): CitizenProfile | null {
  const existing = getProfileById(id);
  if (!existing) return null;
  if (existing.userId && existing.userId !== requestingUserId) {
    throw new Error('FORBIDDEN');
  }

  const now = new Date().toISOString();
  const effectiveIncome = input.no_income ? 0 : Number(input.monthly_income || 0);

  db.prepare(
    `UPDATE profiles
     SET name = ?, age = ?, gender = ?, marital_status = ?, occupation = ?,
         monthly_income = ?, disability = ?, district = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    input.name.trim(),
    Number(input.age),
    input.gender,
    input.marital_status,
    input.occupation,
    effectiveIncome,
    input.disability,
    input.district.trim(),
    now,
    id
  );

  syncExtendedProfileTables(
    id,
    existing.userId ?? requestingUserId,
    { ...input, monthly_income: effectiveIncome },
    now
  );
  syncProfilesJson();
  return getProfileById(id);
}

export function markSchemeApplied(
  profileId: string,
  schemeId: string,
  requestingUserId: string | null
): CitizenProfile | null {
  const existing = getProfileById(profileId);
  if (!existing) return null;
  if (existing.userId && existing.userId !== requestingUserId) {
    throw new Error('FORBIDDEN');
  }

  const today = new Date().toISOString().slice(0, 10);
  const filtered = existing.appliedSchemes.filter((a) => a.schemeId !== schemeId);
  const updatedList: AppliedSchemeRecord[] = [
    ...filtered,
    { schemeId, status: 'applied', appliedDate: today },
  ];

  db.prepare(
    'UPDATE profiles SET applied_schemes_json = ?, updated_at = ? WHERE id = ?'
  ).run(JSON.stringify(updatedList), new Date().toISOString(), profileId);

  syncProfilesJson();
  return getProfileById(profileId);
}

export function unmarkSchemeApplied(
  profileId: string,
  schemeId: string,
  requestingUserId: string | null
): CitizenProfile | null {
  const existing = getProfileById(profileId);
  if (!existing) return null;
  if (existing.userId && existing.userId !== requestingUserId) {
    throw new Error('FORBIDDEN');
  }

  const updatedList = existing.appliedSchemes.filter((a) => a.schemeId !== schemeId);
  db.prepare(
    'UPDATE profiles SET applied_schemes_json = ?, updated_at = ? WHERE id = ?'
  ).run(JSON.stringify(updatedList), new Date().toISOString(), profileId);

  syncProfilesJson();
  return getProfileById(profileId);
}

// --- Selected Schemes, Applications & Document Storage ---

export function generateApplicationReferenceNumber(): string {
  const year = new Date().getFullYear();
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `HAQ-${year}-${code}`;
}

export function generateGrievanceReferenceNumber(): string {
  const year = new Date().getFullYear();
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `GRV-${year}-${code}`;
}

export function recordApplicationStatusHistory(params: {
  applicationId: string;
  status: VerificationStatus;
  note?: string | null;
  changedByRole: string;
}): void {
  db.prepare(
    `INSERT INTO application_status_history (id, application_id, status, note, changed_by_role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.applicationId,
    params.status,
    params.note?.trim() || null,
    params.changedByRole,
    new Date().toISOString()
  );
}

export function listApplicationStatusHistory(
  applicationId: string
): ApplicationStatusHistoryRecord[] {
  const rows = db
    .prepare(
      'SELECT * FROM application_status_history WHERE application_id = ? ORDER BY created_at ASC'
    )
    .all(applicationId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    applicationId: String(r.application_id),
    status: String(r.status) as VerificationStatus,
    note: r.note ? String(r.note) : null,
    changedByRole: String(r.changed_by_role),
    createdAt: String(r.created_at),
  }));
}

function mapApplicationRow(row: Record<string, unknown>): ApplicationRecord {
  const id = String(row.id);
  let selectedSchemeIds: string[] = [];
  let fraudFlags: FraudFlag[] = [];
  try {
    selectedSchemeIds = JSON.parse(String(row.selected_schemes_json || '[]'));
  } catch {
    selectedSchemeIds = [];
  }
  try {
    fraudFlags = JSON.parse(String(row.fraud_flags_json || '[]'));
  } catch {
    fraudFlags = [];
  }

  return {
    id,
    referenceNumber: row.reference_number ? String(row.reference_number) : `HAQ-${id.slice(0, 8).toUpperCase()}`,
    profileId: String(row.profile_id),
    userId: row.user_id ? String(row.user_id) : null,
    applicantName: String(row.applicant_name),
    district: String(row.district),
    province: row.province ? String(row.province) : undefined,
    selectedSchemeIds,
    verificationStatus: String(row.verification_status) as VerificationStatus,
    fraudFlags,
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    appealNote: row.appeal_note ? String(row.appeal_note) : null,
    appealedAt: row.appealed_at ? String(row.appealed_at) : null,
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    documents: listDocumentsForApplication(id),
    statusHistory: listApplicationStatusHistory(id),
  };
}

export function confirmSelectedSchemesForProfile(params: {
  profileId: string;
  userId: string | null;
  schemeIds: string[];
}): ApplicationRecord {
  const profile = getProfileById(params.profileId);
  if (!profile) throw new Error('PROFILE_NOT_FOUND');
  if (profile.userId && profile.userId !== params.userId) {
    throw new Error('FORBIDDEN');
  }

  const now = new Date().toISOString();
  const ownerId = profile.userId ?? params.userId;

  // Bind anonymous profile to logged-in user if confirmed while signed in
  if (!profile.userId && params.userId) {
    db.prepare('UPDATE profiles SET user_id = ? WHERE id = ?').run(params.userId, profile.id);
    db.prepare('UPDATE user_profiles SET user_id = ? WHERE profile_id = ?').run(
      params.userId,
      profile.id
    );
  }

  db.prepare('DELETE FROM user_selected_schemes WHERE profile_id = ?').run(params.profileId);
  const ins = db.prepare(
    `INSERT INTO user_selected_schemes (id, profile_id, user_id, scheme_id, selected_at)
     VALUES (?, ?, ?, ?, ?)`
  );
  for (const sid of params.schemeIds) {
    ins.run(crypto.randomUUID(), params.profileId, ownerId, sid, now);
  }

  // Upsert draft / pending application
  const existingApp = db
    .prepare(
      "SELECT * FROM applications WHERE profile_id = ? AND verification_status IN ('not_submitted', 'documents_pending', 'additional_info_required') ORDER BY updated_at DESC LIMIT 1"
    )
    .get(params.profileId) as Record<string, unknown> | undefined;

  let appId: string;
  if (existingApp) {
    appId = String(existingApp.id);
    const refNo = existingApp.reference_number
      ? String(existingApp.reference_number)
      : generateApplicationReferenceNumber();
    db.prepare(
      `UPDATE applications
       SET user_id = COALESCE(?, user_id), applicant_name = ?, district = ?, province = ?,
           selected_schemes_json = ?, reference_number = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      ownerId,
      profile.name,
      profile.district,
      profile.province || getProvinceForDistrict(profile.district),
      JSON.stringify(params.schemeIds),
      refNo,
      now,
      appId
    );
    recordApplicationStatusHistory({
      applicationId: appId,
      status: 'documents_pending',
      note: `Selected ${params.schemeIds.length} scheme(s) updated.`,
      changedByRole: 'citizen',
    });
  } else {
    appId = crypto.randomUUID();
    const refNo = generateApplicationReferenceNumber();
    db.prepare(
      `INSERT INTO applications (
        id, reference_number, profile_id, user_id, applicant_name, district, province,
        selected_schemes_json, verification_status, fraud_flags_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'documents_pending', '[]', ?, ?)`
    ).run(
      appId,
      refNo,
      params.profileId,
      ownerId,
      profile.name,
      profile.district,
      profile.province || getProvinceForDistrict(profile.district),
      JSON.stringify(params.schemeIds),
      now,
      now
    );
    recordApplicationStatusHistory({
      applicationId: appId,
      status: 'documents_pending',
      note: `Application created (${refNo}) for ${params.schemeIds.length} selected scheme(s).`,
      changedByRole: 'citizen',
    });
  }

  // Update allowance_profiles summary
  db.prepare(
    `UPDATE allowance_profiles
     SET selected_count = ?, verification_status = ?, updated_at = ?
     WHERE profile_id = ?`
  ).run(params.schemeIds.length, 'documents_pending', now, params.profileId);

  // Create initial payment status trackers for confirmed schemes if none exist yet
  const schemes = listGovernmentSchemes();
  for (const sid of params.schemeIds) {
    const scheme = schemes.find((s) => s.id === sid);
    if (!scheme) continue;
    const existingPay = db
      .prepare('SELECT id FROM payment_records WHERE profile_id = ? AND scheme_id = ?')
      .get(params.profileId, sid);
    if (!existingPay) {
      db.prepare(
        `INSERT INTO payment_records (
          id, application_id, profile_id, user_id, scheme_id, allowance_name,
          approved_amount, payment_frequency, last_payment_date, next_expected_payment_date,
          authority_confirmed, payment_status, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL, NULL, 0, 'not_yet_approved', NULL, ?)`
      ).run(
        crypto.randomUUID(),
        appId,
        params.profileId,
        ownerId,
        sid,
        scheme.name.en,
        scheme.payment_frequency.en,
        now
      );
    }
  }

  return getApplicationById(appId)!;
}

export function getApplicationById(id: string): ApplicationRecord | null {
  const row = db
    .prepare('SELECT * FROM applications WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapApplicationRow(row);
}

export function listApplicationsForUser(userId: string): ApplicationRecord[] {
  const rows = db
    .prepare('SELECT * FROM applications WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50')
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapApplicationRow);
}

export function listApplicationsForProfile(profileId: string): ApplicationRecord[] {
  const rows = db
    .prepare('SELECT * FROM applications WHERE profile_id = ? ORDER BY updated_at DESC LIMIT 20')
    .all(profileId) as Record<string, unknown>[];
  return rows.map(mapApplicationRow);
}

export function listAllApplicationsForAdmin(statusFilter?: string): ApplicationRecord[] {
  const rows = statusFilter
    ? (db
        .prepare('SELECT * FROM applications WHERE verification_status = ? ORDER BY updated_at DESC LIMIT 200')
        .all(statusFilter) as Record<string, unknown>[])
    : (db
        .prepare('SELECT * FROM applications ORDER BY updated_at DESC LIMIT 200')
        .all() as Record<string, unknown>[]);
  return rows.map(mapApplicationRow);
}

function parseOcrSummary(raw: unknown): DocumentOcrSummary | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as DocumentOcrSummary;
  } catch {
    return null;
  }
}

export function saveEncryptedDocument(params: {
  applicationId: string;
  userId: string | null;
  docType: DocumentType;
  originalFilename: string;
  mimeType: string;
  buffer: Buffer;
  ocrSummary?: DocumentOcrSummary | null;
}): VerificationDocumentRecord {
  const docId = crypto.randomUUID();
  const safeName = path.basename(params.originalFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileSha256 = sha256Buffer(params.buffer);
  const { ciphertext, ivHex, authTagHex } = encryptBuffer(params.buffer);

  const storageName = `${docId}.enc`;
  const storagePath = path.join(UPLOADS_DIR, storageName);
  fs.writeFileSync(storagePath, ciphertext, { mode: 0o600 });

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO verification_documents (
      id, application_id, user_id, doc_type, original_filename, mime_type,
      file_size, encrypted_storage_path, file_sha256, iv_hex, auth_tag_hex, status, ocr_summary_json, uploaded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded', ?, ?)`
  ).run(
    docId,
    params.applicationId,
    params.userId,
    params.docType,
    safeName,
    params.mimeType,
    params.buffer.length,
    storageName,
    fileSha256,
    ivHex,
    authTagHex,
    params.ocrSummary ? JSON.stringify(params.ocrSummary) : null,
    now
  );

  recordAuditLog({
    actorUserId: params.userId,
    actorRole: 'citizen',
    action: 'DOCUMENT_UPLOADED',
    targetType: 'verification_document',
    targetId: docId,
    details: { docType: params.docType, applicationId: params.applicationId },
  });

  return getDocumentRecordById(docId)!;
}

export function getDocumentRecordById(docId: string): VerificationDocumentRecord | null {
  const row = db
    .prepare('SELECT * FROM verification_documents WHERE id = ?')
    .get(docId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    userId: row.user_id ? String(row.user_id) : null,
    docType: String(row.doc_type) as DocumentType,
    originalFilename: String(row.original_filename),
    mimeType: String(row.mime_type),
    fileSize: Number(row.file_size),
    fileSha256: String(row.file_sha256),
    status: String(row.status) as VerificationDocumentRecord['status'],
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : null,
    ocrSummary: parseOcrSummary(row.ocr_summary_json),
    uploadedAt: String(row.uploaded_at),
  };
}

export function readDecryptedDocumentBytes(docId: string): {
  record: VerificationDocumentRecord;
  buffer: Buffer;
} | null {
  const row = db
    .prepare('SELECT * FROM verification_documents WHERE id = ?')
    .get(docId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const storageName = String(row.encrypted_storage_path);
  const fullPath = path.resolve(UPLOADS_DIR, storageName);
  if (!fullPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return null;
  }

  const ciphertext = fs.readFileSync(fullPath);
  const buffer = decryptBuffer(
    ciphertext,
    String(row.iv_hex),
    String(row.auth_tag_hex)
  );
  return {
    record: getDocumentRecordById(docId)!,
    buffer,
  };
}

export function listDocumentsForApplication(applicationId: string): VerificationDocumentRecord[] {
  const rows = db
    .prepare('SELECT * FROM verification_documents WHERE application_id = ? ORDER BY uploaded_at DESC')
    .all(applicationId) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: String(row.id),
    applicationId: String(row.application_id),
    userId: row.user_id ? String(row.user_id) : null,
    docType: String(row.doc_type) as DocumentType,
    originalFilename: String(row.original_filename),
    mimeType: String(row.mime_type),
    fileSize: Number(row.file_size),
    fileSha256: String(row.file_sha256),
    status: String(row.status) as VerificationDocumentRecord['status'],
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : null,
    ocrSummary: parseOcrSummary(row.ocr_summary_json),
    uploadedAt: String(row.uploaded_at),
  }));
}

export function findDuplicateDocumentHashes(
  applicationId: string,
  hashes: string[]
): { docId: string; applicationId: string; ownerUserId: string | null; fileSha256: string }[] {
  if (hashes.length === 0) return [];
  const results: {
    docId: string;
    applicationId: string;
    ownerUserId: string | null;
    fileSha256: string;
  }[] = [];
  const stmt = db.prepare(
    'SELECT id, application_id, user_id, file_sha256 FROM verification_documents WHERE file_sha256 = ? AND application_id != ?'
  );
  for (const h of hashes) {
    const matches = stmt.all(h, applicationId) as Record<string, unknown>[];
    for (const m of matches) {
      results.push({
        docId: String(m.id),
        applicationId: String(m.application_id),
        ownerUserId: m.user_id ? String(m.user_id) : null,
        fileSha256: String(m.file_sha256),
      });
    }
  }
  return results;
}

export function submitApplicationForReview(params: {
  applicationId: string;
  fraudFlags: FraudFlag[];
  actorUserId: string | null;
}): ApplicationRecord {
  const now = new Date().toISOString();
  const app = getApplicationById(params.applicationId);
  if (!app) throw new Error('APPLICATION_NOT_FOUND');

  db.prepare(
    `UPDATE applications
     SET verification_status = 'under_review',
         fraud_flags_json = ?,
         submitted_at = COALESCE(submitted_at, ?),
         updated_at = ?
     WHERE id = ?`
  ).run(JSON.stringify(params.fraudFlags), now, now, params.applicationId);

  db.prepare(
    `UPDATE allowance_profiles
     SET verification_status = 'under_review', pending_count = ?, updated_at = ?
     WHERE profile_id = ?`
  ).run(app.selectedSchemeIds.length, now, app.profileId);

  db.prepare(
    `UPDATE payment_records
     SET payment_status = CASE WHEN payment_status = 'not_yet_approved' THEN 'application_submitted' ELSE payment_status END,
         updated_at = ?
     WHERE application_id = ?`
  ).run(now, params.applicationId);

  recordApplicationStatusHistory({
    applicationId: params.applicationId,
    status: 'under_review',
    note: `Application submitted for officer review (${params.fraudFlags.length} automated flag(s)).`,
    changedByRole: 'citizen',
  });

  if (app.userId) {
    createNotification({
      userId: app.userId,
      type: 'application_submitted',
      title: 'Application Submitted for Verification',
      message: `Your application (${app.referenceNumber || params.applicationId.slice(0, 8)}) covering ${app.selectedSchemeIds.length} scheme(s) has been submitted for officer review.`,
      link: '/dashboard',
    });
  }

  recordAuditLog({
    actorUserId: params.actorUserId,
    actorRole: 'citizen',
    action: 'APPLICATION_SUBMITTED',
    targetType: 'application',
    targetId: params.applicationId,
    details: {
      schemeCount: app.selectedSchemeIds.length,
      flagCount: params.fraudFlags.length,
    },
  });

  return getApplicationById(params.applicationId)!;
}

export function submitApplicationAppeal(params: {
  applicationId: string;
  userId: string;
  appealNote: string;
}): ApplicationRecord {
  const app = getApplicationById(params.applicationId);
  if (!app) throw new Error('APPLICATION_NOT_FOUND');
  if (app.userId && app.userId !== params.userId) throw new Error('FORBIDDEN');

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE applications
     SET appeal_note = ?, appealed_at = ?, verification_status = 'under_review', updated_at = ?
     WHERE id = ?`
  ).run(params.appealNote.trim().slice(0, 1500), now, now, params.applicationId);

  recordApplicationStatusHistory({
    applicationId: params.applicationId,
    status: 'under_review',
    note: 'Citizen submitted an appeal / correction note.',
    changedByRole: 'citizen',
  });

  recordAuditLog({
    actorUserId: params.userId,
    actorRole: 'citizen',
    action: 'APPLICATION_APPEAL_SUBMITTED',
    targetType: 'application',
    targetId: params.applicationId,
  });

  return getApplicationById(params.applicationId)!;
}

export function reviewApplicationByOfficer(params: {
  applicationId: string;
  reviewerId: string;
  reviewerRole: UserRole;
  decision: VerificationStatus;
  notes?: string;
  rejectionReason?: string;
  documentStatuses?: { docId: string; status: VerificationDocumentRecord['status']; note?: string }[];
  resolvedFlags?: boolean;
}): ApplicationRecord {
  const app = getApplicationById(params.applicationId);
  if (!app) throw new Error('APPLICATION_NOT_FOUND');

  const now = new Date().toISOString();
  const nextFlags = params.resolvedFlags ? [] : app.fraudFlags;

  if (params.documentStatuses && params.documentStatuses.length > 0) {
    const updDoc = db.prepare(
      'UPDATE verification_documents SET status = ?, reviewer_note = ? WHERE id = ? AND application_id = ?'
    );
    for (const ds of params.documentStatuses) {
      updDoc.run(ds.status, ds.note?.trim() || null, ds.docId, params.applicationId);
    }
  }

  db.prepare(
    `UPDATE applications
     SET verification_status = ?,
         reviewer_note = ?,
         rejection_reason = ?,
         fraud_flags_json = ?,
         reviewed_at = ?,
         reviewed_by = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(
    params.decision,
    params.notes?.trim() || null,
    params.decision === 'rejected_with_reason' ? params.rejectionReason?.trim() || params.notes?.trim() || 'Eligibility or documents could not be verified.' : null,
    JSON.stringify(nextFlags),
    now,
    params.reviewerId,
    now,
    params.applicationId
  );

  db.prepare(
    `INSERT INTO verification_reviews (id, application_id, reviewer_id, decision, notes, fraud_flags_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.applicationId,
    params.reviewerId,
    params.decision,
    params.notes?.trim() || null,
    JSON.stringify(app.fraudFlags),
    now
  );

  recordApplicationStatusHistory({
    applicationId: params.applicationId,
    status: params.decision,
    note:
      params.decision === 'rejected_with_reason'
        ? params.rejectionReason?.trim() || params.notes?.trim() || 'Rejected with reason.'
        : params.notes?.trim() || `Status updated to ${params.decision}.`,
    changedByRole: params.reviewerRole,
  });

  const schemeCount = app.selectedSchemeIds.length;
  db.prepare(
    `UPDATE allowance_profiles
     SET verification_status = ?,
         approved_count = ?,
         pending_count = ?,
         rejected_count = ?,
         updated_at = ?
     WHERE profile_id = ?`
  ).run(
    params.decision,
    params.decision === 'verified' ? schemeCount : 0,
    params.decision === 'under_review' || params.decision === 'additional_info_required' ? schemeCount : 0,
    params.decision === 'rejected_with_reason' ? schemeCount : 0,
    now,
    app.profileId
  );

  // Sync payment record status honestly without fabricating dates
  const nextPayStatus: PaymentStatus =
    params.decision === 'verified'
      ? 'approved'
      : params.decision === 'under_review' || params.decision === 'additional_info_required'
      ? 'under_review'
      : 'not_yet_approved';

  const schemes = listGovernmentSchemes();
  const payRows = db
    .prepare('SELECT id, scheme_id, payment_status FROM payment_records WHERE application_id = ?')
    .all(params.applicationId) as { id: string; scheme_id: string; payment_status: string }[];

  for (const pr of payRows) {
    const scheme = schemes.find((s) => s.id === pr.scheme_id);
    if (
      pr.payment_status !== 'payment_scheduled' &&
      pr.payment_status !== 'payment_processed'
    ) {
      db.prepare(
        `UPDATE payment_records
         SET payment_status = ?,
             approved_amount = CASE WHEN ? = 'approved' THEN ? ELSE approved_amount END,
             updated_at = ?
         WHERE id = ?`
      ).run(
        nextPayStatus,
        nextPayStatus,
        scheme ? scheme.benefit_amount : null,
        now,
        pr.id
      );
    }
  }

  if (app.userId) {
    const notifType: NotificationRecord['type'] =
      params.decision === 'verified'
        ? 'approved'
        : params.decision === 'rejected_with_reason'
        ? 'rejected'
        : params.decision === 'additional_info_required'
        ? 'missing_documents'
        : 'verification_update';

    const titleMap: Record<VerificationStatus, string> = {
      not_submitted: 'Application Draft Updated',
      documents_pending: 'Documents Pending',
      under_review: 'Application Under Review',
      additional_info_required: 'Additional Information Requested',
      verified: 'Application Verified & Approved',
      rejected_with_reason: 'Application Update — Action Needed',
    };

    createNotification({
      userId: app.userId,
      type: notifType,
      title: titleMap[params.decision],
      message:
        params.decision === 'rejected_with_reason'
          ? `Reason: ${params.rejectionReason || params.notes || 'Please review your documents and appeal if needed.'}`
          : params.notes?.trim() || `Your application status is now: ${params.decision}.`,
      link: '/dashboard',
    });
  }

  recordAuditLog({
    actorUserId: params.reviewerId,
    actorRole: params.reviewerRole,
    action: 'APPLICATION_REVIEWED',
    targetType: 'application',
    targetId: params.applicationId,
    details: { decision: params.decision },
  });

  return getApplicationById(params.applicationId)!;
}

// --- Payment Records ---

function mapPaymentRow(row: Record<string, unknown>): PaymentRecord {
  return {
    id: String(row.id),
    applicationId: row.application_id ? String(row.application_id) : null,
    profileId: String(row.profile_id),
    userId: row.user_id ? String(row.user_id) : null,
    schemeId: String(row.scheme_id),
    allowanceName: String(row.allowance_name),
    approvedAmount: row.approved_amount !== null && row.approved_amount !== undefined ? Number(row.approved_amount) : null,
    paymentFrequency: String(row.payment_frequency),
    lastPaymentDate: row.last_payment_date ? String(row.last_payment_date) : null,
    nextExpectedPaymentDate: row.next_expected_payment_date
      ? String(row.next_expected_payment_date)
      : null,
    authorityConfirmed: Boolean(row.authority_confirmed),
    paymentStatus: String(row.payment_status) as PaymentStatus,
    notes: row.notes ? String(row.notes) : null,
    updatedAt: String(row.updated_at),
  };
}

export function listPaymentsForUser(userId: string): PaymentRecord[] {
  const rows = db
    .prepare('SELECT * FROM payment_records WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100')
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapPaymentRow);
}

export function listAllPaymentsForAdmin(): PaymentRecord[] {
  const rows = db
    .prepare('SELECT * FROM payment_records ORDER BY updated_at DESC LIMIT 200')
    .all() as Record<string, unknown>[];
  return rows.map(mapPaymentRow);
}

export function updatePaymentRecordByAdmin(params: {
  paymentId: string;
  adminUserId: string;
  approvedAmount: number | null;
  lastPaymentDate: string | null;
  nextExpectedPaymentDate: string | null;
  authorityConfirmed: boolean;
  paymentStatus: PaymentStatus;
  notes?: string;
}): PaymentRecord | null {
  const row = db
    .prepare('SELECT * FROM payment_records WHERE id = ?')
    .get(params.paymentId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE payment_records
     SET approved_amount = ?, last_payment_date = ?, next_expected_payment_date = ?,
         authority_confirmed = ?, payment_status = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    params.approvedAmount,
    params.lastPaymentDate || null,
    params.authorityConfirmed ? params.nextExpectedPaymentDate || null : null,
    params.authorityConfirmed ? 1 : 0,
    params.paymentStatus,
    params.notes?.trim() || null,
    now,
    params.paymentId
  );

  const userId = row.user_id ? String(row.user_id) : null;
  if (userId && (params.paymentStatus === 'payment_scheduled' || params.paymentStatus === 'payment_processed')) {
    createNotification({
      userId,
      type: params.paymentStatus === 'payment_processed' ? 'payment_processed' : 'payment_scheduled',
      title:
        params.paymentStatus === 'payment_processed'
          ? `Payment Processed: ${String(row.allowance_name)}`
          : `Payment Scheduled: ${String(row.allowance_name)}`,
      message:
        params.paymentStatus === 'payment_processed'
          ? `Payment of NPR ${params.approvedAmount ?? 0} has been marked as processed.`
          : params.nextExpectedPaymentDate
          ? `Confirmed schedule date: ${params.nextExpectedPaymentDate}.`
          : 'Your allowance payment has been scheduled by the authority.',
      link: '/dashboard',
    });
  }

  recordAuditLog({
    actorUserId: params.adminUserId,
    actorRole: 'admin',
    action: 'PAYMENT_RECORD_UPDATED',
    targetType: 'payment_record',
    targetId: params.paymentId,
    details: {
      paymentStatus: params.paymentStatus,
      authorityConfirmed: params.authorityConfirmed,
    },
  });

  const updated = db.prepare('SELECT * FROM payment_records WHERE id = ?').get(params.paymentId) as Record<
    string,
    unknown
  >;
  return mapPaymentRow(updated);
}

// --- Notifications ---

export function createNotification(params: {
  userId: string;
  type: NotificationRecord['type'];
  title: string;
  message: string;
  link?: string | null;
}): NotificationRecord {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, link, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`
  ).run(id, params.userId, params.type, params.title, params.message, params.link ?? null, now);
  return {
    id,
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link ?? null,
    readAt: null,
    createdAt: now,
  };
}

export function listNotificationsForUser(userId: string): NotificationRecord[] {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
    .all(userId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    type: String(r.type) as NotificationRecord['type'],
    title: String(r.title),
    message: String(r.message),
    link: r.link ? String(r.link) : null,
    readAt: r.read_at ? String(r.read_at) : null,
    createdAt: String(r.created_at),
  }));
}

export function markNotificationRead(notifId: string, userId: string): void {
  db.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').run(
    new Date().toISOString(),
    notifId,
    userId
  );
}

export function markAllNotificationsRead(userId: string): void {
  db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(
    new Date().toISOString(),
    userId
  );
}

// --- DSAR: Export & Delete / Anonymize ---

export function exportUserDataBundle(userId: string): Record<string, unknown> {
  const userRow = db
    .prepare('SELECT id, full_name, identifier, preferred_lang, role, consent_given_at, consent_version, created_at FROM users WHERE id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  const profiles = listProfilesForUser(userId);
  const applications = listApplicationsForUser(userId);
  const payments = listPaymentsForUser(userId);
  const notifications = listNotificationsForUser(userId);
  const grievances = listGrievancesForUser(userId);

  return {
    exportedAt: new Date().toISOString(),
    account: userRow || null,
    profiles,
    applications,
    payments,
    notifications,
    grievances,
  };
}

export function deleteOrAnonymizeUserData(userId: string): void {
  // Delete encrypted files from disk for user's documents
  const docs = db
    .prepare('SELECT id, encrypted_storage_path FROM verification_documents WHERE user_id = ?')
    .all(userId) as { id: string; encrypted_storage_path: string }[];
  for (const d of docs) {
    const filePath = path.resolve(UPLOADS_DIR, d.encrypted_storage_path);
    if (filePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore missing
      }
    }
  }

  db.prepare('DELETE FROM verification_documents WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM grievances WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM notifications WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);

  // Anonymize retained applications for audit integrity if already submitted, else delete
  db.prepare(
    `UPDATE applications
     SET user_id = NULL, applicant_name = '[Deleted Citizen]', updated_at = ?
     WHERE user_id = ?`
  ).run(new Date().toISOString(), userId);

  db.prepare('DELETE FROM payment_records WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM profiles WHERE user_id = ?').run(userId);

  // Soft-delete / scrub user credentials while preserving audit reference
  db.prepare(
    `UPDATE users
     SET full_name = '[Deleted User]',
         identifier = ?,
         password_hash = 'DELETED',
         deleted_at = ?
     WHERE id = ?`
  ).run(`deleted:${userId}`, new Date().toISOString(), userId);

  recordAuditLog({
    actorUserId: userId,
    actorRole: 'citizen',
    action: 'USER_DATA_DELETED_AND_ANONYMIZED',
    targetType: 'user',
    targetId: userId,
  });

  syncProfilesJson();
}

export function getAdminStatsSummary(): Record<string, unknown> {
  const totalUsers = (
    db.prepare('SELECT COUNT(*) as c FROM users WHERE deleted_at IS NULL').get() as { c: number }
  ).c;
  const totalProfiles = (
    db.prepare('SELECT COUNT(*) as c FROM profiles').get() as { c: number }
  ).c;
  const totalApplications = (
    db.prepare('SELECT COUNT(*) as c FROM applications').get() as { c: number }
  ).c;
  const underReviewCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM applications WHERE verification_status = 'under_review'")
      .get() as { c: number }
  ).c;
  const verifiedCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM applications WHERE verification_status = 'verified'")
      .get() as { c: number }
  ).c;
  const flaggedCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM applications WHERE fraud_flags_json != '[]'")
      .get() as { c: number }
  ).c;
  const activeSchemesCount = (
    db.prepare('SELECT COUNT(*) as c FROM government_schemes WHERE active = 1').get() as { c: number }
  ).c;
  const openGrievancesCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM grievances WHERE status IN ('submitted', 'in_review')")
      .get() as { c: number }
  ).c;

  return {
    totalUsers,
    totalProfiles,
    totalApplications,
    underReviewCount,
    verifiedCount,
    flaggedCount,
    activeSchemesCount,
    openGrievancesCount,
  };
}

// --- Grievances & Support ---

function mapGrievanceRow(row: Record<string, unknown>): GrievanceRecord {
  return {
    id: String(row.id),
    referenceNumber: String(row.reference_number),
    userId: String(row.user_id),
    applicationId: row.application_id ? String(row.application_id) : null,
    category: String(row.category) as GrievanceCategory,
    subject: String(row.subject),
    description: String(row.description),
    status: String(row.status) as GrievanceStatus,
    officerResponse: row.officer_response ? String(row.officer_response) : null,
    respondedBy: row.responded_by ? String(row.responded_by) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function createGrievance(params: {
  userId: string;
  applicationId?: string | null;
  category: GrievanceCategory;
  subject: string;
  description: string;
}): GrievanceRecord {
  const id = crypto.randomUUID();
  const refNo = generateGrievanceReferenceNumber();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO grievances (
      id, reference_number, user_id, application_id, category, subject, description, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`
  ).run(
    id,
    refNo,
    params.userId,
    params.applicationId || null,
    params.category,
    params.subject.trim().slice(0, 160),
    params.description.trim().slice(0, 2000),
    now,
    now
  );

  recordAuditLog({
    actorUserId: params.userId,
    actorRole: 'citizen',
    action: 'GRIEVANCE_SUBMITTED',
    targetType: 'grievance',
    targetId: id,
    details: { category: params.category, referenceNumber: refNo },
  });

  const created = db.prepare('SELECT * FROM grievances WHERE id = ?').get(id) as Record<
    string,
    unknown
  >;
  return mapGrievanceRow(created);
}

export function listGrievancesForUser(userId: string): GrievanceRecord[] {
  const rows = db
    .prepare('SELECT * FROM grievances WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50')
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapGrievanceRow);
}

export function listAllGrievancesForAdmin(): GrievanceRecord[] {
  const rows = db
    .prepare('SELECT * FROM grievances ORDER BY updated_at DESC LIMIT 200')
    .all() as Record<string, unknown>[];
  return rows.map(mapGrievanceRow);
}

export function respondToGrievance(params: {
  grievanceId: string;
  officerUserId: string;
  officerRole: UserRole;
  status: GrievanceStatus;
  officerResponse: string;
}): GrievanceRecord | null {
  const existing = db
    .prepare('SELECT * FROM grievances WHERE id = ?')
    .get(params.grievanceId) as Record<string, unknown> | undefined;
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE grievances
     SET status = ?, officer_response = ?, responded_by = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    params.status,
    params.officerResponse.trim().slice(0, 2000),
    params.officerUserId,
    now,
    params.grievanceId
  );

  const citizenUserId = String(existing.user_id);
  createNotification({
    userId: citizenUserId,
    type: 'grievance_update',
    title: `Grievance Update (${String(existing.reference_number)})`,
    message: `Status: ${params.status}. ${params.officerResponse.trim().slice(0, 180)}`,
    link: '/dashboard',
  });

  recordAuditLog({
    actorUserId: params.officerUserId,
    actorRole: params.officerRole,
    action: 'GRIEVANCE_RESPONDED',
    targetType: 'grievance',
    targetId: params.grievanceId,
    details: { status: params.status },
  });

  const updated = db.prepare('SELECT * FROM grievances WHERE id = ?').get(params.grievanceId) as Record<
    string,
    unknown
  >;
  return mapGrievanceRow(updated);
}

// --- Password Reset Requests (15-min hashed one-time verification code) ---

function generateSixCharResetCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function createPasswordResetRequest(identifier: string): {
  accepted: boolean;
  deliveryMode: 'offline_admin_assisted';
} {
  const normalizedId = identifier.trim().toLowerCase();
  const user = db
    .prepare('SELECT id FROM users WHERE identifier = ? AND deleted_at IS NULL')
    .get(normalizedId) as { id: string } | undefined;

  if (user) {
    // Store an unrevealed pending token or invalidate stale tokens; citizen can obtain code from Ward/Admin desk
    db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL').run(user.id);
    const code = generateSixCharResetCode();
    const tokenHash = hashToken(code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`
    ).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now.toISOString());

    recordAuditLog({
      actorUserId: null,
      actorRole: 'citizen',
      action: 'PASSWORD_RESET_REQUESTED',
      targetType: 'user',
      targetId: user.id,
    });
  }

  return { accepted: true, deliveryMode: 'offline_admin_assisted' };
}

export function issueAdminPasswordResetCode(params: {
  targetUserId: string;
  adminUserId: string;
}): { code: string; expiresAt: string } | null {
  const user = db
    .prepare('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL')
    .get(params.targetUserId) as { id: string } | undefined;
  if (!user) return null;

  db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL').run(user.id);
  const code = generateSixCharResetCode();
  const tokenHash = hashToken(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, NULL, ?)`
  ).run(crypto.randomUUID(), user.id, tokenHash, expiresAt, now.toISOString());

  recordAuditLog({
    actorUserId: params.adminUserId,
    actorRole: 'admin',
    action: 'ADMIN_ISSUED_PASSWORD_RESET_CODE',
    targetType: 'user',
    targetId: user.id,
  });

  return { code, expiresAt };
}

export function resetPasswordWithCode(params: {
  identifier: string;
  code: string;
  newPassword: string;
}): boolean {
  const normalizedId = params.identifier.trim().toLowerCase();
  const user = db
    .prepare('SELECT id FROM users WHERE identifier = ? AND deleted_at IS NULL')
    .get(normalizedId) as { id: string } | undefined;
  if (!user) return false;

  const cleanCode = params.code.trim().toUpperCase();
  const tokenHash = hashToken(cleanCode);
  const row = db
    .prepare(
      `SELECT id, expires_at FROM password_reset_tokens
       WHERE user_id = ? AND token_hash = ? AND used_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(user.id, tokenHash) as { id: string; expires_at: string } | undefined;

  if (!row) return false;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return false;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(params.newPassword),
    user.id
  );
  db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

  recordAuditLog({
    actorUserId: user.id,
    actorRole: 'citizen',
    action: 'PASSWORD_RESET_COMPLETED',
    targetType: 'user',
    targetId: user.id,
  });

  return true;
}

export function saveFeedback(message: string, userId: string | null): void {
  db.prepare('INSERT INTO feedback (id, user_id, message, created_at) VALUES (?, ?, ?, ?)').run(
    crypto.randomUUID(),
    userId,
    message.trim().slice(0, 2000),
    new Date().toISOString()
  );
}
