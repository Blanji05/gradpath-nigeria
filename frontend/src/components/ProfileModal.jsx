import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import ModalDialog from './ModalDialog.jsx';
import { DEPARTMENTS, SOUTH_WEST_STATES } from '../engine/seedOpportunities.js';

export default function ProfileModal({ open, onClose, profile, onSave }) {
  const [form, setForm] = useState(profile);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(profile);
  }, [profile, open]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Your Academic & Career Profile"
      subtitle="Select your department, CGPA class, and NYSC status to score every scholarship, graduate scheme, internship, and South West PPA."
      size="md"
    >
      <form className="stack-form" onSubmit={handleSubmit}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="profile-name">Name</label>
            <input
              id="profile-name"
              type="text"
              autoComplete="name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="profile-department">Department / Field of Study</label>
            <select
              id="profile-department"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="profile-stage">Academic / Career Stage</label>
            <select
              id="profile-stage"
              value={form.academic_status}
              onChange={(e) => setForm({ ...form, academic_status: e.target.value })}
            >
              <option value="undergraduate_200_300">200L–300L Undergraduate</option>
              <option value="undergraduate_400_siwes">400L / SIWES Student</option>
              <option value="final_year">Final Year Student</option>
              <option value="fresh_graduate">Fresh Graduate (0–2 yrs)</option>
              <option value="experienced_graduate">Experienced Graduate (2+ yrs)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="profile-cgpa">CGPA / Degree Class</label>
            <select
              id="profile-cgpa"
              value={form.cgpa_band}
              onChange={(e) => setForm({ ...form, cgpa_band: e.target.value })}
            >
              <option value="first_class">First Class (4.50+)</option>
              <option value="second_class_upper">Second Class Upper (2:1)</option>
              <option value="second_class_lower">Second Class Lower (2:2)</option>
              <option value="third_class">Third Class</option>
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="profile-nysc">NYSC Status</label>
            <select
              id="profile-nysc"
              value={form.nysc_status}
              onChange={(e) => setForm({ ...form, nysc_status: e.target.value })}
            >
              <option value="not_started">Pre-NYSC / Mobilizing Soon</option>
              <option value="ongoing">Currently Serving (Looking for PPA / Next Step)</option>
              <option value="completed">Completed (Discharge Certificate)</option>
              <option value="exempted">Exempted</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="profile-sw-state">Preferred South West State (for NYSC PPA)</label>
            <select
              id="profile-sw-state"
              value={form.preferred_sw_state || 'all'}
              onChange={(e) => setForm({ ...form, preferred_sw_state: e.target.value })}
            >
              <option value="all">Any South West State</option>
              {SOUTH_WEST_STATES.map((st) => (
                <option key={st} value={st}>
                  {st} State
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="profile-region">Overall Opportunity Region Preference</label>
          <select
            id="profile-region"
            value={form.target_region}
            onChange={(e) => setForm({ ...form, target_region: e.target.value })}
          >
            <option value="all">Inside &amp; Outside Nigeria</option>
            <option value="nigeria">Inside Nigeria</option>
            <option value="international">Outside Nigeria (Abroad)</option>
            <option value="remote">Global Remote (From Nigeria)</option>
          </select>
        </div>

        <fieldset className="chip-fieldset">
          <legend>International Scholarship Readiness</legend>
          <div className="checkbox-pair">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.has_english_test}
                onChange={(e) => setForm({ ...form, has_english_test: e.target.checked })}
              />
              <span>I have IELTS / TOEFL (or English proficiency letter ready)</span>
            </label>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.has_gre}
                onChange={(e) => setForm({ ...form, has_gre: e.target.checked })}
              />
              <span>I have a GRE score ready</span>
            </label>
          </div>
        </fieldset>

        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            <Save size={15} aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
