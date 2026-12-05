export type Language = 'ne' | 'en';

export type UserRole = 'citizen' | 'verification_officer' | 'admin';

export type Gender = 'female' | 'male' | 'other';
export type MaritalStatus = 'single' | 'married' | 'widowed' | 'divorced' | 'separated';

export type Occupation =
  | 'farmer'
  | 'agricultural_worker'
  | 'laborer'
  | 'construction_worker'
  | 'factory_worker'
  | 'shopkeeper'
  | 'small_business_owner'
  | 'self_employed'
  | 'government_employee'
  | 'private_employee'
  | 'teacher'
  | 'student'
  | 'homemaker'
  | 'unemployed'
  | 'retired'
  | 'domestic_worker'
  | 'transport_worker'
  | 'driver'
  | 'migrant_worker'
  | 'artisan'
  | 'other'
  // Legacy aliases kept for backwards compatibility with existing profiles/tests
  | 'none'
  | 'salaried';

export type EmploymentStatus =
  | 'employed'
  | 'self_employed'
  | 'unemployed'
  | 'student'
  | 'homemaker'
  | 'retired'
  | 'unable_to_work';

export type DisabilityStatus = 'none' | 'partial' | 'full';
export type DisabilityCategory =
  | 'physical'
  | 'visual'
  | 'hearing'
  | 'intellectual'
  | 'psychosocial'
  | 'multiple'
  | 'other';
export type DisabilityCardColor = 'red' | 'blue' | 'yellow' | 'white' | 'none';

export type CitizenshipStatus =
  | 'nepali_citizen'
  | 'naturalized'
  | 'in_process'
  | 'minor_birth_registered';

export type EducationStatus =
  | 'none'
  | 'primary'
  | 'secondary'
  | 'higher_secondary'
  | 'bachelor_plus'
  | 'currently_studying';

export type HousingCondition =
  | 'safe_concrete'
  | 'mud_stone_rural'
  | 'tin_temporary'
  | 'rented'
  | 'homeless_or_at_risk';

export type BenefitPeriod = 'monthly' | 'quarterly' | 'annual' | 'one_time';
export type SchemeCategory =
  | 'pension'
  | 'health'
  | 'education'
  | 'disability'
  | 'agriculture'
  | 'housing'
  | 'maternity'
  | 'emergency';
export type GovernmentLevel = 'federal' | 'provincial' | 'local';

export type RecommendationTier = 'eligible' | 'potential' | 'ineligible';

export type VerificationStatus =
  | 'not_submitted'
  | 'documents_pending'
  | 'under_review'
  | 'additional_info_required'
  | 'verified'
  | 'rejected_with_reason';

export type PaymentStatus =
  | 'not_yet_approved'
  | 'application_submitted'
  | 'under_review'
  | 'approved'
  | 'payment_scheduled'
  | 'payment_processed'
  | 'payment_delayed';

export type DocumentType =
  | 'citizenship_id'
  | 'dob_proof'
  | 'disability_card'
  | 'spouse_death_certificate'
  | 'income_or_ward_letter'
  | 'land_or_farmer_proof'
  | 'student_enrollment_proof'
  | 'housing_vulnerability_proof'
  | 'bank_passbook'
  | 'supporting_other';

export interface BilingualText {
  en: string;
  ne: string;
}

export interface BilingualList {
  en: string[];
  ne: string[];
}

export interface SchemeCriteria {
  min_age?: number;
  max_age?: number;
  gender?: Gender[];
  marital_status?: MaritalStatus[];
  max_monthly_income?: number;
  max_household_income?: number;
  disability_required?: boolean;
  occupations?: Occupation[];
  provinces?: string[];
  districts?: string[];
  municipalities?: string[];
  requires_single_woman?: boolean;
  requires_orphan_or_vulnerable_child?: boolean;
  requires_endangered_community?: boolean;
  requires_maternity_or_postnatal?: boolean;
  requires_disaster_impact?: boolean;
  requires_local_verification?: boolean;
}

export interface WelfareScheme {
  id: string;
  name: BilingualText;
  simple_name: BilingualText;
  category: SchemeCategory;
  government_level: GovernmentLevel;
  country?: string;
  province_coverage: string;
  target_beneficiaries: BilingualText;
  description: BilingualText;
  benefit_amount: number;
  benefit_period: BenefitPeriod;
  payment_frequency: BilingualText;
  duration: BilingualText;
  processing_info?: BilingualText;
  effective_date?: string;
  criteria: SchemeCriteria;
  required_document_types?: DocumentType[];
  documents: BilingualList;
  application_steps: BilingualList;
  grievance_steps: BilingualList;
  form_name: string;
  helpline: string;
  official_source: string;
  official_url: string;
  last_verified_date: string;
  is_verified: boolean;
  active: boolean;
  incompatible_with?: string[];
}

export interface HouseholdMember {
  id?: string;
  name: string;
  relationship: string;
  age?: number | null;
  is_dependent: boolean;
}

export interface CitizenProfileInput {
  // Core 8 fields (kept compatible with existing endpoints/tests)
  name: string;
  age: number;
  gender: Gender;
  marital_status: MaritalStatus;
  occupation: Occupation;
  monthly_income: number;
  disability: DisabilityStatus;
  district: string;

  // Extended personal, financial, social, housing, and consent fields
  date_of_birth?: string;
  country?: string;
  province?: string;
  municipality?: string;
  ward_number?: string;
  permanent_address?: string;
  current_address?: string;
  mobile_number?: string;
  email?: string;
  family_size?: number;
  citizenship_status?: CitizenshipStatus;
  education_status?: EducationStatus;
  housing_condition?: HousingCondition;
  household_members?: HouseholdMember[];

  no_income?: boolean;
  household_monthly_income?: number;
  household_no_income?: boolean;
  employment_status?: EmploymentStatus;
  occupation_other?: string;
  dependents_count?: number;
  receives_other_allowances?: boolean;
  other_allowances_detail?: string;
  financial_notes?: string;

  disability_category?: DisabilityCategory;
  has_disability_card?: boolean;
  disability_card_color?: DisabilityCardColor;
  is_widow_or_widower?: boolean;
  is_senior_citizen?: boolean;
  is_single_woman?: boolean;
  is_orphan_or_vulnerable_child?: boolean;
  other_eligibility_category?: string;
  citizenship_number?: string;

  consent_given?: boolean;
  consent_timestamp?: string;
}

export interface AppliedSchemeRecord {
  schemeId: string;
  status: 'applied';
  appliedDate: string; // ISO YYYY-MM-DD
}

export interface CitizenProfile extends CitizenProfileInput {
  id: string;
  userId?: string | null;
  citizenship_number_masked?: string | null;
  appliedSchemes: AppliedSchemeRecord[];
  selectedSchemes?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SchemeMatchResult {
  scheme: WelfareScheme;
  qualifies: boolean;
  tier: RecommendationTier;
  tierLabel: BilingualText;
  annualValue: number;
  reasons: BilingualList;
  missing: BilingualList;
  potentialNotes: BilingualList;
}

export interface EligibilitySummary {
  totalAnnualValue: number;
  qualifiedCount: number;
  potentialCount: number;
  matched: SchemeMatchResult[];
  potential: SchemeMatchResult[];
  unmatched: SchemeMatchResult[];
  all: SchemeMatchResult[];
}

export interface DistrictOffice {
  district: string;
  districtNe: string;
  province?: string;
  officeName: BilingualText;
  address: BilingualText;
  hours: BilingualText;
  phone: string;
  mapUrl: string;
}

export interface AuthUser {
  id: string;
  fullName: string;
  identifier: string;
  preferredLang: Language;
  role: UserRole;
  consentGivenAt?: string | null;
  createdAt: string;
}

export interface RequiredDocumentSpec {
  docType: DocumentType;
  label: BilingualText;
  reason: BilingualText;
  required: boolean;
  acceptedFormats: string[];
}

export interface DocumentOcrSummary {
  extractedName: string | null;
  extractedDob: string | null;
  documentReadable: boolean;
  note: string;
  mode: 'gemini' | 'mock';
  checkedAt: string;
}

export interface VerificationDocumentRecord {
  id: string;
  applicationId: string;
  userId: string | null;
  docType: DocumentType;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  fileSha256: string;
  status: 'uploaded' | 'verified' | 'rejected' | 'replacement_requested';
  reviewerNote: string | null;
  ocrSummary?: DocumentOcrSummary | null;
  uploadedAt: string;
}

export interface FraudFlag {
  code:
    | 'DUPLICATE_APPLICATION'
    | 'DOB_AGE_MISMATCH'
    | 'DUPLICATE_DOCUMENT_HASH'
    | 'DOCUMENT_INTEGRITY_WARNING'
    | 'MISSING_MANDATORY_DOCUMENTS'
    | 'IDENTITY_DETAILS_CHANGED';
  severity: 'low' | 'medium' | 'high';
  title: BilingualText;
  detail: BilingualText;
  requiresHumanReview: true;
}

export interface ApplicationStatusHistoryRecord {
  id: string;
  applicationId: string;
  status: VerificationStatus;
  note: string | null;
  changedByRole: string;
  createdAt: string;
}

export interface ApplicationRecord {
  id: string;
  referenceNumber?: string;
  profileId: string;
  userId: string | null;
  applicantName: string;
  district: string;
  province?: string;
  selectedSchemeIds: string[];
  verificationStatus: VerificationStatus;
  fraudFlags: FraudFlag[];
  reviewerNote: string | null;
  rejectionReason: string | null;
  appealNote: string | null;
  appealedAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
  documents?: VerificationDocumentRecord[];
  statusHistory?: ApplicationStatusHistoryRecord[];
}

export type GrievanceCategory =
  | 'delayed_application'
  | 'incorrect_information'
  | 'rejection_dispute'
  | 'payment_issue'
  | 'accessibility_help'
  | 'other';

export type GrievanceStatus = 'submitted' | 'in_review' | 'resolved' | 'closed';

export interface GrievanceRecord {
  id: string;
  referenceNumber: string;
  userId: string;
  applicationId: string | null;
  category: GrievanceCategory;
  subject: string;
  description: string;
  status: GrievanceStatus;
  officerResponse: string | null;
  respondedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  applicationId: string | null;
  profileId: string;
  userId: string | null;
  schemeId: string;
  allowanceName: string;
  approvedAmount: number | null;
  paymentFrequency: string;
  lastPaymentDate: string | null;
  nextExpectedPaymentDate: string | null;
  authorityConfirmed: boolean;
  paymentStatus: PaymentStatus;
  notes: string | null;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type:
    | 'registration'
    | 'application_submitted'
    | 'missing_documents'
    | 'verification_update'
    | 'approved'
    | 'rejected'
    | 'payment_scheduled'
    | 'payment_processed'
    | 'grievance_update';
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}
