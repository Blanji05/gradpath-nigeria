import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import ModalDialog from './ModalDialog.jsx';

const TRACKER_OPTIONS = [
  { value: 'none', label: 'Not Tracked' },
  { value: 'saved', label: 'Saved for Later' },
  { value: 'preparing', label: 'Preparing Documents' },
  { value: 'applied', label: 'Application Submitted' },
  { value: 'interview', label: 'Shortlisted / Interview' },
];

export default function OpportunityDetailModal({ opportunity, open, onClose, onUpdateTracker }) {
  if (!opportunity) return null;

  const trust = opportunity.trust || {
    level: 'standard',
    score: 70,
    domain: 'official',
    reasons: [],
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={opportunity.title}
      subtitle={`${opportunity.organization} • ${opportunity.location}`}
      size="lg"
    >
      <div className="detail-grid">
        <section className="detail-banner">
          <div>
            <p className="detail-kicker">Profile Eligibility Score</p>
            <p className="detail-score">{opportunity.match_score ?? 80}% Fit</p>
          </div>
          <div className="detail-banner-meta">
            <span className="pill pill--neutral">{opportunity.funding_type}</span>
            {opportunity.nigeria_state ? (
              <span className="pill pill--teal">{opportunity.nigeria_state} State, South West</span>
            ) : null}
            <span className="pill pill--neutral">
              {opportunity.is_rolling || !opportunity.deadline
                ? 'Rolling Applications'
                : `Deadline: ${opportunity.deadline}`}
            </span>
          </div>
        </section>

        <section className="detail-section">
          <h2>Eligible Departments</h2>
          <ul className="subfield-list" role="list">
            {(opportunity.departments || ['All Departments']).map((dept) => (
              <li key={dept} className="subfield-tag">
                {dept}
              </li>
            ))}
          </ul>
        </section>

        <section className="detail-section">
          <h2>Eligibility Check (Against Your Profile)</h2>
          <ul className="check-list" role="list">
            {(opportunity.eligibility_checks || []).map((check) => (
              <li key={check.criterion} className={`check-item check-item--${check.status}`}>
                {check.status === 'pass' ? (
                  <CheckCircle2 size={18} aria-hidden="true" />
                ) : check.status === 'warning' ? (
                  <AlertTriangle size={18} aria-hidden="true" />
                ) : (
                  <XCircle size={18} aria-hidden="true" />
                )}
                <div>
                  <strong>{check.criterion}</strong>
                  <p>{check.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="detail-section">
          <h2>Overview</h2>
          <p className="detail-copy">{opportunity.summary}</p>
        </section>

        <div className="detail-two-col">
          <section className="detail-section">
            <h2>Requirements</h2>
            <ul className="bullet-list">
              {(opportunity.requirements || []).map((req) => (
                <li key={req}>{req}</li>
              ))}
            </ul>
          </section>

          <section className="detail-section">
            <h2>Funding &amp; Benefits</h2>
            <ul className="bullet-list">
              {(opportunity.benefits || []).map((ben) => (
                <li key={ben}>{ben}</li>
              ))}
            </ul>
          </section>
        </div>

        <section className={`trust-box trust-box--${trust.level}`}>
          <div className="trust-box__head">
            {trust.level === 'caution' ? (
              <ShieldAlert size={18} aria-hidden="true" />
            ) : (
              <ShieldCheck size={18} aria-hidden="true" />
            )}
            <h2>
              Source Verification ({trust.score}/100 — {trust.domain})
            </h2>
          </div>
          <ul className="bullet-list">
            {(trust.reasons || []).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </section>

        <div className="detail-actions">
          <div className="tracker-control">
            <label htmlFor="tracker-status-select">Application Status</label>
            <select
              id="tracker-status-select"
              value={opportunity.tracker_status || 'none'}
              onChange={(e) => onUpdateTracker(opportunity.id, e.target.value)}
            >
              {TRACKER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <a
            href={opportunity.apply_url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary"
          >
            Open Official Portal
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </ModalDialog>
  );
}
