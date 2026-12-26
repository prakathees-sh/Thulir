import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  getRoleNavigation,
} from './config/navigation.js';
import { CardSkeleton } from './components/ui/Skeleton.jsx';
import OperationsLayout from './layouts/OperationsLayout.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import HomePage from './pages/HomePage.jsx';
import EntranceSplash from './components/common/EntranceSplash.jsx';
import { getSelectedNatureBackground } from './config/natureBackgrounds.js';
import { checkApiHealth, fetchCurrentUser, logoutUser } from './services/api.js';
import { useTranslation } from 'react-i18next';
import { markEntranceSeen, readEntranceSeen, shouldShowEntrance } from './services/entranceGate.js';

// Route and role views are split so public visitors do not download staff tools,
// Leaflet forms, or analytics until those screens are opened.
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const MyReportsPage = lazy(() => import('./pages/MyReportsPage.jsx'));
const CitizenDashboardPage = lazy(() => import('./pages/CitizenDashboardPage.jsx'));
const PlaceholderPage = lazy(() => import('./pages/PlaceholderPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const ReportDetailsPage = lazy(() => import('./pages/ReportDetailsPage.jsx'));
const ReportWastePage = lazy(() => import('./pages/ReportWastePage.jsx'));
const StaffWorkspacePage = lazy(() => import('./pages/StaffWorkspacePage.jsx'));
const DropOffSitesPage = lazy(() => import('./pages/DropOffSitesPage.jsx'));
const AdminAuthPage = lazy(() => import('./pages/AdminAuthPage.jsx'));
const RewardsPage = lazy(() => import('./pages/RewardsPage.jsx'));
const CompanionAccessPage = lazy(() => import('./pages/CompanionAccessPage.jsx'));

const getDefaultOpsNavId = (role) =>
  role === 'admin' ? 'admin-overview' : role === 'organization' ? 'organization-requests' : 'collector-overview';

const parseHashRoute = () => {
  const hash = (window.location.hash || '').replace(/^#\/?/, '').trim();
  if (!hash || hash === 'home') {
    return { page: 'home', reportId: null };
  }
  const reportMatch = hash.match(/^reports\/(\d+)$/);
  if (reportMatch) {
    return { page: 'report-details', reportId: Number.parseInt(reportMatch[1], 10) };
  }
  if (['report', 'my-reports', 'rewards', 'companion', 'facilities', 'login', 'register', 'admin'].includes(hash)) {
    return { page: hash, reportId: null };
  }
  return { page: 'home', reportId: null };
};

const buildHashForRoute = (page, reportId = null) => {
  if (page === 'report-details' && reportId) {
    return `#/reports/${reportId}`;
  }
  if (page === 'home') {
    return '#/';
  }
  return `#/${page}`;
};

export default function App() {
  const { t, i18n } = useTranslation();
  const [natureBackgroundForLoad] = useState(getSelectedNatureBackground);
  void natureBackgroundForLoad;
  const initialRoute = parseHashRoute();

  const [user, setUser] = useState(() => {
    try { return JSON.parse(window.localStorage.getItem('thulir-demo-session') || 'null'); } catch { return null; }
  });
  const [authResolved, setAuthResolved] = useState(false);
  const [entranceSeen, setEntranceSeen] = useState(() => readEntranceSeen());
  const [viewMode, setViewMode] = useState('public'); // 'public' | 'operations'
  const [publicPage, setPublicPage] = useState(initialRoute.page);
  const [selectedReportId, setSelectedReportId] = useState(initialRoute.reportId);
  const [selectedAdminReportId, setSelectedAdminReportId] = useState(null);
  const [selectedCollectorTaskId, setSelectedCollectorTaskId] = useState(null);
  const [opsNavId, setOpsNavId] = useState('collector-overview');
  const [serviceStatus, setServiceStatus] = useState('checking');

  useEffect(() => {
    document.title = `${t('appName', 'Thulir')} — ${t('tagline', 'Report. Resolve. Renew.')}`;
  }, [i18n.language, t]);

  const healthAbortRef = useRef(null);
  const authAbortRef = useRef(null);

  const navigatePublic = useCallback((page, reportId = null) => {
    if (user?.isDemo) { page = 'home'; reportId = null; }
    setViewMode('public');
    setPublicPage(page);
    setSelectedReportId(reportId);
    const nextHash = buildHashForRoute(page, reportId);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [user]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashRoute();
      const demo = (() => { try { return JSON.parse(window.localStorage.getItem('thulir-demo-session') || 'null'); } catch { return null; } })();
      setPublicPage(demo?.isDemo ? 'home' : next.page);
      setSelectedReportId(demo?.isDemo ? null : next.reportId);
      setViewMode('public');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const runHealthCheck = useCallback(async () => {
    if (user?.isDemo || window.localStorage.getItem('thulir-demo-session')) { setServiceStatus('offline'); return; }
    if (healthAbortRef.current) {
      healthAbortRef.current.abort();
    }

    const controller = new AbortController();
    healthAbortRef.current = controller;

    try {
      const result = await checkApiHealth(controller.signal);
      setServiceStatus(result.status === 'ok' ? 'connected' : 'offline');
    } catch (error) {
      if (error.name === 'AbortError') return;
      setServiceStatus('offline');
    }
  }, [user]);

  const restoreSession = useCallback(async () => {
    try {
      const demoUser = JSON.parse(window.localStorage.getItem('thulir-demo-session') || 'null');
      if (demoUser?.isDemo) {
        setUser(demoUser);
        setOpsNavId(getDefaultOpsNavId(demoUser.role));
        setViewMode(demoUser.role === 'admin' ? 'operations' : 'public');
        setPublicPage('home');
        setAuthResolved(true);
        return;
      }
    } catch { window.localStorage.removeItem('thulir-demo-session'); }
    if (authAbortRef.current) {
      authAbortRef.current.abort();
    }

    const controller = new AbortController();
    authAbortRef.current = controller;

    try {
      const data = await fetchCurrentUser(controller.signal);
      if (window.localStorage.getItem('thulir-demo-session')) return;
      if (data?.user) {
        setUser(data.user);
        setOpsNavId(getDefaultOpsNavId(data.user.role));
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
      setUser(null);
    } finally {
      if (!controller.signal.aborted) setAuthResolved(true);
    }
  }, []);

  useEffect(() => {
    runHealthCheck();
    restoreSession();
    return () => {
      healthAbortRef.current?.abort();
      authAbortRef.current?.abort();
    };
  }, [runHealthCheck, restoreSession]);

  useEffect(() => {
    if (authResolved && publicPage === 'admin' && user?.role === 'admin') {
      setOpsNavId('admin-overview');
      setViewMode('operations');
    }
  }, [authResolved, publicPage, user]);

  const handleAuthSuccess = (authenticatedUser) => {
    setUser(authenticatedUser);
    if (authenticatedUser.role === 'admin' || authenticatedUser.role === 'collector') {
      setOpsNavId(getDefaultOpsNavId(authenticatedUser.role));
      setViewMode('operations');
    } else {
      navigatePublic('home');
    }
  };

  const handleAdminAuthSuccess = (authenticatedUser) => {
    setUser(authenticatedUser);
    setOpsNavId('admin-overview');
    setViewMode('operations');
  };

  const handleSignOut = async () => {
    const wasDemo = user?.isDemo;
    if (wasDemo) window.localStorage.removeItem('thulir-demo-session');
    try {
      if (!wasDemo) await logoutUser();
    } catch {
      // Clear local session state even if network call fails
    } finally {
      setUser(null);
      navigatePublic('home');
    }
  };

  const handleOpenWorkspace = () => {
    if (user && ['admin', 'collector', 'organization'].includes(user.role)) {
      setOpsNavId(getDefaultOpsNavId(user.role));
      setViewMode('operations');
    } else {
      navigatePublic('login');
    }
  };

  if (viewMode === 'operations' && user && ['admin', 'collector', 'organization'].includes(user.role)) {
    const navItems = getRoleNavigation(user.role);
    const workspaceTitle = user.role === 'admin' ? 'Admin Workspace' : user.role === 'organization' ? 'Organization Workspace' : 'Collector Workspace';
    const activeOpsItem = navItems.find((item) => item.id === opsNavId) || navItems[0];

    return (
      <OperationsLayout
        navItems={navItems}
        workspaceTitle={workspaceTitle}
        activeItem={activeOpsItem}
        user={user}
        onSelectNav={(id) => {
          setSelectedAdminReportId(null);
          setSelectedCollectorTaskId(null);
          setOpsNavId(id);
        }}
        onBackToPublic={() => {
          setSelectedAdminReportId(null);
          setSelectedCollectorTaskId(null);
          navigatePublic('home');
        }}
        onSignOut={() => {
          setSelectedAdminReportId(null);
          setSelectedCollectorTaskId(null);
          handleSignOut();
        }}
        serviceStatus={serviceStatus}
        demoMode={Boolean(user.isDemo)}
      >
        <Suspense fallback={<section className="space-y-5" aria-busy="true"><CardSkeleton count={4} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" /><CardSkeleton count={2} className="grid grid-cols-1 gap-5 lg:grid-cols-2" /></section>}>
        <StaffWorkspacePage
          activeItem={activeOpsItem}
          user={user}
          demoMode={Boolean(user.isDemo)}
          onSignOut={handleSignOut}
          onSelectNav={(id) => {
            setSelectedAdminReportId(null);
            setSelectedCollectorTaskId(null);
            setOpsNavId(id);
          }}
          selectedAdminReportId={selectedAdminReportId}
          onOpenAdminReport={(id) => setSelectedAdminReportId(id)}
          onCloseAdminReport={() => setSelectedAdminReportId(null)}
          selectedCollectorTaskId={selectedCollectorTaskId}
          onOpenCollectorTask={(id) => setSelectedCollectorTaskId(id)}
          onCloseCollectorTask={() => setSelectedCollectorTaskId(null)}
        />
        </Suspense>
      </OperationsLayout>
    );
  }

  if (shouldShowEntrance({ authResolved, user, page: publicPage, seen: entranceSeen })) {
    return <EntranceSplash onEnter={() => {
      markEntranceSeen();
      setEntranceSeen(true);
    }} />;
  }

  const renderPublicContent = () => {
    if (publicPage === 'admin') {
      if (user && user.role === 'admin') {
        return null;
      }
      if (user) return <div className="mx-auto max-w-xl px-6 py-20 text-center"><h1 className="font-display text-3xl font-semibold">Admin access required</h1><p className="mt-3 text-charcoal-500">Sign out of this account to continue to the Admin Portal.</p><button className="mt-6 rounded-xl bg-marudham-forest px-5 py-3 text-white" onClick={handleSignOut}>Sign out</button></div>;
      return <AdminAuthPage onSuccess={handleAdminAuthSuccess} onBackHome={() => navigatePublic('home')} />;
    }
    if (publicPage === 'login') {
      return (
        <LoginPage
          onSuccess={handleAuthSuccess}
          onGoToRegister={() => navigatePublic('register')}
          onBackHome={() => navigatePublic('home')}
        />
      );
    }

    if (publicPage === 'register') {
      return (
        <RegisterPage
          onSuccess={handleAuthSuccess}
          onGoToLogin={() => navigatePublic('login')}
          onBackHome={() => navigatePublic('home')}
        />
      );
    }

    if (publicPage === 'report') {
      return (
        <ReportWastePage
          user={user}
          onGoToLogin={() => navigatePublic('login')}
          onViewReport={(id) => navigatePublic('report-details', id)}
          onGoToMyReports={() => navigatePublic('my-reports')}
        />
      );
    }

    if (publicPage === 'my-reports') {
      return (
        <MyReportsPage
          user={user}
          onGoToLogin={() => navigatePublic('login')}
          onGoToReportWaste={() => navigatePublic('report')}
          onViewReport={(id) => navigatePublic('report-details', id)}
        />
      );
    }

    if (publicPage === 'rewards') {
      if (user?.role !== 'citizen') return <LoginPage onSuccess={handleAuthSuccess} onGoToRegister={() => navigatePublic('register')} onBackHome={() => navigatePublic('home')} />;
      return <RewardsPage user={user} onSelectNav={(id) => navigatePublic(id)} />;
    }

    if (publicPage === 'companion') return <CompanionAccessPage user={user} onBackHome={() => navigatePublic('home')} />;

    if (publicPage === 'report-details' && selectedReportId) {
      return (
        <ReportDetailsPage
          reportId={selectedReportId}
          user={user}
          onGoToLogin={() => navigatePublic('login')}
          onBackToMyReports={() => navigatePublic('my-reports')}
        />
      );
    }

    if (publicPage === 'facilities') {
      return (
        <Suspense
          fallback={
            <section className="mx-auto max-w-6xl px-6 py-12 sm:px-8">
              <CardSkeleton count={3} className="grid grid-cols-1 gap-5 md:grid-cols-3" />
            </section>
          }
        >
          <DropOffSitesPage />
        </Suspense>
      );
    }

    if (publicPage === 'home') {
      if (user?.role === 'citizen') return <Suspense fallback={<section className="mx-auto max-w-7xl px-4 py-8"><CardSkeleton count={5} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" /></section>}><CitizenDashboardPage user={user} demoMode={Boolean(user.isDemo)} onSelectNav={(id) => navigatePublic(id)} onViewReport={(id) => navigatePublic('report-details', id)} /></Suspense>;
      return <HomePage onSelectNav={(id) => navigatePublic(id)} />;
    }

    const activeCitizenItem =
      CITIZEN_NAV_ITEMS.find((item) => item.id === publicPage) || CITIZEN_NAV_ITEMS[0];

    return (
      <PlaceholderPage
        title={activeCitizenItem.label}
        description={activeCitizenItem.description}
        onBack={() => navigatePublic('home')}
      />
    );
  };

  return (
    <PublicLayout
      activeId={publicPage === 'report-details' ? 'my-reports' : publicPage}
      onSelectNav={(id) => navigatePublic(id)}
      user={user}
      onOpenLogin={() => navigatePublic('login')}
      onOpenRegister={() => navigatePublic('register')}
      onOpenWorkspace={handleOpenWorkspace}
      onSignOut={handleSignOut}
      serviceStatus={serviceStatus}
      demoMode={Boolean(user?.isDemo)}
    >
      <Suspense fallback={<section className="mx-auto min-h-[50vh] max-w-6xl px-6 py-12 sm:px-8" aria-busy="true"><CardSkeleton count={3} className="grid grid-cols-1 gap-5 md:grid-cols-3" /></section>}>
        {renderPublicContent()}
      </Suspense>
    </PublicLayout>
  );
}
