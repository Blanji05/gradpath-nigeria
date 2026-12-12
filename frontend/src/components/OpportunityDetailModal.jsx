import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Landmark,
  Mail,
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

const METHOD_DETAILS = {
  online_portal: {
    label: 'Apply Directly on Official Website',
    cta: 'Go Directly to Application Page',
    icon: Globe,
    tone: 'green',
  },
  email_or_contact: {
    label: 'Message / Email Contact to Apply',
    cta: 'Open Official Contact / Careers Page',
    icon: Mail,
    tone: 'amber',
  },
  in_person_or_letter: {
    label: 'Submit Request Letter / Contact Office',
    cta: 'Open Registry / Office Contact Page',
    icon: FileText,
    tone: 'teal',
  },
  portal_plus_nomination: {
    label: 'Apply on Portal + Embassy / FSB Nomination',
    cta: 'Open Official Application Portal',
    icon: Landmark,
    tone: 'slate',
  },
};

function extractEmail(text) {
  if (!text) return null;
  const match = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  return match ? match[0] : null;
}

export default function OpportunityDetailModal({ opportunity, open, onClose, onUpdateTracker }) {
  if (!opportunity) return null;

  const trust = opportunity.trust || {
    level: 'standard',
    score: 70,
    domain: 'official',
    reasons: [],
  };
  const method = METHOD_DETAILS[opportunity.application_method] || METHOD_DETAILS.online_portal;
  const MethodIcon = method.icon;
  const contactEmail = extractEmail(opportunity.contact_info);
  const steps =
    opportunity.how_to_apply_steps?.length > 0
      ? opportunity.how_to_apply_steps
      : [
          'Open the direct official opportunity link below.',
          'Review the requirements, prepare your CV/documents, and submit your application before the deadline.',
        ];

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

        <section className="how-to-apply-box">
          <div className="how-to-apply-box__head">
            <h2>How to Apply</h2>
            <span className={`pill pill--${method.tone}`}>
              <MethodIcon size={13} aria-hidden="true" />
              {method.label}
            </span>
          </div>

          {opportunity.contact_info ? (
            <p className="how-to-apply-box__contact">
              <strong>Contact / Portal:</strong> {opportunity.contact_info}{' '}
              {contactEmail ? (
                <a className="inline-email-link" href={`mailto:${contactEmail}`}>
                  (Email {contactEmail})
                </a>
              ) : null}
            </p>
          ) : null}

          <ol className="steps-list">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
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
            <span>{method.cta}</span>
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </ModalDialog>
  );
}
