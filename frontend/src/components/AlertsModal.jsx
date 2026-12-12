import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Mail, Send, AlertCircle } from 'lucide-react';
import ModalDialog from './ModalDialog.jsx';

const ALERT_CATEGORIES = [
  { id: 'masters_scholarship', label: "Master's Scholarships" },
  { id: 'graduate_trainee', label: 'Graduate Trainee' },
  { id: 'internship', label: 'Internships & SIWES' },
  { id: 'nysc_ppa', label: 'South West NYSC PPA' },
];

export default function AlertsModal({
  open,
  onClose,
  settings,
  logs,
  department,
  smtpConfigured,
  telegramConfigured,
  onSaveSettings,
  onSendAlert,
}) {
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings, open]);

  const toggleCategory = (catId) => {
    setForm((prev) => {
      const exists = prev.categories.includes(catId);
      const next = exists ? prev.categories.filter((c) => c !== catId) : [...prev.categories, catId];
      return { ...prev, categories: next.length ? next : [catId] };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      await onSaveSettings(form);
      setFeedback('Alert preferences saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleDispatch = async (channel, mode) => {
    setSending(`${channel}-${mode}`);
    setFeedback('');
    try {
      await onSaveSettings(form);
      const res = await onSendAlert({ channel, mode });
      const summary = (res.logs || [])
        .map((l) => `${l.channel.toUpperCase()}: ${l.status} — ${l.detail}`)
        .join(' | ');
      setFeedback(summary || 'Alert dispatched.');
    } catch (err) {
      setFeedback(err?.message || 'Could not dispatch alert.');
    } finally {
      setSending('');
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Email & Telegram Alerts"
      subtitle={`Get notified about matching opportunities and deadlines for ${department}.`}
      size="lg"
    >
      <form className="stack-form" onSubmit={handleSave}>
        <div className="alert-channels-grid">
          <section className="channel-box">
            <div className="channel-box__head">
              <Mail size={17} aria-hidden="true" />
              <h2>Email Alerts</h2>
              <span className={`tag-status ${smtpConfigured ? 'tag-status--ok' : 'tag-status--muted'}`}>
                {smtpConfigured ? 'SMTP Connected' : 'Preview Mode'}
              </span>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.email_enabled}
                onChange={(e) => setForm({ ...form, email_enabled: e.target.checked })}
              />
              <span>Enable Email notifications</span>
            </label>

            <div className="field">
              <label htmlFor="alert-email">Recipient Email Address</label>
              <input
                id="alert-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={form.email_address}
                onChange={(e) => setForm({ ...form, email_address: e.target.value })}
                placeholder="you@example.com"
              />
            </div>

            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={Boolean(sending)}
              onClick={() => handleDispatch('email', 'test')}
            >
              <Send size={14} aria-hidden="true" />
              {sending === 'email-test' ? 'Sending...' : 'Send Test Email'}
            </button>
          </section>

          <section className="channel-box">
            <div className="channel-box__head">
              <Send size={17} aria-hidden="true" />
              <h2>Telegram Alerts</h2>
              <span
                className={`tag-status ${
                  telegramConfigured || (form.telegram_bot_token && form.telegram_chat_id)
                    ? 'tag-status--ok'
                    : 'tag-status--muted'
                }`}
              >
                {telegramConfigured || (form.telegram_bot_token && form.telegram_chat_id)
                  ? 'Bot Ready'
                  : 'Needs Bot Token'}
              </span>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={form.telegram_enabled}
                onChange={(e) => setForm({ ...form, telegram_enabled: e.target.checked })}
              />
              <span>Enable Telegram Bot notifications</span>
            </label>

            <div className="field">
              <label htmlFor="alert-tg-chat">Telegram Chat ID</label>
              <input
                id="alert-tg-chat"
                type="text"
                value={form.telegram_chat_id}
                onChange={(e) => setForm({ ...form, telegram_chat_id: e.target.value })}
                placeholder="e.g. 123456789 (get via @userinfobot)"
              />
            </div>

            <div className="field">
              <label htmlFor="alert-tg-token">Telegram Bot Token (Optional — or set in backend/.env)</label>
              <input
                id="alert-tg-token"
                type="password"
                value={form.telegram_bot_token}
                onChange={(e) => setForm({ ...form, telegram_bot_token: e.target.value })}
                placeholder="From @BotFather"
              />
            </div>

            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={Boolean(sending)}
              onClick={() => handleDispatch('telegram', 'test')}
            >
              <Send size={14} aria-hidden="true" />
              {sending === 'telegram-test' ? 'Sending...' : 'Send Test Telegram'}
            </button>
          </section>
        </div>

        <fieldset className="chip-fieldset">
          <legend>Alert Rules &amp; Categories</legend>
          <div className="field-row">
            <div className="field">
              <label htmlFor="alert-frequency">Delivery Schedule</label>
              <select
                id="alert-frequency"
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value })}
              >
                <option value="instant">Instant (High-match alerts)</option>
                <option value="daily">Daily Morning Digest</option>
                <option value="weekly">Weekly Roundup</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="alert-min-match">Minimum Match Score (%)</label>
              <input
                id="alert-min-match"
                type="number"
                min={0}
                max={100}
                value={form.min_match_score}
                onChange={(e) => setForm({ ...form, min_match_score: Number(e.target.value) || 0 })}
              />
            </div>

            <div className="field">
              <label htmlFor="alert-deadline-days">Deadline Reminder (Days Before)</label>
              <input
                id="alert-deadline-days"
                type="number"
                min={1}
                max={30}
                value={form.deadline_days_before}
                onChange={(e) => setForm({ ...form, deadline_days_before: Number(e.target.value) || 7 })}
              />
            </div>
          </div>

          <div className="chip-grid" style={{ marginBlockStart: '0.75rem' }}>
            {ALERT_CATEGORIES.map((cat) => {
              const active = form.categories.includes(cat.id);
              return (
                <label key={cat.id} className={`check-chip ${active ? 'check-chip--active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleCategory(cat.id)}
                  />
                  <span>{cat.label}</span>
                </label>
              );
            })}
          </div>

          <label className="checkbox-row" style={{ marginBlockStart: '0.75rem' }}>
            <input
              type="checkbox"
              checked={form.department_only}
              onChange={(e) => setForm({ ...form, department_only: e.target.checked })}
            />
            <span>Only include opportunities open to my selected department ({department})</span>
          </label>
        </fieldset>

        {feedback ? (
          <p className="alert alert--info" role="status" aria-live="polite">
            <Bell size={16} aria-hidden="true" />
            <span>{feedback}</span>
          </p>
        ) : null}

        <div className="form-actions">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={Boolean(sending)}
            onClick={() => handleDispatch('both', 'digest')}
          >
            <Send size={15} aria-hidden="true" />
            {sending === 'both-digest' ? 'Sending Digest...' : 'Send Matching Digest Now (Email + Telegram)'}
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Alert Settings'}
          </button>
        </div>
      </form>

      <details className="setup-details">
        <summary>How to connect live Gmail SMTP &amp; Telegram Bot delivery</summary>
        <ol className="bullet-list" style={{ marginBlockStart: '0.6rem' }}>
          <li>
            <strong>Telegram (2 minutes):</strong> Message <code>@BotFather</code> on Telegram, run{' '}
            <code>/newbot</code>, copy the Bot Token, send <code>/start</code> to your new bot, then
            message <code>@userinfobot</code> to get your numeric Chat ID.
          </li>
          <li>
            <strong>Email (SMTP):</strong> Open <code>backend/.env</code> and fill{' '}
            <code>SMTP_HOST=smtp.gmail.com</code>, <code>SMTP_PORT=587</code>,{' '}
            <code>SMTP_USER=yourgmail@gmail.com</code>, and a Google App Password in{' '}
            <code>SMTP_PASSWORD</code>, then restart the Python server.
          </li>
        </ol>
      </details>

      {logs?.length > 0 ? (
        <section className="alert-logs-section">
          <h2>Recent Alert Delivery Log</h2>
          <ul className="log-list" role="list">
            {logs.slice(0, 6).map((log) => (
              <li key={log.id} className="log-item">
                <div className="log-item__top">
                  <span className="log-channel">
                    {log.status === 'failed' ? (
                      <AlertCircle size={14} aria-hidden="true" />
                    ) : (
                      <CheckCircle2 size={14} aria-hidden="true" />
                    )}
                    <strong>{log.channel.toUpperCase()}</strong> → {log.recipient}
                  </span>
                  <span className={`tag-status tag-status--${log.status === 'failed' ? 'err' : log.status === 'sent' ? 'ok' : 'muted'}`}>
                    {log.status}
                  </span>
                </div>
                <p className="log-item__detail">{log.detail}</p>
                {log.preview_text ? (
                  <details className="preview-details">
                    <summary>View message preview</summary>
                    <pre className="preview-pre">{log.preview_text}</pre>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </ModalDialog>
  );
}
