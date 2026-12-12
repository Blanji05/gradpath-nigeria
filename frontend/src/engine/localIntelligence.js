const TRUSTED_DOMAINS = new Set([
  'ptdf.gov.ng',
  'scholarship.ptdf.gov.ng',
  'nitda.gov.ng',
  'chevening.org',
  'cscuk.fcdo.gov.uk',
  'eacea.ec.europa.eu',
  'daad.de',
  'stipendiumhungaricum.hu',
  'africa.engineering.cmu.edu',
  'mastercardfdn.org',
  'ng.usembassy.gov',
  'tdr.who.int',
  'ng.emb-japan.go.jp',
  'interswitchgroup.com',
  'mtn.ng',
  'moniepoint.com',
  'paystack.com',
  'accessbankplc.com',
  'kpmg.com',
  'nigerialng.com',
  'bloomberg.com',
  'google.com',
  'summerofcode.withgoogle.com',
  'buildyourfuture.withgoogle.com',
  'careers.microsoft.com',
  'careers.mastercard.com',
  'outreachy.org',
  'shell.com.ng',
  'worldbank.org',
  'iita.org',
  'ui.edu.ng',
  'oauife.edu.ng',
  'futa.edu.ng',
  'covenantuniversity.edu.ng',
  'abuad.edu.ng',
  'nestle-cwa.com',
]);

const SCAM_FLAGS = [
  'processing fee',
  'registration fee',
  'pay to apply',
  'whatsapp only',
  'send cv to gmail',
  'guaranteed visa',
  'refundable fee',
  'wire transfer',
];

const DEPARTMENT_KEYWORDS = {
  'Computer Science': ['computer science', 'software', 'ai ', 'machine learning', 'cybersecurity', 'data science', 'python', 'developer', 'ict'],
  Engineering: ['engineering', 'mechanical', 'electrical', 'civil', 'chemical', 'petroleum', 'b.eng'],
  'Business & Economics': ['economics', 'business', 'management', 'marketing', 'supply chain', 'strategy'],
  'Accounting & Finance': ['accounting', 'finance', 'audit', 'tax', 'banking', 'ican', 'acca'],
  'Medicine & Health Sciences': ['medicine', 'public health', 'nursing', 'pharmacy', 'epidemiology', 'mph', 'clinical'],
  'Natural & Physical Sciences': ['biology', 'biochemistry', 'microbiology', 'chemistry', 'physics', 'mathematics', 'geology', 'statistics'],
  'Law & Social Sciences': ['law', 'llm', 'legal', 'political science', 'sociology', 'public policy', 'governance'],
  'Agriculture & Environment': ['agriculture', 'agronomy', 'environment', 'climate', 'food science', 'iita'],
  'Arts & Communication': ['mass communication', 'journalism', 'media', 'public relations', 'humanities', 'technical writing'],
};

const SW_HINTS = {
  Lagos: ['lagos', 'yaba', 'victoria island', 'lekki', 'ikeja'],
  Ogun: ['ogun', 'abeokuta', 'ota', 'agbara', 'sagamu', 'ilishan', 'covenant', 'babcock'],
  Oyo: ['oyo', 'ibadan', 'iita', 'ogbomoso'],
  Osun: ['osun', 'osogbo', 'ile-ife', 'oau'],
  Ondo: ['ondo', 'akure', 'futa'],
  Ekiti: ['ekiti', 'ado-ekiti', 'abuad'],
};

export const CGPA_RANK = {
  first_class: 4,
  second_class_upper: 3,
  second_class_lower: 2,
  third_class: 1,
};

export const CGPA_LABELS = {
  first_class: 'First Class (4.50+)',
  second_class_upper: 'Second Class Upper (2:1)',
  second_class_lower: 'Second Class Lower (2:2)',
  third_class: 'Third Class',
};

export const STATUS_LABELS = {
  undergraduate_200_300: '200L–300L Undergraduate',
  undergraduate_400_siwes: '400L / SIWES Student',
  final_year: 'Final Year Student',
  fresh_graduate: 'Fresh Graduate (0–2 yrs)',
  experienced_graduate: 'Experienced Graduate (2+ yrs)',
};

export function matchesDepartment(oppDepartments, selectedDepartment) {
  if (!selectedDepartment || selectedDepartment === 'all' || selectedDepartment === 'All Departments') {
    return true;
  }
  const set = new Set((oppDepartments || []).map((d) => d.toLowerCase()));
  return set.has('all departments') || set.has(selectedDepartment.toLowerCase());
}

export function assessTrustLocal(url, rawText = '') {
  let domain = 'text-submission';
  let isHttps = true;
  if (url) {
    try {
      const normalized = url.startsWith('http') ? url : `https://${url}`;
      const parsed = new URL(normalized);
      domain = parsed.hostname.replace(/^www\./, '').toLowerCase();
      isHttps = parsed.protocol === 'https:';
    } catch {
      domain = 'invalid-url';
    }
  }

  let score = 65;
  const reasons = [];
  if (isHttps) score += 5;
  else {
    score -= 15;
    reasons.push('Link does not use HTTPS encryption.');
  }

  if (TRUSTED_DOMAINS.has(domain) || [...TRUSTED_DOMAINS].some((d) => domain.endsWith(`.${d}`))) {
    score += 30;
    reasons.push(`Verified official employer, university, or scholarship domain (${domain}).`);
  } else if (/\.(gov|gov\.ng|edu|edu\.ng|ac\.uk|europa\.eu|who\.int)$/.test(domain)) {
    score += 25;
    reasons.push(`Official academic or government domain (${domain}).`);
  } else if (['docs.google.com', 'forms.gle', 'bit.ly', 'tinyurl.com'].includes(domain)) {
    score -= 20;
    reasons.push('Shortened URL or generic form — verify the host organization before sharing sensitive documents.');
  } else if (domain === 'text-submission') {
    score -= 10;
    reasons.push('Checked from pasted text — add the official portal URL to verify domain trust.');
  } else {
    reasons.push(`Standard web domain (${domain}) — confirm it matches the official organization.`);
  }

  const lower = rawText.toLowerCase();
  for (const flag of SCAM_FLAGS) {
    if (lower.includes(flag)) {
      score -= 35;
      reasons.push(`Red flag detected: "${flag}". Legitimate scholarships, graduate schemes, and NYSC PPAs never ask for fees.`);
    }
  }

  score = Math.max(0, Math.min(100, score));
  const level = score >= 85 ? 'verified' : score >= 55 ? 'standard' : 'caution';
  return { score, level, domain, reasons };
}

export function isExpired(deadline) {
  if (!deadline) return false;
  const dt = new Date(`${deadline}T23:59:59`);
  if (Number.isNaN(dt.getTime())) return false;
  return dt < new Date();
}

export function evaluateMatchLocal(opp, profile) {
  let score = 22;
  const checks = [];

  if (matchesDepartment(opp.departments, profile.department)) {
    score += 25;
    checks.push({
      criterion: 'Department Eligibility',
      status: 'pass',
      detail: `Open to ${profile.department} (${(opp.departments || ['All Departments']).slice(0, 3).join(', ')}).`,
    });
  } else {
    score -= 22;
    checks.push({
      criterion: 'Department Eligibility',
      status: 'gap',
      detail: `Listed for ${(opp.departments || []).slice(0, 3).join(', ')}; your department is ${profile.department}.`,
    });
  }

  if (!opp.allowed_statuses?.length || opp.allowed_statuses.includes(profile.academic_status)) {
    score += 20;
    checks.push({
      criterion: 'Academic Stage',
      status: 'pass',
      detail: `Fits your stage (${STATUS_LABELS[profile.academic_status]}).`,
    });
  } else {
    score -= 15;
    const targets = opp.allowed_statuses.slice(0, 3).map((s) => STATUS_LABELS[s]).join(', ');
    checks.push({
      criterion: 'Academic Stage',
      status: 'gap',
      detail: `Targets ${targets}; your profile is ${STATUS_LABELS[profile.academic_status]}.`,
    });
  }

  if (!opp.min_cgpa) {
    score += 12;
    checks.push({
      criterion: 'CGPA / Degree Class',
      status: 'pass',
      detail: 'No strict minimum CGPA cutoff published.',
    });
  } else if (CGPA_RANK[profile.cgpa_band] >= CGPA_RANK[opp.min_cgpa]) {
    score += 14;
    checks.push({
      criterion: 'CGPA / Degree Class',
      status: 'pass',
      detail: `Your ${CGPA_LABELS[profile.cgpa_band]} meets the ${CGPA_LABELS[opp.min_cgpa]} requirement.`,
    });
  } else {
    score -= 14;
    checks.push({
      criterion: 'CGPA / Degree Class',
      status: 'gap',
      detail: `Requires ${CGPA_LABELS[opp.min_cgpa]} (profile: ${CGPA_LABELS[profile.cgpa_band]}).`,
    });
  }

  if (opp.category === 'nysc_ppa') {
    if (profile.nysc_status === 'not_started' || profile.nysc_status === 'ongoing') {
      score += 12;
      checks.push({
        criterion: 'NYSC Deployment Fit',
        status: 'pass',
        detail: `Suitable for active or prospective NYSC Corps Members (${opp.nigeria_state || 'South West Nigeria'}).`,
      });
    } else {
      score -= 10;
      checks.push({
        criterion: 'NYSC Deployment Fit',
        status: 'warning',
        detail: 'Designed for active/prospective NYSC Corps Members; your profile shows NYSC completed/exempted.',
      });
    }
  } else if (opp.requires_nysc) {
    if (profile.nysc_status === 'completed' || profile.nysc_status === 'exempted') {
      score += 10;
      checks.push({
        criterion: 'NYSC Requirement',
        status: 'pass',
        detail: 'NYSC discharge/exemption requirement satisfied.',
      });
    } else if (profile.nysc_status === 'ongoing') {
      score += 2;
      checks.push({
        criterion: 'NYSC Requirement',
        status: 'warning',
        detail: 'Requires NYSC discharge — confirm if your POP precedes onboarding.',
      });
    } else {
      score -= 14;
      checks.push({
        criterion: 'NYSC Requirement',
        status: 'gap',
        detail: 'Requires NYSC discharge or exemption certificate.',
      });
    }
  } else {
    score += 6;
    checks.push({
      criterion: 'NYSC Requirement',
      status: 'pass',
      detail: 'NYSC completion not required to apply.',
    });
  }

  if (opp.requires_english_test) {
    if (profile.has_english_test) {
      score += 5;
      checks.push({
        criterion: 'English Proficiency (IELTS/TOEFL)',
        status: 'pass',
        detail: 'English proficiency proof ready.',
      });
    } else {
      score -= 5;
      checks.push({
        criterion: 'English Proficiency (IELTS/TOEFL)',
        status: 'warning',
        detail: 'Usually requests IELTS/TOEFL (some universities accept a Nigerian university English MOI letter).',
      });
    }
  }

  if (opp.requires_gre && !profile.has_gre) {
    score -= 7;
    checks.push({
      criterion: 'GRE Test',
      status: 'warning',
      detail: 'GRE requested — verify if waivers apply.',
    });
  }

  if (opp.nigeria_state && profile.preferred_sw_state && profile.preferred_sw_state !== 'all') {
    if (opp.nigeria_state.toLowerCase() === profile.preferred_sw_state.toLowerCase()) {
      score += 8;
    }
  } else if (profile.target_region && profile.target_region !== 'all') {
    if (opp.region_scope === profile.target_region) score += 6;
    else if (profile.target_region === 'international' && opp.region_scope === 'remote') score += 3;
    else score -= 5;
  }

  return {
    match_score: Math.max(12, Math.min(99, score)),
    eligibility_checks: checks,
  };
}

export function analyzeTextLocal(url = '', rawText = '', profile) {
  const combined = `${url}\n${rawText}`.trim();
  const lower = ` ${combined.toLowerCase()} `;

  const ppaHits = ['nysc ppa', 'primary assignment', 'corps member', 'corper', 'ppa stipend', 'ppa allowance'].filter((k) =>
    lower.includes(k)
  ).length;
  const schHits = ['scholarship', 'master', 'msc', 'mph', 'postgraduate', 'tuition', 'erasmus', 'daad', 'ptdf', 'chevening'].filter((k) =>
    lower.includes(k)
  ).length;
  const intHits = ['internship', 'intern ', 'siwes', 'industrial training', 'gsoc', 'outreachy'].filter((k) => lower.includes(k)).length;

  let category = 'graduate_trainee';
  if (ppaHits > 0) category = 'nysc_ppa';
  else if (schHits >= intHits && schHits > 0) category = 'masters_scholarship';
  else if (intHits > 0) category = 'internship';

  let nigeria_state = null;
  for (const [state, hints] of Object.entries(SW_HINTS)) {
    if (hints.some((h) => lower.includes(h))) {
      nigeria_state = state;
      break;
    }
  }

  const hasNigeria = Boolean(nigeria_state) || ['nigeria', 'abuja', 'nysc', 'siwes', 'ptdf', 'nitda', 'naira'].some((k) => lower.includes(k));
  const foreignMatch = ['united kingdom', 'germany', 'canada', 'united states', 'ireland', 'france', 'hungary', 'rwanda', 'europe'].find((c) =>
    lower.includes(c)
  );
  const isRemote = lower.includes('remote');

  let region_scope = 'international';
  let country = 'International';
  let location = 'International / Global';
  if (isRemote && !foreignMatch && !hasNigeria) {
    region_scope = 'remote';
    country = 'Global Remote';
    location = '100% Remote (Open to Nigeria)';
  } else if (foreignMatch) {
    region_scope = 'international';
    country = foreignMatch.replace(/\b\w/g, (c) => c.toUpperCase());
    location = hasNigeria ? `${country} (Open to Nigerian Applicants)` : `${country} (International)`;
  } else if (hasNigeria) {
    region_scope = 'nigeria';
    country = 'Nigeria';
    location = nigeria_state ? `${nigeria_state} State, Nigeria` : 'Nigeria';
  }

  const departments = Object.entries(DEPARTMENT_KEYWORDS)
    .filter(([, kws]) => kws.some((k) => lower.includes(k)))
    .map(([name]) => name);
  if (!departments.length) departments.push('All Departments');

  const isoMatch = combined.match(/\b(202[5-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  const deadline = isoMatch ? isoMatch[0] : null;
  const firstLine = rawText.trim().split('\n')[0]?.trim() || '';
  const title = firstLine.length >= 6 ? firstLine.slice(0, 105) : `${departments[0]} ${category.replace('_', ' ')}`;

  let organization = 'Submitted Organization';
  if (url) {
    try {
      const host = new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '');
      const generic = new Set(['careers', 'jobs', 'apply', 'portal', 'scholarship', 'scholarships']);
      const chosen = host.split('.').find((p) => !generic.has(p)) || host.split('.')[0];
      organization = chosen.length <= 4 ? chosen.toUpperCase() : chosen.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    } catch {
      // keep default
    }
  }

  const min_cgpa = lower.includes('first class')
    ? 'first_class'
    : lower.includes('2:1') || lower.includes('second class upper')
      ? 'second_class_upper'
      : lower.includes('2:2')
        ? 'second_class_lower'
        : null;
  const requires_nysc = category !== 'nysc_ppa' && lower.includes('nysc') && !lower.includes('not required');
  const requires_english_test = lower.includes('ielts') || lower.includes('toefl');
  const requires_gre = lower.includes('gre') && !lower.includes('without gre') && !lower.includes('gre optional');
  const funding_type =
    lower.includes('fully funded') || lower.includes('full tuition')
      ? 'Fully Funded'
      : lower.includes('paid') || lower.includes('stipend') || lower.includes('allawee') || lower.includes('salary')
        ? 'Paid / Stipend Included'
        : 'Check Official Portal';

  const allowed_statuses =
    category === 'internship'
      ? ['undergraduate_200_300', 'undergraduate_400_siwes', 'final_year']
      : category === 'nysc_ppa'
        ? ['final_year', 'fresh_graduate']
        : category === 'masters_scholarship'
          ? ['final_year', 'fresh_graduate', 'experienced_graduate']
          : ['fresh_graduate', 'experienced_graduate'];

  const requirements = [];
  if (min_cgpa) requirements.push(`Minimum grade: ${CGPA_LABELS[min_cgpa]}`);
  else if (category === 'masters_scholarship') requirements.push("Bachelor's degree & official academic transcripts");
  else if (category === 'graduate_trainee') requirements.push("Bachelor's degree / HND in an eligible discipline");
  else if (category === 'internship') requirements.push('Enrolled student or recent graduate with relevant skills');

  if (requires_nysc) requirements.push('Completed NYSC discharge or exemption certificate');
  if (category === 'nysc_ppa') {
    requirements.push(`NYSC deployment to ${nigeria_state || 'South West Nigeria'}`);
    requirements.push('NYSC posting letter, PPA request letter & updated CV');
  }
  if (requires_english_test) requirements.push('English proficiency proof (IELTS/TOEFL or MOI letter)');
  if (requires_gre) requirements.push('GRE score required (check portal for waivers)');
  if (category === 'masters_scholarship') requirements.push('Statement of Purpose (SOP), CV & 2 reference letters');
  else if (category !== 'nysc_ppa') requirements.push('Updated CV / portfolio & online application');
  requirements.push(`Eligible departments: ${departments.slice(0, 3).join(', ')}`);

  const emailMatch = combined.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const foundEmail = emailMatch ? emailMatch[0] : null;
  let application_method = 'online_portal';
  let how_to_apply_steps = [
    'Click the direct opportunity link to open the official application page.',
    'Prepare your CV/transcripts and submit the online application before the deadline.',
  ];
  if (category === 'nysc_ppa') {
    application_method = 'in_person_or_letter';
    how_to_apply_steps = [
      'Prepare your NYSC posting letter, statement of result, and updated CV.',
      `Contact HR / Registry${foundEmail ? ` (${foundEmail})` : ''} to request a PPA acceptance letter.`,
    ];
  } else if (foundEmail && (lower.includes('email') || lower.includes('send cv') || lower.includes('contact'))) {
    application_method = 'email_or_contact';
    how_to_apply_steps = [
      `Email your CV and cover note directly to ${foundEmail} with the role title as subject.`,
      'Attach your academic transcript/certificates and follow up within 5–7 business days.',
    ];
  } else if (lower.includes('fsb') || lower.includes('embassy') || lower.includes('nominat')) {
    application_method = 'portal_plus_nomination';
    how_to_apply_steps = [
      'Complete the application on the host scholarship portal linked.',
      'Submit the parallel nomination form to Nigeria Federal Scholarship Board (FSB) or the Embassy.',
    ];
  }

  const trust = assessTrustLocal(url, combined);
  const opp = {
    id: `local-${Date.now().toString(36)}`,
    title,
    organization,
    category,
    region_scope,
    country,
    location,
    nigeria_state,
    funding_type,
    summary: rawText.trim().slice(0, 260) || `${category.replace('_', ' ')} opportunity in ${location}.`,
    apply_url: url || 'https://example.org',
    source_name: 'Link Checker',
    deadline,
    is_rolling: !deadline,
    departments,
    cs_subfields: [],
    min_cgpa,
    requires_nysc,
    allowed_statuses,
    requires_english_test,
    requires_gre,
    requirements,
    benefits: [funding_type, `Departments: ${departments.slice(0, 3).join(', ')}`],
    application_method,
    contact_info: foundEmail,
    how_to_apply_steps,
    cs_relevance_score: 85,
    trust,
    tracker_status: 'none',
    created_at: new Date().toISOString(),
    is_expired: isExpired(deadline),
  };

  const match = evaluateMatchLocal(opp, profile);
  const warnings = [];
  if (trust.level === 'caution') warnings.push('Caution: Potential scam signs detected. Verify directly with the official organization.');

  return {
    engine_used: 'python_nlp',
    is_cs_relevant: matchesDepartment(departments, profile.department),
    cs_relevance_score: 85,
    opportunity: { ...opp, ...match },
    warnings,
  };
}
