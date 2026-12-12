import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSearch } from 'lucide-react';
import ModalDialog from './ModalDialog.jsx';

const SAMPLE_PPA = {
  url: 'https://www.iita.org/about/jobs/',
  raw_text:
    'NYSC PPA Placement at IITA Ibadan, Oyo State for Computer Science, Agriculture, Biochemistry, and Engineering corps members. Monthly PPA stipend paid plus campus facilities.',
};

const SAMPLE_SCHOLARSHIP = {
  url: 'https://www.daad.de/en/studying-in-germany/scholarships/',
  raw_text:
    'DAAD EPOS Master of Science Scholarship 2027 (Germany) open to Nigerian Engineering, Computer Science, Public Health, and Economics graduates with 2:1. Fully funded with monthly stipend. IELTS required. Deadline: 2027-08-31.',
};

const SAMPLE_SCAM = {
  url: 'http://bit.ly/quick-gt-nigeria-form',
  raw_text:
    'Urgent Graduate Trainee Recruitment Lagos! Send CV to gmail and pay a refundable registration fee for guaranteed visa and placement.',
};

export default function AnalyzerModal({ open, onClose, onAnalyze, backendMode }) {
  const [url, setUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [saveToHub, setSaveToHub] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!url.trim() && !rawText.trim()) {
      setError('Paste an opportunity URL, posting text, or both to check.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await onAnalyze({
        url: url.trim() || null,
        raw_text: rawText.trim() || null,
        save_to_hub: saveToHub,
      });
      setResult(res);
    } catch (err) {
      setError(err?.message || 'Could not process this listing.');
    } finally {
      setLoading(false);
    }
  };

  const loadSample = (sample) => {
    setUrl(sample.url);
    setRawText(sample.raw_text);
    setResult(null);
    setError('');
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Check & Add an Opportunity"
      subtitle={
        backendMode === 'python'
          ? 'Paste any scholarship, graduate trainee, internship, or NYSC PPA link to extract deadlines, eligible departments, and check for scam signs.'
          : 'Paste posting text or a link to verify legitimacy, extract requirements, and add it to the board.'
      }
      size="lg"
    >
      <div className="sample-bar">
        <span className="sample-bar__label">Test samples:</span>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadSample(SAMPLE_PPA)}>
          South West NYSC PPA
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadSample(SAMPLE_SCHOLARSHIP)}>
          MSc Scholarship
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadSample(SAMPLE_SCAM)}>
          Suspicious Post
        </button>
      </div>

      <form className="stack-form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="analyzer-url">Opportunity URL (Optional if pasting text)</label>
          <input
            id="analyzer-url"
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://scholarship.ptdf.gov.ng/ or company careers link"
          />
        </div>

        <div className="field">
          <label htmlFor="analyzer-text">Posting Text / WhatsApp Broadcast / Call for Applications</label>
          <textarea
            id="analyzer-text"
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste the job, NYSC PPA, SIWES, or Master's scholarship details here..."
          />
        </div>

        <label className="checkbox-row" htmlFor="analyzer-save">
          <input
            id="analyzer-save"
            type="checkbox"
            checked={saveToHub}
            onChange={(e) => setSaveToHub(e.target.checked)}
          />
          <span>Save verified listing to the directory</span>
        </label>

        {error ? (
          <p className="alert alert--error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={loading}>
            <FileSearch size={16} aria-hidden="true" />
            {loading ? 'Checking...' : 'Check & Extract Details'}
          </button>
        </div>
      </form>

      {result ? (
        <section className="analysis-result" aria-live="polite">
          <div className="analysis-result__head">
            <CheckCircle2 size={19} aria-hidden="true" />
            <h2>{result.opportunity.title}</h2>
          </div>

          <div className="pill-row">
            <span className="pill pill--slate">
              Category: {result.opportunity.category.replace('_', ' ')}
            </span>
            <span className="pill pill--neutral">Location: {result.opportunity.location}</span>
            <span className="pill pill--green">Profile Fit: {result.opportunity.match_score}%</span>
            <span className="pill pill--neutral">
              Trust: {result.opportunity.trust?.level?.toUpperCase()} ({result.opportunity.trust?.score}/100)
            </span>
          </div>

          <p className="analysis-note">
            Detected Departments:{' '}
            <strong>{(result.opportunity.departments || ['All Departments']).join(', ')}</strong> •
            Deadline: <strong>{result.opportunity.deadline || 'Rolling'}</strong>
          </p>

          {result.warnings?.length ? (
            <ul className="warning-list" role="list">
              {result.warnings.map((w) => (
                <li key={w} className="alert alert--warning">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </ModalDialog>
  );
}
