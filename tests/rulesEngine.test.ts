import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  annualizeBenefit,
  computeDaysUntilRenewal,
  evaluateScheme,
  formatNpr,
  matchSchemes,
  toNepaliDigits,
  validateProfileInput,
} from '../src/shared/rulesEngine';
import type { CitizenProfileInput, WelfareScheme } from '../src/shared/types';

const schemesPath = path.resolve(process.cwd(), 'data/schemes.json');
const schemes: WelfareScheme[] = JSON.parse(fs.readFileSync(schemesPath, 'utf-8'));

test('1. Kamala (68yo widow, Chitwan, NPR 8,000) matches exact 4 schemes totaling NPR 45,600/year', () => {
  const kamala: CitizenProfileInput = {
    name: 'Kamala Devi Thapa',
    age: 68,
    gender: 'female',
    marital_status: 'widowed',
    occupation: 'none',
    monthly_income: 8000,
    disability: 'none',
    district: 'Chitwan',
  };

  const result = matchSchemes(kamala, schemes);

  assert.equal(result.qualifiedCount, 4);
  assert.equal(result.totalAnnualValue, 45600);
  assert.deepEqual(
    result.matched.map((m) => m.scheme.id),
    [
      'senior-citizen-allowance',
      'widow-pension',
      'single-women-allowance',
      'health-insurance-subsidy',
    ]
  );

  // Ranked highest annual value first
  assert.deepEqual(
    result.matched.map((m) => m.annualValue),
    [18000, 12000, 9600, 6000]
  );

  // Bagmati provincial elder top-up is in potential (requires local/unverified verification)
  assert.ok(result.potential.some((p) => p.scheme.id === 'bagmati-elder-medical-topup'));

  // Unmatched schemes contain clear disqualification reasons (14 schemes total: 4 matched, 1 potential, 9 unmatched)
  assert.equal(result.unmatched.length, 9);
  const disabilityMatch = result.unmatched.find((u) => u.scheme.id === 'disability-allowance');
  assert.ok(disabilityMatch);
  assert.ok(disabilityMatch.missing.en[0].includes('disability'));
});

test('2. 25yo high-income salaried engineer matches 0 schemes with clear income & age explanations', () => {
  const engineer: CitizenProfileInput = {
    name: 'Aarav Shrestha',
    age: 25,
    gender: 'male',
    marital_status: 'single',
    occupation: 'salaried',
    monthly_income: 85000,
    disability: 'none',
    district: 'Kathmandu',
  };

  const result = matchSchemes(engineer, schemes);
  assert.equal(result.qualifiedCount, 0);
  assert.equal(result.totalAnnualValue, 0);

  const health = result.unmatched.find((u) => u.scheme.id === 'health-insurance-subsidy');
  assert.ok(health);
  assert.ok(health.missing.en[0].includes('85,000'));
});

test('3. 35yo person with severe disability and low income qualifies for disability + health subsidy', () => {
  const disabledCitizen: CitizenProfileInput = {
    name: 'Bikash Gurung',
    age: 35,
    gender: 'male',
    marital_status: 'married',
    occupation: 'none',
    monthly_income: 5000,
    disability: 'full',
    district: 'Kaski',
  };

  const result = matchSchemes(disabledCitizen, schemes);
  assert.deepEqual(
    result.matched.map((m) => m.scheme.id),
    ['disability-allowance', 'health-insurance-subsidy']
  );
  assert.equal(result.totalAnnualValue, 2128 * 12 + 6000);
});

test('4. 40yo smallholder farmer (NPR 12,000) qualifies for farmer seed grant + health insurance', () => {
  const farmer: CitizenProfileInput = {
    name: 'Hari Bahadur Magar',
    age: 40,
    gender: 'male',
    marital_status: 'married',
    occupation: 'farmer',
    monthly_income: 12000,
    disability: 'none',
    district: 'Chitwan',
  };

  const result = matchSchemes(farmer, schemes);
  assert.deepEqual(
    result.matched.map((m) => m.scheme.id),
    ['farmer-seed-grant', 'health-insurance-subsidy']
  );
  assert.equal(result.totalAnnualValue, 16000);
});

test('5. 19yo low-income female single student qualifies for scholarship, single women support, and health insurance', () => {
  const student: CitizenProfileInput = {
    name: 'Sita Chaudhary',
    age: 19,
    gender: 'female',
    marital_status: 'single',
    occupation: 'student',
    monthly_income: 6000,
    disability: 'none',
    district: 'Morang',
  };

  const result = matchSchemes(student, schemes);
  assert.deepEqual(
    result.matched.map((m) => m.scheme.id),
    ['student-scholarship', 'single-women-allowance', 'health-insurance-subsidy']
  );
  assert.equal(result.totalAnnualValue, 12000 + 9600 + 6000);
});

test('6. 50yo daily-wage laborer (NPR 9,000) qualifies for safe housing grant + health insurance', () => {
  const laborer: CitizenProfileInput = {
    name: 'Ram Prasad Tamang',
    age: 50,
    gender: 'male',
    marital_status: 'married',
    occupation: 'laborer',
    monthly_income: 9000,
    disability: 'none',
    district: 'Lalitpur',
  };

  const result = matchSchemes(laborer, schemes);
  assert.deepEqual(
    result.matched.map((m) => m.scheme.id),
    ['safe-housing-grant', 'health-insurance-subsidy']
  );
  assert.equal(result.totalAnnualValue, 21000);
});

test('Annualization, validation, and renewal helper sanity checks', () => {
  assert.equal(annualizeBenefit(1500, 'monthly'), 18000);
  assert.equal(annualizeBenefit(2500, 'quarterly'), 10000);
  assert.equal(annualizeBenefit(6000, 'annual'), 6000);

  const errors = validateProfileInput({ name: '', age: 150, monthly_income: -10 }, 'en');
  assert.ok(errors.name);
  assert.ok(errors.age);
  assert.ok(errors.monthly_income);

  const days = computeDaysUntilRenewal('2026-12-01', 'annual', new Date('2026-12-05'));
  assert.ok(days >= 360 && days <= 365);

  // Direct single scheme check
  const senior = schemes.find((s) => s.id === 'senior-citizen-allowance')!;
  const seniorMatch = evaluateScheme(
    {
      name: 'Test',
      age: 60,
      gender: 'male',
      marital_status: 'married',
      occupation: 'none',
      monthly_income: 0,
      disability: 'none',
      district: 'Chitwan',
    },
    senior
  );
  assert.equal(seniorMatch.qualifies, true);
  assert.ok(seniorMatch.reasons.ne[0].includes('60'));

  assert.equal(toNepaliDigits(45600), '४५६००');
  assert.equal(formatNpr(45600, 'ne'), 'रु. ४५,६००');
  assert.equal(formatNpr(45600, 'en'), 'NPR 45,600');
});

test('7. New schemes: endangered indigenous, safe motherhood, disaster relief, separated, and disability card color tiers', () => {
  const endangeredScheme = schemes.find((s) => s.id === 'endangered-indigenous-allowance')!;
  const endangeredRes = evaluateScheme(
    {
      name: 'Kusunda Applicant',
      age: 30,
      gender: 'female',
      marital_status: 'married',
      occupation: 'farmer',
      monthly_income: 4000,
      disability: 'none',
      district: 'Dang',
      municipality: 'Ghorahi Sub-Metropolitan',
      other_eligibility_category: 'Endangered indigenous community (Kusunda)',
    },
    endangeredScheme
  );
  assert.equal(endangeredRes.tier, 'eligible');

  const maternityScheme = schemes.find((s) => s.id === 'safe-motherhood-aama-program')!;
  const maternityRes = evaluateScheme(
    {
      name: 'Mina BK',
      age: 26,
      gender: 'female',
      marital_status: 'married',
      occupation: 'homemaker',
      monthly_income: 0,
      no_income: true,
      disability: 'none',
      district: 'Chitwan',
      municipality: 'Bharatpur Metropolitan',
      other_eligibility_category: 'Pregnant mother attending ANC checkups',
    },
    maternityScheme
  );
  assert.equal(maternityRes.tier, 'eligible');

  const disasterScheme = schemes.find((s) => s.id === 'disaster-emergency-relief')!;
  const disasterRes = evaluateScheme(
    {
      name: 'Prem Tamang',
      age: 42,
      gender: 'male',
      marital_status: 'married',
      occupation: 'laborer',
      monthly_income: 6000,
      disability: 'none',
      district: 'Kavrepalanchok',
      municipality: 'Dhulikhel Municipality',
      housing_condition: 'homeless_or_at_risk',
    },
    disasterScheme
  );
  assert.equal(disasterRes.tier, 'potential');

  const singleWomanScheme = schemes.find((s) => s.id === 'single-women-allowance')!;
  const separatedRes = evaluateScheme(
    {
      name: 'Gita Rai',
      age: 38,
      gender: 'female',
      marital_status: 'separated',
      occupation: 'farmer',
      monthly_income: 7000,
      disability: 'none',
      district: 'Ilam',
    },
    singleWomanScheme
  );
  assert.equal(separatedRes.tier, 'eligible');

  const disabilityScheme = schemes.find((s) => s.id === 'disability-allowance')!;
  const partialBlueRes = evaluateScheme(
    {
      name: 'Nabin Thapa',
      age: 29,
      gender: 'male',
      marital_status: 'single',
      occupation: 'unemployed',
      monthly_income: 0,
      disability: 'partial',
      disability_card_color: 'blue',
      district: 'Kaski',
    },
    disabilityScheme
  );
  assert.equal(partialBlueRes.tier, 'eligible');

  const partialYellowRes = evaluateScheme(
    {
      name: 'Nabin Thapa',
      age: 29,
      gender: 'male',
      marital_status: 'single',
      occupation: 'unemployed',
      monthly_income: 0,
      disability: 'partial',
      disability_card_color: 'yellow',
      district: 'Kaski',
    },
    disabilityScheme
  );
  assert.equal(partialYellowRes.tier, 'potential');
});

