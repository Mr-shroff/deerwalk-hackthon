import type {
  BilingualText,
  CitizenshipStatus,
  DisabilityCardColor,
  DisabilityCategory,
  DisabilityStatus,
  DocumentType,
  EducationStatus,
  EmploymentStatus,
  Gender,
  GovernmentLevel,
  GrievanceCategory,
  GrievanceStatus,
  HousingCondition,
  Language,
  MaritalStatus,
  Occupation,
  PaymentStatus,
  SchemeCategory,
  VerificationStatus,
} from './types';

export const NEPAL_PROVINCES: { value: string; en: string; ne: string }[] = [
  { value: 'Koshi', en: 'Koshi Province', ne: 'कोशी प्रदेश' },
  { value: 'Madhesh', en: 'Madhesh Province', ne: 'मधेश प्रदेश' },
  { value: 'Bagmati', en: 'Bagmati Province', ne: 'बागमती प्रदेश' },
  { value: 'Gandaki', en: 'Gandaki Province', ne: 'गण्डकी प्रदेश' },
  { value: 'Lumbini', en: 'Lumbini Province', ne: 'लुम्बिनी प्रदेश' },
  { value: 'Karnali', en: 'Karnali Province', ne: 'कर्णाली प्रदेश' },
  { value: 'Sudurpashchim', en: 'Sudurpashchim Province', ne: 'सुदूरपश्चिम प्रदेश' },
];

export const NEPAL_DISTRICTS: { value: string; en: string; ne: string; province: string }[] = [
  { value: 'Chitwan', en: 'Chitwan', ne: 'चितवन', province: 'Bagmati' },
  { value: 'Kathmandu', en: 'Kathmandu', ne: 'काठमाडौँ', province: 'Bagmati' },
  { value: 'Lalitpur', en: 'Lalitpur', ne: 'ललितपुर', province: 'Bagmati' },
  { value: 'Bhaktapur', en: 'Bhaktapur', ne: 'भक्तपुर', province: 'Bagmati' },
  { value: 'Makwanpur', en: 'Makwanpur (Hetauda)', ne: 'मकवानपुर (हेटौँडा)', province: 'Bagmati' },
  { value: 'Kavrepalanchok', en: 'Kavrepalanchok', ne: 'काभ्रेपलाञ्चोक', province: 'Bagmati' },
  { value: 'Kaski', en: 'Kaski (Pokhara)', ne: 'कास्की (पोखरा)', province: 'Gandaki' },
  { value: 'Gorkha', en: 'Gorkha', ne: 'गोरखा', province: 'Gandaki' },
  { value: 'Morang', en: 'Morang (Biratnagar)', ne: 'मोरङ (विराटनगर)', province: 'Koshi' },
  { value: 'Jhapa', en: 'Jhapa', ne: 'झापा', province: 'Koshi' },
  { value: 'Sunsari', en: 'Sunsari (Dharan)', ne: 'सुनसरी (धरान)', province: 'Koshi' },
  { value: 'Ilam', en: 'Ilam', ne: 'इलाम', province: 'Koshi' },
  { value: 'Parsa', en: 'Parsa (Birgunj)', ne: 'पर्सा (वीरगञ्ज)', province: 'Madhesh' },
  { value: 'Dhanusha', en: 'Dhanusha (Janakpur)', ne: 'धनुषा (जनकपुर)', province: 'Madhesh' },
  { value: 'Saptari', en: 'Saptari', ne: 'सप्तरी', province: 'Madhesh' },
  { value: 'Rupandehi', en: 'Rupandehi (Butwal)', ne: 'रुपन्देही (बुटवल)', province: 'Lumbini' },
  { value: 'Banke', en: 'Banke (Nepalgunj)', ne: 'बाँके (नेपालगञ्ज)', province: 'Lumbini' },
  { value: 'Dang', en: 'Dang', ne: 'दाङ', province: 'Lumbini' },
  { value: 'Surkhet', en: 'Surkhet', ne: 'सुर्खेत', province: 'Karnali' },
  { value: 'Jumla', en: 'Jumla', ne: 'जुम्ला', province: 'Karnali' },
  { value: 'Kailali', en: 'Kailali (Dhangadhi)', ne: 'कैलाली (धनगढी)', province: 'Sudurpashchim' },
  { value: 'Kanchanpur', en: 'Kanchanpur', ne: 'कञ्चनपुर', province: 'Sudurpashchim' },
];

export const CATEGORY_LABELS: Record<SchemeCategory | 'all', BilingualText> = {
  all: { en: 'All Schemes', ne: 'सबै योजनाहरू' },
  pension: { en: 'Pension & Allowance', ne: 'भत्ता तथा पेन्सन' },
  health: { en: 'Health Insurance', ne: 'स्वास्थ्य बीमा' },
  education: { en: 'Education', ne: 'शिक्षा छात्रवृत्ति' },
  disability: { en: 'Disability', ne: 'अपाङ्गता सहयोग' },
  agriculture: { en: 'Agriculture', ne: 'कृषि अनुदान' },
  housing: { en: 'Safe Housing', ne: 'सुरक्षित आवास' },
  maternity: { en: 'Maternity & Child', ne: 'मातृ तथा शिशु' },
  emergency: { en: 'Disaster Relief', ne: 'विपद् राहत' },
};

export const GOVERNMENT_LEVEL_LABELS: Record<GovernmentLevel, BilingualText> = {
  federal: { en: 'Federal (Government of Nepal)', ne: 'संघीय (नेपाल सरकार)' },
  provincial: { en: 'Provincial Government', ne: 'प्रदेश सरकार' },
  local: { en: 'Local / Municipal', ne: 'स्थानीय तह / वडा' },
};

export const GENDER_OPTIONS: { value: Gender; en: string; ne: string }[] = [
  { value: 'female', en: 'Female', ne: 'महिला' },
  { value: 'male', en: 'Male', ne: 'पुरुष' },
  { value: 'other', en: 'Other', ne: 'अन्य' },
];

export const MARITAL_OPTIONS: { value: MaritalStatus; en: string; ne: string }[] = [
  { value: 'widowed', en: 'Widowed (spouse passed away)', ne: 'विधवा / विदुर (श्रीमान् वा श्रीमती गुमाएको)' },
  { value: 'married', en: 'Married', ne: 'विवाहित' },
  { value: 'single', en: 'Single / Never Married', ne: 'अविवाहित' },
  { value: 'separated', en: 'Legally Separated', ne: 'कानूनी रूपमा अलग बसेको' },
  { value: 'divorced', en: 'Divorced', ne: 'सम्बन्धविच्छेद भएको' },
];

export const EMPLOYMENT_STATUS_OPTIONS: { value: EmploymentStatus; en: string; ne: string }[] = [
  { value: 'employed', en: 'Employed (regular wage/salary)', ne: 'रोजगार (नियमित तलब/ज्याला)' },
  { value: 'self_employed', en: 'Self-employed / Farming / Business', ne: 'स्वरोजगार / कृषि / सानो व्यापार' },
  { value: 'unemployed', en: 'Unemployed / Looking for work', ne: 'बेरोजगार / कामको खोजीमा' },
  { value: 'homemaker', en: 'Homemaker / Household caregiver', ne: 'गृहिणी / घरको हेरचाह' },
  { value: 'student', en: 'Student', ne: 'विद्यार्थी' },
  { value: 'retired', en: 'Retired / Senior citizen', ne: 'निवृत्त / ज्येष्ठ नागरिक' },
  { value: 'unable_to_work', en: 'Unable to work due to health/disability', ne: 'स्वास्थ्य वा अपाङ्गताका कारण काम गर्न असमर्थ' },
];

// All 21 required occupations in Nepali & English
export const OCCUPATION_OPTIONS: { value: Occupation; en: string; ne: string }[] = [
  { value: 'farmer', en: 'Farmer', ne: 'किसान (खेतीपाती)' },
  { value: 'agricultural_worker', en: 'Agricultural worker', ne: 'कृषि मजदुर / श्रमिक' },
  { value: 'laborer', en: 'Daily wage labourer', ne: 'दैनिक ज्यालादारी मजदुर' },
  { value: 'construction_worker', en: 'Construction worker', ne: 'निर्माण मजदुर (डकर्मी/सिकर्मी)' },
  { value: 'factory_worker', en: 'Factory worker', ne: 'कारखाना / उद्योग श्रमिक' },
  { value: 'shopkeeper', en: 'Shopkeeper', ne: 'पसले / खुद्रा व्यापारी' },
  { value: 'small_business_owner', en: 'Small business owner', ne: 'साना व्यवसाय सञ्चालक' },
  { value: 'self_employed', en: 'Self-employed', ne: 'स्वरोजगार' },
  { value: 'government_employee', en: 'Government employee', ne: 'सरकारी कर्मचारी' },
  { value: 'private_employee', en: 'Private-sector employee', ne: 'निजी क्षेत्रको कर्मचारी' },
  { value: 'teacher', en: 'Teacher', ne: 'शिक्षक / शिक्षिका' },
  { value: 'student', en: 'Student', ne: 'विद्यार्थी' },
  { value: 'homemaker', en: 'Homemaker', ne: 'गृहिणी / घरधन्दा' },
  { value: 'unemployed', en: 'Unemployed', ne: 'बेरोजगार (काम नभएको)' },
  { value: 'retired', en: 'Retired', ne: 'सेवानिवृत्त (रिटायर्ड)' },
  { value: 'domestic_worker', en: 'Domestic worker', ne: 'घरेलु कामदार' },
  { value: 'transport_worker', en: 'Transport worker', ne: 'यातायात मजदुर / सहचालक' },
  { value: 'driver', en: 'Driver', ne: 'चालक (ड्राइभर)' },
  { value: 'migrant_worker', en: 'Migrant worker', ne: 'वैदेशिक / प्रवासी श्रमिक' },
  { value: 'artisan', en: 'Artisan or traditional worker', ne: 'सीपमूलक / परम्परागत कालिगढ' },
  { value: 'other', en: 'Other', ne: 'अन्य (खुलाउनुहोस्)' },
];

export const DISABILITY_OPTIONS: { value: DisabilityStatus; en: string; ne: string }[] = [
  { value: 'none', en: 'No disability', ne: 'अपाङ्गता छैन' },
  { value: 'partial', en: 'Partial disability', ne: 'आंशिक अपाङ्गता छ' },
  {
    value: 'full',
    en: 'Severe / Full disability (Red or Blue card)',
    ne: 'पूर्ण वा गम्भीर अपाङ्गता (रातो वा नीलो कार्ड)',
  },
];

export const DISABILITY_CATEGORY_OPTIONS: { value: DisabilityCategory; en: string; ne: string }[] = [
  { value: 'physical', en: 'Physical disability', ne: 'शारीरिक अपाङ्गता' },
  { value: 'visual', en: 'Visual disability / Blindness', ne: 'दृष्टि सम्बन्धी अपाङ्गता' },
  { value: 'hearing', en: 'Hearing / Speech disability', ne: 'सुनाइ वा बोलाइ सम्बन्धी अपाङ्गता' },
  { value: 'intellectual', en: 'Intellectual disability', ne: 'बौद्धिक अपाङ्गता' },
  { value: 'psychosocial', en: 'Psychosocial disability', ne: 'मनोसामाजिक अपाङ्गता' },
  { value: 'multiple', en: 'Multiple disabilities', ne: 'बहुअपाङ्गता' },
  { value: 'other', en: 'Other', ne: 'अन्य' },
];

export const DISABILITY_CARD_COLORS: { value: DisabilityCardColor; en: string; ne: string }[] = [
  { value: 'red', en: 'Red Card (Class A — Profound)', ne: 'रातो कार्ड (क वर्ग — पूर्ण अशक्त)' },
  { value: 'blue', en: 'Blue Card (Class B — Severe)', ne: 'नीलो कार्ड (ख वर्ग — अति अशक्त)' },
  { value: 'yellow', en: 'Yellow Card (Class C — Moderate)', ne: 'पहेंलो कार्ड (ग वर्ग — मध्यम)' },
  { value: 'white', en: 'White Card (Class D — Mild)', ne: 'सेतो कार्ड (घ वर्ग — सामान्य)' },
  { value: 'none', en: 'Applied / Do not have card yet', ne: 'कार्ड बनिसकेको छैन' },
];

export const CITIZENSHIP_STATUS_OPTIONS: { value: CitizenshipStatus; en: string; ne: string }[] = [
  { value: 'nepali_citizen', en: 'Nepali Citizen (Citizenship Certificate)', ne: 'नेपाली नागरिक (नागरिकता प्रमाणपत्र भएको)' },
  { value: 'minor_birth_registered', en: 'Minor with Birth Registration', ne: 'जन्म दर्ता भएका बालबालिका' },
  { value: 'naturalized', en: 'Naturalized Nepali Citizen', ne: 'अङ्गीकृत नेपाली नागरिक' },
  { value: 'in_process', en: 'Citizenship Application in Process', ne: 'नागरिकता प्रक्रियामा रहेको' },
];

export const EDUCATION_STATUS_OPTIONS: { value: EducationStatus; en: string; ne: string }[] = [
  { value: 'none', en: 'No formal schooling', ne: 'औपचारिक शिक्षा नभएको' },
  { value: 'primary', en: 'Primary school (Class 1–5)', ne: 'प्राथमिक तह (कक्षा १–५)' },
  { value: 'secondary', en: 'Secondary / SEE (Class 6–10)', ne: 'माध्यमिक तह (कक्षा ६–१०)' },
  { value: 'higher_secondary', en: 'Higher Secondary (+2)', ne: 'उच्च माध्यमिक (+२)' },
  { value: 'bachelor_plus', en: 'Bachelor’s degree or higher', ne: 'स्नातक वा सोभन्दा माथि' },
  { value: 'currently_studying', en: 'Currently enrolled student', ne: 'हाल अध्ययनरत विद्यार्थी' },
];

export const HOUSING_CONDITION_OPTIONS: { value: HousingCondition; en: string; ne: string }[] = [
  { value: 'safe_concrete', en: 'Permanent / Safe house', ne: 'पक्की / सुरक्षित घर' },
  { value: 'mud_stone_rural', en: 'Traditional mud/stone house', ne: 'माटो वा ढुङ्गाको घर' },
  { value: 'tin_temporary', en: 'Temporary tin / thatch roof', ne: 'अस्थायी जस्ता वा खरको छानो' },
  { value: 'rented', en: 'Rented room or home', ne: 'भाडाको कोठा वा घर' },
  { value: 'homeless_or_at_risk', en: 'Disaster-damaged / Unsafe / At-risk housing', ne: 'विपद् प्रभावित वा अति जोखिमपूर्ण आवास' },
];

export const GRIEVANCE_CATEGORY_LABELS: Record<GrievanceCategory, BilingualText> = {
  delayed_application: { en: 'Delayed Application Review', ne: 'आवेदन समीक्षामा ढिलाइ' },
  incorrect_information: { en: 'Incorrect Information or Profile Detail', ne: 'विवरण वा जानकारी त्रुटि' },
  rejection_dispute: { en: 'Rejection Dispute / Appeal Help', ne: 'अस्वीकृति उपर गुनासो / पुनरावेदन' },
  payment_issue: { en: 'Payment Delay or Amount Issue', ne: 'भत्ता भुक्तानी ढिलाइ वा रकम समस्या' },
  accessibility_help: { en: 'Accessibility / Local Assistance Needed', ne: 'पहुँच वा स्थानीय सहयोग आवश्यक' },
  other: { en: 'Other Issue', ne: 'अन्य गुनासो' },
};

export const GRIEVANCE_STATUS_LABELS: Record<GrievanceStatus, BilingualText> = {
  submitted: { en: 'Submitted', ne: 'दर्ता भएको' },
  in_review: { en: 'Under Officer Review', ne: 'समीक्षाधीन' },
  resolved: { en: 'Resolved', ne: 'समाधान भएको' },
  closed: { en: 'Closed', ne: 'बन्द गरिएको' },
};

export const BENEFIT_PERIOD_LABELS: Record<'monthly' | 'quarterly' | 'annual' | 'one_time', BilingualText> = {
  monthly: { en: 'monthly', ne: 'मासिक' },
  quarterly: { en: 'quarterly', ne: 'त्रैमासिक' },
  annual: { en: 'annual', ne: 'वार्षिक' },
  one_time: { en: 'one-time', ne: 'एकमुष्ट' },
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, BilingualText> = {
  not_submitted: { en: 'Not Submitted', ne: 'पेस गरिएको छैन' },
  documents_pending: { en: 'Documents Pending', ne: 'कागजात अपलोड बाँकी' },
  under_review: { en: 'Under Review', ne: 'समीक्षाधीन' },
  additional_info_required: { en: 'Additional Info Required', ne: 'थप कागजात/जानकारी आवश्यक' },
  verified: { en: 'Verified', ne: 'प्रमाणित भएको' },
  rejected_with_reason: { en: 'Rejected (See Reason)', ne: 'अस्वीकृत (कारण हेर्नुहोस्)' },
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, BilingualText> = {
  not_yet_approved: { en: 'Not Yet Approved', ne: 'स्वीकृत हुन बाँकी' },
  application_submitted: { en: 'Application Submitted', ne: 'आवेदन पेस भएको' },
  under_review: { en: 'Under Review', ne: 'समीक्षाधीन' },
  approved: { en: 'Approved', ne: 'स्वीकृत' },
  payment_scheduled: { en: 'Payment Scheduled', ne: 'भुक्तानी तालिका तय भएको' },
  payment_processed: { en: 'Payment Processed', ne: 'भुक्तानी सम्पन्न' },
  payment_delayed: { en: 'Payment Delayed', ne: 'भुक्तानी ढिलाइ भएको' },
};

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, BilingualText> = {
  citizenship_id: {
    en: 'Nepali Citizenship Certificate / National ID',
    ne: 'नेपाली नागरिकता प्रमाणपत्र वा राष्ट्रिय परिचयपत्र',
  },
  dob_proof: {
    en: 'Date of Birth / Age Proof (Citizenship or Birth Registration)',
    ne: 'उमेर वा जन्म मिति प्रमाण (नागरिकता वा जन्म दर्ता)',
  },
  disability_card: {
    en: 'Official Disability Identity Card (Red or Blue)',
    ne: 'अपाङ्गता परिचयपत्र (रातो वा नीलो कार्ड)',
  },
  spouse_death_certificate: {
    en: 'Spouse Death Registration Certificate (Ward Office)',
    ne: 'श्रीमान् वा श्रीमतीको मृत्यु दर्ता प्रमाणपत्र',
  },
  income_or_ward_letter: {
    en: 'Ward Recommendation / Household Income & Residency Letter',
    ne: 'वडा कार्यालयको आय, बसोबास वा सिफारिस पत्र',
  },
  land_or_farmer_proof: {
    en: 'Land Ownership (Lalpurja) or Tenant Farmer Certificate',
    ne: 'जग्गाधनी पुर्जा (लालपुर्जा) वा किसान दर्ता प्रमाण',
  },
  student_enrollment_proof: {
    en: 'Student ID & School/College Enrollment Letter',
    ne: 'विद्यार्थी परिचयपत्र र विद्यालय/कलेज सिफारिस पत्र',
  },
  housing_vulnerability_proof: {
    en: 'Ward Housing Inspection Letter / Dwelling Photo',
    ne: 'वडाको असुरक्षित आवास प्रमाणित पत्र वा घरको फोटो',
  },
  bank_passbook: {
    en: 'Active Bank Account Passbook / Cheque Copy',
    ne: 'सक्रिय बैंक खाता पासबुक वा खाता विवरण',
  },
  supporting_other: {
    en: 'Additional Supporting Document',
    ne: 'अन्य सहयोगी प्रमाण कागजात',
  },
};

export function getDistrictLabel(districtValue: string, lang: Language): string {
  const match = NEPAL_DISTRICTS.find(
    (d) => d.value.toLowerCase() === districtValue.trim().toLowerCase()
  );
  if (!match) return districtValue;
  return lang === 'ne' ? match.ne : match.en;
}

export function getProvinceForDistrict(districtValue: string): string {
  const match = NEPAL_DISTRICTS.find(
    (d) => d.value.toLowerCase() === districtValue.trim().toLowerCase()
  );
  return match?.province || 'Bagmati';
}

export function t(lang: Language, en: string, ne: string): string {
  return lang === 'ne' ? ne : en;
}
