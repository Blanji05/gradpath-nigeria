import {
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ExternalLink,
  GraduationCap,
  Laptop,
  MapPin,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

const CATEGORY_META = {
  graduate_trainee: { label: 'Graduate Trainee', icon: Briefcase, tone: 'slate' },
  masters_scholarship: { label: "Master's Scholarship", icon: GraduationCap, tone: 'green' },
  internship: { label: 'Internship / SIWES', icon: Laptop, tone: 'amber' },
  nysc_ppa: { label: 'NYSC PPA (South West)', icon: Building2, tone: 'teal' },
};

const TRACKER_LABEL = {
  none: 'Save',
  saved: 'Saved',
  preparing: 'Preparing',
  applied: 'Applied',
  interview: 'Interview',
};

function formatDeadline(opp) {
  if (opp.is_rolling || !opp.deadline) return 'Rolling';
  const dt = new Date(`${opp.deadline}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return opp.deadline;
  const formatted = dt.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return opp.is_expired ? `Closed (${formatted})` : formatted;
}

export default function OpportunityCard({ opportunity, onInspect, onQuickSave }) {
  const cat = CATEGORY_META[opportunity.category] || CATEGORY_META.graduate_trainee;
  const CatIcon = cat.icon;
  const matchScore = opportunity.match_score ?? 80;
  const matchTone = matchScore >= 80 ? 'high' : matchScore >= 60 ? 'mid' : 'low';
  const trustLevel = opportunity.trust?.level || 'standard';
  const isTracked = opportunity.tracker_status && opportunity.tracker_status !== 'none';
  const requirements = opportunity.requirements || [];
  const visibleRequirements = requirements.slice(0, 4);
  const extraReqCount = Math.max(0, requirements.length - visibleRequirements.length);

  return (
    <li className="card-wrapper">
      <article className={`opp-card ${opportunity.is_expired ? 'opp-card--expired' : ''}`}>
        <div className="opp-card__top">
          <div className="pill-row">
            <span className={`pill pill--${cat.tone}`}>
              <CatIcon size={13} aria-hidden="true" />
              {cat.label}
            </span>
            {opportunity.nigeria_state ? (
              <span className="pill pill--neutral">{opportunity.nigeria_state} State</span>
            ) : (
              <span className="pill pill--neutral">
                {opportunity.region_scope === 'nigeria'
                  ? 'Nigeria'
                  : opportunity.region_scope === 'remote'
                    ? 'Global Remote'
                    : opportunity.country}
              </span>
            )}
          </div>
          <span
            className={`match-badge match-badge--${matchTone}`}
            aria-label={`${matchScore} percent profile fit`}
          >
            {matchScore}% fit
          </span>
        </div>

        <div className="opp-card__header">
          <h2 className="opp-card__title">
            <button
              type="button"
              className="title-link-btn"
              onClick={() => onInspect(opportunity)}
            >
              {opportunity.title}
            </button>
          </h2>
          <p className="opp-card__org">{opportunity.organization}</p>
        </div>

        <div className="opp-card__body">
          <p className="opp-card__summary">{opportunity.summary}</p>

          <dl className="opp-meta">
            <div className="opp-meta__item">
              <dt className="visually-hidden">Location</dt>
              <dd>
                <MapPin size={14} aria-hidden="true" />
                <span>{opportunity.location}</span>
              </dd>
            </div>
            <div className="opp-meta__item">
              <dt className="visually-hidden">Deadline</dt>
              <dd>
                <Calendar size={14} aria-hidden="true" />
                <span>Deadline: {formatDeadline(opportunity)}</span>
              </dd>
            </div>
          </dl>

          <div className="opp-card__funding">{opportunity.funding_type}</div>

          {visibleRequirements.length > 0 ? (
            <div className="opp-reqs">
              <p className="opp-reqs__heading">Requirements</p>
              <ul className="opp-reqs__list" role="list">
                {visibleRequirements.map((req) => (
                  <li key={req} className="opp-reqs__item">
                    <Check size={13} className="opp-reqs__icon" aria-hidden="true" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
              {extraReqCount > 0 ? (
                <button
                  type="button"
                  className="opp-reqs__more"
                  onClick={() => onInspect(opportunity)}
                >
                  +{extraReqCount} more requirement{extraReqCount > 1 ? 's' : ''}
                </button>
              ) : null}
            </div>
          ) : null}

          <ul className="subfield-list" role="list" aria-label="Eligible departments">
            {(opportunity.departments || ['All Departments']).slice(0, 3).map((dept) => (
              <li key={dept} className="subfield-tag">
                {dept}
              </li>
            ))}
            {(opportunity.departments || []).length > 3 ? (
              <li className="subfield-tag">+{opportunity.departments.length - 3} more</li>
            ) : null}
          </ul>
        </div>

        <div className="opp-card__footer">
          <span className={`trust-chip trust-chip--${trustLevel}`}>
            {trustLevel === 'caution' ? (
              <ShieldAlert size={14} aria-hidden="true" />
            ) : (
              <ShieldCheck size={14} aria-hidden="true" />
            )}
            {trustLevel === 'verified'
              ? 'Official Portal'
              : trustLevel === 'caution'
                ? 'Verify Caution'
                : 'Standard Source'}
          </span>

          <div className="card-actions">
            <button
              type="button"
              className={`btn btn--ghost btn--sm ${isTracked ? 'btn--saved' : ''}`}
              onClick={() => onQuickSave(opportunity)}
              aria-pressed={isTracked}
              aria-label={`${isTracked ? 'Remove saved status for' : 'Save'} ${opportunity.title}`}
            >
              <Bookmark size={14} aria-hidden="true" />
              {TRACKER_LABEL[opportunity.tracker_status || 'none']}
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => onInspect(opportunity)}
              aria-label={`View full requirements and eligibility for ${opportunity.title}`}
            >
              Full Details
            </button>
            <a
              href={opportunity.apply_url}
              target="_blank"
              rel="noopener noreferrer"
              className="icon-btn icon-btn--bordered"
              aria-label={`Open official portal for ${opportunity.title} (opens in new tab)`}
            >
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </article>
    </li>
  );
}
