import { useCallback, useEffect, useState } from 'react';
import { Routes, Route } from 'react-router';
import { Loader2, ServerCrash } from 'lucide-react';
import { fetchConfig } from './api.js';
import { AppProvider, useApp } from './AppContext.jsx';
import { AssessmentJobProvider } from './AssessmentJob.jsx';
import Layout from './components/Layout.jsx';
import PasswordScreen from './components/PasswordScreen.jsx';
import UploadPage from './pages/UploadPage.jsx';
import AssessmentPage from './pages/AssessmentPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import LogsPage from './pages/LogsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  const [config, setConfig] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    fetchConfig()
      .then(setConfig)
      .catch(() => setFailed(true));
  }, []);

  useEffect(load, [load]);

  if (failed) {
    return (
      <CenteredScreen>
        <ServerCrash className="mx-auto h-10 w-10 text-slate-400" />
        <h1 className="mt-4 text-lg font-semibold">ClassLens is unavailable</h1>
        <p className="mt-1 text-slate-600">The server could not be reached.</p>
        <button
          onClick={load}
          className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Try again
        </button>
      </CenteredScreen>
    );
  }

  if (!config) {
    return (
      <CenteredScreen>
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-indigo-600" />
      </CenteredScreen>
    );
  }

  return (
    <AppProvider config={config}>
      {/* Above Shell, so a running assessment survives page changes and locking. */}
      <AssessmentJobProvider>
        <Shell />
      </AssessmentJobProvider>
    </AppProvider>
  );
}

function Shell() {
  const { unlocked } = useApp();

  if (!unlocked) return <PasswordScreen />;

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<UploadPage />} />
        <Route path="/assessment/:id" element={<AssessmentPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}

function CenteredScreen({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 text-center text-slate-900">
      <div>{children}</div>
    </div>
  );
}
