import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Code2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Sun,
  X,
} from 'lucide-react';
import { AuthView } from './components/AuthView';
import { CodingTutorView } from './components/CodingTutorView';
import { DashboardView } from './components/DashboardView';
import { NewSessionView } from './components/NewSessionView';
import { StudyView } from './components/StudyView';
import {
  fetchDashboard,
  fetchSession,
  fetchSessions,
  setAuthToken,
  updateLanguagePreference,
} from './lib/api';
import type {
  DashboardStats,
  LanguageMode,
  LearningSession,
  ThemeMode,
  UserProfile,
} from './types';

type NavPage = 'dashboard' | 'new-session' | 'coding-tutor' | 'study';

interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'error' | 'success';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [language, setLanguage] = useState<LanguageMode>('en');
  const [page, setPage] = useState<NavPage>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardStats | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [sessions, setSessions] = useState<LearningSession[]>([]);
  const [activeSession, setActiveSession] = useState<LearningSession | null>(null);
  const [prefillPrompt, setPrefillPrompt] = useState<{ prompt: string; subject: string } | null>(
    null
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const notify = useCallback((text: string, type: 'info' | 'error' | 'success' = 'info') => {
    const id = Date.now();
    setToast({ id, text, type });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const [dash, sessList] = await Promise.all([fetchDashboard(), fetchSessions()]);
      setDashboard(dash);
      setSessions(sessList);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load workspace data.', 'error');
    } finally {
      setDashboardLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (user) {
      refreshWorkspace();
    }
  }, [user, refreshWorkspace]);

  const handleAuthenticated = (profile: UserProfile) => {
    setUser(profile);
    setLanguage(profile.preferredLanguage);
    setPage('dashboard');
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setDashboard(null);
    setSessions([]);
    setActiveSession(null);
  };

  const handleLanguageSwitch = async (next: LanguageMode) => {
    setLanguage(next);
    if (user) {
      try {
        await updateLanguagePreference(next);
      } catch {
        // Keep local toggle even if network hiccups
      }
    }
  };

  const handleOpenSession = async (sessionId: string) => {
    try {
      const loaded = await fetchSession(sessionId);
      setActiveSession(loaded);
      setPage(loaded.mode === 'coding' ? 'coding-tutor' : 'new-session');
      setMobileNavOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load session.', 'error');
    }
  };

  const handleSessionCreated = (created: LearningSession) => {
    setActiveSession(created);
    setPrefillPrompt(null);
    refreshWorkspace();
  };

  const handleSessionChange = (updated: LearningSession) => {
    setActiveSession(updated);
    if (updated.sessionStatus === 'completed') {
      refreshWorkspace();
    }
  };

  const handleStartNextPractice = (prompt: string, subject: string) => {
    setActiveSession(null);
    setPrefillPrompt({ prompt, subject });
    setPage('new-session');
  };

  if (!user) {
    return (
      <AuthView
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const navItems: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-session', label: 'New Learning Session', icon: PlusCircle },
    { id: 'coding-tutor', label: 'Coding Tutor', icon: Code2 },
    { id: 'study', label: 'Study', icon: BookOpen },
  ];

  const pageTitle = navItems.find((n) => n.id === page)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1021] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0F172A] shrink-0">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <img
            src="/src/assets/images/thinkcode_concept_emblem_1796455914853.jpg"
            alt="ThinkCode AI"
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-md object-cover border border-slate-300 dark:border-slate-700"
          />
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            ThinkCode AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'new-session' && activeSession?.mode === 'coding') {
                    setActiveSession(null);
                  }
                  setPage(item.id);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-violet-600/15 text-violet-700 dark:text-violet-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
              {user.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-base">ThinkCode AI</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-violet-600/15 text-violet-700 dark:text-violet-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0F172A]/80 backdrop-blur-sm flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* English / Hinglish Toggle */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleLanguageSwitch('en')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  language === 'en'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => handleLanguageSwitch('hinglish')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  language === 'hinglish'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Hinglish
              </button>
            </div>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {page === 'dashboard' && (
            <DashboardView
              stats={dashboard}
              loading={dashboardLoading}
              language={language}
              onOpenSession={handleOpenSession}
              onStartNewSession={() => {
                setActiveSession(null);
                setPage('new-session');
              }}
              onStartNextPractice={handleStartNextPractice}
            />
          )}

          {page === 'new-session' && (
            <NewSessionView
              activeSession={activeSession}
              prefillPrompt={prefillPrompt}
              language={language}
              onSessionCreated={handleSessionCreated}
              onSessionChange={handleSessionChange}
              onClearSession={() => {
                setActiveSession(null);
                setPrefillPrompt(null);
              }}
              onStartNextPractice={handleStartNextPractice}
              onNotify={notify}
            />
          )}

          {page === 'coding-tutor' && (
            <CodingTutorView
              activeSession={activeSession}
              language={language}
              onSessionCreated={handleSessionCreated}
              onSessionChange={handleSessionChange}
              onClearSession={() => setActiveSession(null)}
              onStartNextPractice={handleStartNextPractice}
              onNotify={notify}
            />
          )}

          {page === 'study' && (
            <StudyView
              sessions={sessions}
              language={language}
              onStartPractice={handleStartNextPractice}
              onOpenSession={handleOpenSession}
            />
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
              : toast.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                : 'bg-slate-900/95 border-slate-700 text-slate-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
