import {
  DEFAULT_ALERT_SETTINGS,
  DEFAULT_PROFILE,
  SEED_OPPORTUNITIES,
} from '../engine/seedOpportunities.js';
import {
  analyzeTextLocal,
  assessTrustLocal,
  evaluateMatchLocal,
  isExpired,
  matchesDepartment,
} from '../engine/localIntelligence.js';

const STORAGE_OPPS_KEY = 'gradpath_opportunities_v2';
const STORAGE_PROFILE_KEY = 'gradpath_profile_v2';
const STORAGE_ALERTS_KEY = 'gradpath_alert_settings_v2';
const STORAGE_ALERT_LOGS_KEY = 'gradpath_alert_logs_v2';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

let backendMode = 'checking'; // 'python' | 'preview'

function loadLocalProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILE_KEY);
    return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : { ...DEFAULT_PROFILE };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

function saveLocalProfile(profile) {
  localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

function loadLocalOpportunities() {
  try {
    const raw = localStorage.getItem(STORAGE_OPPS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback to seed
  }
  const seeded = SEED_OPPORTUNITIES.map((item) => ({
    ...item,
    trust: assessTrustLocal(item.apply_url, item.summary),
    is_expired: isExpired(item.deadline),
  }));
  localStorage.setItem(STORAGE_OPPS_KEY, JSON.stringify(seeded));
  return seeded;
}

function saveLocalOpportunities(list) {
  localStorage.setItem(STORAGE_OPPS_KEY, JSON.stringify(list));
}

function loadLocalAlerts() {
  try {
    const raw = localStorage.getItem(STORAGE_ALERTS_KEY);
    return raw ? { ...DEFAULT_ALERT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_ALERT_SETTINGS };
  } catch {
    return { ...DEFAULT_ALERT_SETTINGS };
  }
}

function loadLocalAlertLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_ALERT_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function apiFetch(path, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackendHealth() {
  try {
    const data = await apiFetch('/api/health', {}, 4000);
    if (data?.status === 'ok') {
      backendMode = 'python';
      return {
        mode: 'python',
        geminiEnabled: Boolean(data.gemini_enabled),
        smtpConfigured: Boolean(data.smtp_configured),
        telegramConfigured: Boolean(data.telegram_configured),
        worldwideSourcesCount: data.worldwide_sources_count || 7,
        lastSyncAt: data.last_sync_at || null,
      };
    }
  } catch {
    // fallback
  }
  backendMode = 'preview';
  return {
    mode: 'preview',
    geminiEnabled: false,
    smtpConfigured: false,
    telegramConfigured: false,
    worldwideSourcesCount: 0,
    lastSyncAt: null,
  };
}

export async function fetchProfile() {
  if (backendMode === 'python') {
    try {
      return await apiFetch('/api/profile');
    } catch {
      backendMode = 'preview';
    }
  }
  return loadLocalProfile();
}

export async function saveProfile(profile) {
  if (backendMode === 'python') {
    try {
      return await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
    } catch {
      backendMode = 'preview';
    }
  }
  return saveLocalProfile(profile);
}

export async function fetchOpportunities(filters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '' && val !== 'all') {
      params.set(key, String(val));
    }
  });

  if (backendMode === 'python') {
    try {
      return await apiFetch(`/api/opportunities?${params.toString()}`);
    } catch {
      backendMode = 'preview';
    }
  }

  const profile = loadLocalProfile();
  const effectiveProfile =
    filters.department && filters.department !== 'all' && filters.department !== 'All Departments'
      ? { ...profile, department: filters.department }
      : profile;

  let items = loadLocalOpportunities().map((item) => {
    const match = evaluateMatchLocal(item, effectiveProfile);
    return {
      ...item,
      trust: item.trust || assessTrustLocal(item.apply_url, item.summary),
      is_expired: isExpired(item.deadline),
      ...match,
    };
  });

  if (filters.category && filters.category !== 'all') {
    items = items.filter((i) => i.category === filters.category);
  }
  if (filters.department && filters.department !== 'all' && filters.department !== 'All Departments') {
    items = items.filter((i) => matchesDepartment(i.departments, filters.department));
  }
  if (filters.region && filters.region !== 'all') {
    items = items.filter((i) => i.region_scope === filters.region);
  }
  if (filters.sw_state && filters.sw_state !== 'all') {
    items = items.filter((i) => (i.nigeria_state || '').toLowerCase() === filters.sw_state.toLowerCase());
  }
  if (filters.tracker === 'tracked') {
    items = items.filter((i) => i.tracker_status && i.tracker_status !== 'none');
  }
  if (filters.q?.trim()) {
    const terms = filters.q.toLowerCase().trim().split(/\s+/).filter((t) => t.length > 1);
    items = items.filter((i) => {
      const hay = [
        i.title,
        i.organization,
        i.country,
        i.location,
        i.nigeria_state || '',
        i.funding_type,
        i.summary,
        ...(i.departments || []),
        ...(i.requirements || []),
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  if (filters.sort === 'deadline') {
    items.sort((a, b) => (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31'));
  } else if (filters.sort === 'newest') {
    items.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  } else {
    items.sort((a, b) => (b.match_score || 0) - (a.match_score || 0));
  }

  return items;
}

export async function updateTracker(id, trackerStatus) {
  if (backendMode === 'python') {
    try {
      return await apiFetch(`/api/opportunities/${encodeURIComponent(id)}/tracker`, {
        method: 'PATCH',
        body: JSON.stringify({ tracker_status: trackerStatus }),
      });
    } catch {
      backendMode = 'preview';
    }
  }

  const list = loadLocalOpportunities();
  const updated = list.map((item) => (item.id === id ? { ...item, tracker_status: trackerStatus } : item));
  saveLocalOpportunities(updated);
  const found = updated.find((i) => i.id === id);
  return found ? { ...found, ...evaluateMatchLocal(found, loadLocalProfile()) } : null;
}

export async function analyzeOpportunity({ url, raw_text, save_to_hub = true }) {
  if (backendMode === 'python') {
    try {
      return await apiFetch('/api/analyze', {
        method: 'POST',
        body: JSON.stringify({ url, raw_text, save_to_hub }),
      });
    } catch {
      backendMode = 'preview';
    }
  }

  const result = analyzeTextLocal(url, raw_text, loadLocalProfile());
  if (save_to_hub) {
    const list = loadLocalOpportunities();
    list.unshift(result.opportunity);
    saveLocalOpportunities(list);
  }
  return result;
}

export async function syncLiveFeeds() {
  if (backendMode === 'python') {
    return await apiFetch('/api/sync', { method: 'POST' }, 30000);
  }
  return {
    added_count: 0,
    skipped_duplicates: 0,
    sources_checked: [],
    errors: ['Start the Python FastAPI server on port 8000 to sync live worldwide feeds.'],
  };
}

export async function fetchAlertSettings() {
  if (backendMode === 'python') {
    try {
      return await apiFetch('/api/alerts/settings');
    } catch {
      backendMode = 'preview';
    }
  }
  return loadLocalAlerts();
}

export async function saveAlertSettings(settings) {
  if (backendMode === 'python') {
    try {
      return await apiFetch('/api/alerts/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
    } catch {
      backendMode = 'preview';
    }
  }
  localStorage.setItem(STORAGE_ALERTS_KEY, JSON.stringify(settings));
  return settings;
}

export async function fetchAlertLogs() {
  if (backendMode === 'python') {
    try {
      return await apiFetch('/api/alerts/logs');
    } catch {
      backendMode = 'preview';
    }
  }
  return loadLocalAlertLogs();
}

export async function sendAlertDispatch({ channel = 'both', mode = 'digest' }) {
  if (backendMode === 'python') {
    return await apiFetch('/api/alerts/send', {
      method: 'POST',
      body: JSON.stringify({ channel, mode }),
    });
  }

  const settings = loadLocalAlerts();
  const profile = loadLocalProfile();
  const now = new Date().toISOString();
  const channels = channel === 'both' ? ['email', 'telegram'] : [channel];
  const logs = channels.map((ch) => ({
    id: `local-${Date.now()}-${ch}`,
    channel: ch,
    recipient: ch === 'email' ? settings.email_address || '(missing email)' : settings.telegram_chat_id || '(missing chat ID)',
    subject: `GradPath ${profile.department} ${mode === 'test' ? 'Test Alert' : 'Opportunity Digest'}`,
    status: 'simulated',
    detail: 'Preview generated locally. Connect to the Python FastAPI backend for live SMTP email & Telegram Bot API delivery.',
    preview_text: `Department: ${profile.department}\nAlert preview ready for ${ch}.`,
    opportunities_count: 5,
    created_at: now,
  }));
  const existing = loadLocalAlertLogs();
  localStorage.setItem(STORAGE_ALERT_LOGS_KEY, JSON.stringify([...logs, ...existing].slice(0, 20)));
  return { logs, smtp_configured: false, telegram_configured: false };
}
