import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookmarkCheck,
  Briefcase,
  Building2,
  FileSearch,
  Globe2,
  GraduationCap,
  Laptop,
  Menu,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react';
import {
  analyzeOpportunity,
  checkBackendHealth,
  fetchAlertLogs,
  fetchAlertSettings,
  fetchOpportunities,
  fetchProfile,
  saveAlertSettings,
  saveProfile,
  sendAlertDispatch,
  syncLiveFeeds,
  updateTracker,
} from './api/client.js';
import {
  DEFAULT_ALERT_SETTINGS,
  DEFAULT_PROFILE,
  DEPARTMENTS,
  SOUTH_WEST_STATES,
} from './engine/seedOpportunities.js';
import OpportunityCard from './components/OpportunityCard.jsx';
import OpportunityDetailModal from './components/OpportunityDetailModal.jsx';
import AnalyzerModal from './components/AnalyzerModal.jsx';
import ProfileModal from './components/ProfileModal.jsx';
import AlertsModal from './components/AlertsModal.jsx';

const CATEGORY_TABS = [
  { id: 'all', label: 'All Listings', icon: Globe2 },
  { id: 'masters_scholarship', label: "Master's Scholarships", icon: GraduationCap },
  { id: 'graduate_trainee', label: 'Graduate Trainee', icon: Briefcase },
  { id: 'internship', label: 'Internships & SIWES', icon: Laptop },
  { id: 'nysc_ppa', label: 'NYSC PPA (South West)', icon: Building2 },
];

const REGION_OPTIONS = [
  { id: 'all', label: 'Nigeria & Abroad' },
  { id: 'nigeria', label: 'Inside Nigeria' },
  { id: 'international', label: 'Outside Nigeria' },
  { id: 'remote', label: 'Global Remote' },
];

export default function App() {
  const [backendInfo, setBackendInfo] = useState({
    mode: 'checking',
    geminiEnabled: false,
    smtpConfigured: false,
    telegramConfigured: false,
  });
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [alertSettings, setAlertSettings] = useState(DEFAULT_ALERT_SETTINGS);
  const [alertLogs, setAlertLogs] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  // Filters
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [category, setCategory] = useState('all');
  const [region, setRegion] = useState('all');
  const [swState, setSwState] = useState('all');
  const [trackerOnly, setTrackerOnly] = useState(false);
  const [sortBy, setSortBy] = useState('match');

  // Modals & Mobile Menu Drawer
  const [selectedOpp, setSelectedOpp] = useState(null);
  const [analyzerOpen, setAnalyzerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const drawerRef = useRef(null);
  const drawerTitleId = useId();

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (mobileMenuOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileMenuOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileMenuOpen]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      setMobileMenuOpen(false);
    };
    dialog.addEventListener('close', handleClose);

    let cleanupFallback = () => {};
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      const onDown = (e) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e) => {
        if (pressedOutside && isOutside(e)) dialog.close();
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback();
    };
  }, []);

  const runFromDrawer = (fn) => {
    setMobileMenuOpen(false);
    fn();
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchOpportunities({
        q: query,
        department,
        category,
        region,
        sw_state: swState,
        tracker: trackerOnly ? 'tracked' : 'all',
        sort: sortBy,
      });
      setOpportunities(list);
    } finally {
      setLoading(false);
    }
  }, [query, department, category, region, swState, trackerOnly, sortBy]);

  useEffect(() => {
    let active = true;
    (async () => {
      const health = await checkBackendHealth();
      if (!active) return;
      setBackendInfo(health);
      const [prof, settings, logs] = await Promise.all([
        fetchProfile(),
        fetchAlertSettings(),
        fetchAlertLogs(),
      ]);
      if (!active) return;
      setProfile(prof);
      setDepartment(prof.department || 'Computer Science');
      setAlertSettings(settings);
      setAlertLogs(logs);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (backendInfo.mode !== 'checking') {
      loadData();
    }
  }, [loadData, backendInfo.mode]);

  const counts = useMemo(() => {
    return {
      total: opportunities.length,
      scholarships: opportunities.filter((o) => o.category === 'masters_scholarship').length,
      nyscPpa: opportunities.filter((o) => o.category === 'nysc_ppa').length,
      tracked: opportunities.filter((o) => o.tracker_status && o.tracker_status !== 'none').length,
    };
  }, [opportunities]);

  const handleDepartmentChange = async (nextDept) => {
    setDepartment(nextDept);
    if (nextDept !== 'All Departments') {
      const updated = await saveProfile({ ...profile, department: nextDept });
      setProfile(updated);
    }
  };

  const handleSaveProfile = async (nextProfile) => {
    const saved = await saveProfile(nextProfile);
    setProfile(saved);
    setDepartment(saved.department);
    setStatusNotice(`Profile updated for ${saved.department}.`);
    await loadData();
  };

  const handleSaveAlertSettings = async (nextSettings) => {
    const saved = await saveAlertSettings(nextSettings);
    setAlertSettings(saved);
    return saved;
  };

  const handleSendAlert = async (payload) => {
    const res = await sendAlertDispatch(payload);
    const logs = await fetchAlertLogs();
    setAlertLogs(logs);
    return res;
  };

  const handleQuickSave = async (opp) => {
    const nextStatus = opp.tracker_status && opp.tracker_status !== 'none' ? 'none' : 'saved';
    const updated = await updateTracker(opp.id, nextStatus);
    if (updated) {
      setOpportunities((prev) => prev.map((item) => (item.id === opp.id ? updated : item)));
      if (selectedOpp?.id === opp.id) setSelectedOpp(updated);
    }
  };

  const handleUpdateTracker = async (oppId, trackerStatus) => {
    const updated = await updateTracker(oppId, trackerStatus);
    if (updated) {
      setOpportunities((prev) => prev.map((item) => (item.id === oppId ? updated : item)));
      setSelectedOpp(updated);
      setStatusNotice(`Updated status to "${trackerStatus}".`);
    }
  };

  const handleAnalyze = async (payload) => {
    const res = await analyzeOpportunity(payload);
    if (payload.save_to_hub) {
      await loadData();
      setStatusNotice(`Added "${res.opportunity.title}" to the directory.`);
    }
    return res;
  };

  const handleSync = async () => {
    setSyncing(true);
    setStatusNotice('');
    try {
      const res = await syncLiveFeeds();
      if (res.errors?.length && res.added_count === 0) {
        setStatusNotice(res.errors[0]);
      } else {
        setStatusNotice(
          `Checked ${res.sources_checked.length} sources: ${res.added_count} new openings added (${res.skipped_duplicates} already listed).`
        );
        await loadData();
      }
    } finally {
      setSyncing(false);
    }
  };

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setRegion('all');
    setSwState('all');
    setTrackerOnly(false);
    setSortBy('match');
  };

  const showSouthWestStates = category === 'nysc_ppa' || region === 'nigeria';
  const activeAlertsCount =
    (alertSettings.email_enabled && alertSettings.email_address ? 1 : 0) +
    (alertSettings.telegram_enabled && alertSettings.telegram_chat_id ? 1 : 0);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="container header-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              GP
            </span>
            <div>
              <p className="brand-name">GradPath Nigeria</p>
              <p className="brand-sub">Scholarships, Graduate Schemes, Internships &amp; South West NYSC PPA</p>
            </div>
          </div>

          <nav className="header-actions" aria-label="Primary">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setAlertsOpen(true)}
            >
              <Bell size={15} aria-hidden="true" />
              <span>
                Email &amp; Telegram Alerts{activeAlertsCount > 0 ? ` (${activeAlertsCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setAnalyzerOpen(true)}
            >
              <FileSearch size={15} aria-hidden="true" />
              <span>Check a Link</span>
            </button>

            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setProfileOpen(true)}
            >
              <User size={15} aria-hidden="true" />
              <span>My Profile</span>
            </button>

            <button
              type="button"
              className="btn btn--primary"
              onClick={handleSync}
              disabled={syncing}
            >
              <RefreshCw size={15} className={syncing ? 'spin' : ''} aria-hidden="true" />
              <span>{syncing ? 'Checking Worldwide...' : 'Sync Worldwide'}</span>
            </button>
          </nav>

          <button
            type="button"
            className="mobile-menu-btn"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <dialog
        ref={drawerRef}
        className="mobile-drawer"
        aria-labelledby={drawerTitleId}
        {...{ closedby: 'any' }}
      >
        <div className="mobile-drawer__head">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              GP
            </span>
            <div>
              <h1 id={drawerTitleId} className="mobile-drawer__title">
                GradPath Menu
              </h1>
              <p className="mobile-drawer__sub">
                {backendInfo.mode === 'python'
                  ? `Live • ${backendInfo.worldwideSourcesCount || 7} Worldwide Feeds`
                  : 'Local Preview Mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--bordered"
            aria-label="Close navigation menu"
            onClick={() => drawerRef.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="mobile-drawer__body">
          <div className="drawer-section">
            <label htmlFor="drawer-department-select" className="drawer-label">
              Your Department
            </label>
            <select
              id="drawer-department-select"
              className="drawer-select"
              value={department}
              onChange={(e) => handleDepartmentChange(e.target.value)}
            >
              <option value="All Departments">All Departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="drawer-section">
            <p className="drawer-label">Quick Navigation</p>
            <div className="drawer-list">
              <button
                type="button"
                className="drawer-item drawer-item--accent"
                onClick={() =>
                  runFromDrawer(() => {
                    setTrackerOnly(false);
                    setCategory('masters_scholarship');
                    setSwState('all');
                  })
                }
              >
                <GraduationCap size={17} aria-hidden="true" />
                <span>Scholarships for {department === 'All Departments' ? 'All Fields' : department}</span>
              </button>

              <button
                type="button"
                className="drawer-item"
                onClick={() =>
                  runFromDrawer(() => {
                    setTrackerOnly(false);
                    setCategory('nysc_ppa');
                    setRegion('nigeria');
                  })
                }
              >
                <Building2 size={17} aria-hidden="true" />
                <span>South West NYSC PPA</span>
              </button>

              <button
                type="button"
                className="drawer-item"
                onClick={() => runFromDrawer(() => setTrackerOnly(true))}
              >
                <BookmarkCheck size={17} aria-hidden="true" />
                <span>Saved Tracker ({counts.tracked})</span>
              </button>
            </div>
          </div>

          <div className="drawer-section">
            <p className="drawer-label">Tools &amp; Alerts</p>
            <div className="drawer-list">
              <button
                type="button"
                className="drawer-item"
                onClick={() => runFromDrawer(() => setAlertsOpen(true))}
              >
                <Bell size={17} aria-hidden="true" />
                <span>
                  Email &amp; Telegram Alerts{activeAlertsCount > 0 ? ` (${activeAlertsCount})` : ''}
                </span>
              </button>

              <button
                type="button"
                className="drawer-item"
                onClick={() => runFromDrawer(() => setAnalyzerOpen(true))}
              >
                <FileSearch size={17} aria-hidden="true" />
                <span>Check &amp; Add a Link</span>
              </button>

              <button
                type="button"
                className="drawer-item"
                onClick={() => runFromDrawer(() => setProfileOpen(true))}
              >
                <User size={17} aria-hidden="true" />
                <span>My Academic Profile</span>
              </button>

              <button
                type="button"
                className="drawer-item"
                disabled={syncing}
                onClick={() => runFromDrawer(handleSync)}
              >
                <RefreshCw size={17} className={syncing ? 'spin' : ''} aria-hidden="true" />
                <span>{syncing ? 'Checking Worldwide...' : 'Sync Worldwide Feeds'}</span>
              </button>
            </div>
          </div>

          <dl className="drawer-stats">
            <div>
              <dt>Showing</dt>
              <dd>{counts.total}</dd>
            </div>
            <div>
              <dt>Scholarships</dt>
              <dd>{counts.scholarships}</dd>
            </div>
            <div>
              <dt>SW NYSC PPA</dt>
              <dd>{counts.nyscPpa}</dd>
            </div>
            <div>
              <dt>Saved</dt>
              <dd>{counts.tracked}</dd>
            </div>
          </dl>
        </div>
      </dialog>

      <main id="main-content" tabIndex={-1} className="container main-content">
        <div className="mobile-dept-bar">
          <div className="mobile-dept-bar__info">
            <span className="mobile-dept-bar__label">Department</span>
            <strong>{department}</strong>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setMobileMenuOpen(true)}
          >
            Menu &amp; Filters
          </button>
        </div>

        <section className="intro-strip">
          <div className="intro-head">
            <div>
              <h1 id="main-heading" tabIndex={-1} className="page-title">
                Opportunities Directory — Nigeria &amp; Abroad
              </h1>
              <p className="page-subtitle">
                Choose your academic department below to find verified Master&apos;s scholarships,
                graduate trainee openings, SIWES internships, and South West Nigeria NYSC PPA placements.
              </p>
            </div>
            <span className={`server-pill server-pill--${backendInfo.mode === 'python' ? 'live' : 'local'}`}>
              {backendInfo.mode === 'python'
                ? `Live • ${backendInfo.worldwideSourcesCount || 7} Worldwide Feeds`
                : 'Local Preview Mode'}
            </span>
          </div>

          <div className="department-bar">
            <div className="department-bar__picker">
              <label htmlFor="main-department-select">Select Your Department</label>
              <select
                id="main-department-select"
                value={department}
                onChange={(e) => handleDepartmentChange(e.target.value)}
              >
                <option value="All Departments">All Departments</option>
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="department-bar__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  setTrackerOnly(false);
                  setCategory('masters_scholarship');
                  setSwState('all');
                }}
              >
                <GraduationCap size={16} aria-hidden="true" />
                <span>
                  View Scholarships for {department === 'All Departments' ? 'All Fields' : department}
                </span>
              </button>

              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setTrackerOnly(false);
                  setCategory('nysc_ppa');
                  setRegion('nigeria');
                }}
              >
                <Building2 size={16} aria-hidden="true" />
                <span>Browse South West NYSC PPA</span>
              </button>
            </div>
          </div>

          <dl className="summary-row">
            <div>
              <dt>Showing</dt>
              <dd>{counts.total} openings</dd>
            </div>
            <div>
              <dt>Scholarships</dt>
              <dd>{counts.scholarships}</dd>
            </div>
            <div>
              <dt>South West NYSC PPA</dt>
              <dd>{counts.nyscPpa}</dd>
            </div>
            <div>
              <dt>Saved</dt>
              <dd>{counts.tracked}</dd>
            </div>
          </dl>
        </section>

        {statusNotice ? (
          <div className="notice-banner" role="status" aria-live="polite">
            <span>{statusNotice}</span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setStatusNotice('')}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <search className="filter-panel" aria-label="Filter opportunities">
          <div className="category-strip" role="group" aria-label="Opportunity type">
            {CATEGORY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = !trackerOnly && category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`tab-btn ${active ? 'tab-btn--active' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    setTrackerOnly(false);
                    setCategory(tab.id);
                    if (tab.id !== 'nysc_ppa') setSwState('all');
                  }}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              className={`tab-btn ${trackerOnly ? 'tab-btn--active' : ''}`}
              aria-pressed={trackerOnly}
              onClick={() => setTrackerOnly((v) => !v)}
            >
              <BookmarkCheck size={15} aria-hidden="true" />
              <span>Saved ({counts.tracked})</span>
            </button>
          </div>

          {showSouthWestStates ? (
            <div className="sw-state-strip" role="group" aria-label="Filter by South West Nigeria state">
              <span className="sw-state-strip__label">South West States:</span>
              <button
                type="button"
                className={`state-chip ${swState === 'all' ? 'state-chip--active' : ''}`}
                aria-pressed={swState === 'all'}
                onClick={() => setSwState('all')}
              >
                All South West
              </button>
              {SOUTH_WEST_STATES.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`state-chip ${swState === st ? 'state-chip--active' : ''}`}
                  aria-pressed={swState === st}
                  onClick={() => setSwState(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          ) : null}

          <div className="search-controls">
            <div className="search-box">
              <Search size={17} className="search-box__icon" aria-hidden="true" />
              <label htmlFor="opp-search" className="visually-hidden">
                Search listings by keyword, organization, state, or country
              </label>
              <input
                id="opp-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search e.g. 'Ibadan PPA', 'Chevening', 'PTDF', 'Lagos', 'Public Health'..."
              />
            </div>

            <div className="select-group">
              <label htmlFor="region-filter" className="visually-hidden">
                Region
              </label>
              <select
                id="region-filter"
                value={region}
                onChange={(e) => {
                  setRegion(e.target.value);
                  if (e.target.value !== 'nigeria') setSwState('all');
                }}
              >
                {REGION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label htmlFor="sort-filter" className="visually-hidden">
                Sort order
              </label>
              <select
                id="sort-filter"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="match">Sort: Best Fit</option>
                <option value="deadline">Sort: Nearest Deadline</option>
                <option value="newest">Sort: Recently Added</option>
              </select>
            </div>
          </div>
        </search>

        <div className="results-bar" aria-live="polite">
          <p className="results-count">
            Showing <strong>{opportunities.length}</strong>{' '}
            {opportunities.length === 1 ? 'listing' : 'listings'} for{' '}
            <strong>{department}</strong>
            {swState !== 'all' ? ` in ${swState} State` : ''}
          </p>
          {(query || category !== 'all' || region !== 'all' || swState !== 'all' || trackerOnly) && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={resetFilters}>
              Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="empty-state">Loading directory...</div>
        ) : opportunities.length === 0 ? (
          <div className="empty-state">
            <h2>No listings match these filters</h2>
            <p>
              Try switching to All Departments, clearing state/region filters, or pasting a link in
              Check a Link to add an opening.
            </p>
            <div className="empty-actions">
              <button type="button" className="btn btn--ghost" onClick={resetFilters}>
                Clear Filters
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setAnalyzerOpen(true)}
              >
                Check &amp; Add a Link
              </button>
            </div>
          </div>
        ) : (
          <ul className="card-grid" role="list">
            {opportunities.map((opp) => (
              <OpportunityCard
                key={opp.id}
                opportunity={opp}
                onInspect={setSelectedOpp}
                onQuickSave={handleQuickSave}
              />
            ))}
          </ul>
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <p>
            <strong>GradPath Nigeria</strong> — Multi-department directory for Master&apos;s
            Scholarships, Graduate Trainee schemes, Internships &amp; South West Nigeria NYSC PPAs.
            Always submit applications directly on official portals.
          </p>
        </div>
      </footer>

      <OpportunityDetailModal
        opportunity={selectedOpp}
        open={Boolean(selectedOpp)}
        onClose={() => setSelectedOpp(null)}
        onUpdateTracker={handleUpdateTracker}
      />

      <AnalyzerModal
        open={analyzerOpen}
        onClose={() => setAnalyzerOpen(false)}
        onAnalyze={handleAnalyze}
        backendMode={backendInfo.mode}
      />

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        onSave={handleSaveProfile}
      />

      <AlertsModal
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        settings={alertSettings}
        logs={alertLogs}
        department={department}
        smtpConfigured={backendInfo.smtpConfigured}
        telegramConfigured={backendInfo.telegramConfigured}
        onSaveSettings={handleSaveAlertSettings}
        onSendAlert={handleSendAlert}
      />
    </div>
  );
}
