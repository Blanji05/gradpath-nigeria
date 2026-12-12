import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeTextLocal,
  assessTrustLocal,
  evaluateMatchLocal,
  matchesDepartment,
} from './localIntelligence.js';
import {
  DEFAULT_PROFILE,
  SEED_OPPORTUNITIES,
  SOUTH_WEST_STATES,
} from './seedOpportunities.js';

test('seeded dataset covers all 4 categories and all 6 South West Nigeria NYSC PPA states', () => {
  const categories = new Set(SEED_OPPORTUNITIES.map((o) => o.category));
  assert.ok(categories.has('graduate_trainee'));
  assert.ok(categories.has('masters_scholarship'));
  assert.ok(categories.has('internship'));
  assert.ok(categories.has('nysc_ppa'));

  const ppaStates = new Set(
    SEED_OPPORTUNITIES.filter((o) => o.category === 'nysc_ppa').map((o) => o.nigeria_state)
  );
  for (const state of SOUTH_WEST_STATES) {
    assert.ok(ppaStates.has(state), `Expected South West NYSC PPA listing for ${state}`);
  }
});

test('multi-department filtering matches scholarships for non-CS departments', () => {
  const healthScholarships = SEED_OPPORTUNITIES.filter(
    (o) =>
      o.category === 'masters_scholarship' &&
      matchesDepartment(o.departments, 'Medicine & Health Sciences')
  );
  assert.ok(healthScholarships.length >= 4);

  const lawScholarships = SEED_OPPORTUNITIES.filter(
    (o) =>
      o.category === 'masters_scholarship' &&
      matchesDepartment(o.departments, 'Law & Social Sciences')
  );
  assert.ok(lawScholarships.length >= 3);
});

test('anti-scam verifier distinguishes official domains from fee-request red flags', () => {
  const legit = assessTrustLocal('https://scholarship.ptdf.gov.ng/', 'PTDF MSc fully funded');
  assert.equal(legit.level, 'verified');
  assert.ok(legit.score >= 85);

  const scam = assessTrustLocal(
    'http://bit.ly/fake-form',
    'Pay a refundable registration fee and send cv to gmail for guaranteed visa'
  );
  assert.equal(scam.level, 'caution');
  assert.ok(scam.score < 50);
});

test('department-aware eligibility matcher scores matching department higher', () => {
  const who = SEED_OPPORTUNITIES.find((o) => o.id === 'intl-msc-who-tdr');
  const med = evaluateMatchLocal(who, { ...DEFAULT_PROFILE, department: 'Medicine & Health Sciences' });
  const law = evaluateMatchLocal(who, { ...DEFAULT_PROFILE, department: 'Law & Social Sciences' });
  assert.ok(med.match_score > law.match_score);
});

test('local analyzer detects South West NYSC PPA postings and state', () => {
  const res = analyzeTextLocal(
    'https://www.iita.org/about/jobs/',
    'NYSC PPA Placement at IITA Ibadan Oyo State for Agriculture and Computer Science corps members. Monthly PPA stipend paid.',
    DEFAULT_PROFILE
  );
  assert.equal(res.opportunity.category, 'nysc_ppa');
  assert.equal(res.opportunity.nigeria_state, 'Oyo');
  assert.equal(res.opportunity.trust.level, 'verified');
});
