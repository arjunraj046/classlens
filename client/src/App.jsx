import { Routes, Route } from 'react-router';
import { AppProvider, useApp } from './AppContext.jsx';
import { AssessmentJobProvider } from './AssessmentJob.jsx';
import Layout from './components/Layout.jsx';
import PasswordScreen from './components/PasswordScreen.jsx';
import UploadPage from './pages/UploadPage.jsx';
import AssessmentPage from './pages/AssessmentPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import LogsPage from './pages/LogsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

// The app always starts at the password screen; the server requires a password.
export default function App() {
  return (
    <AppProvider>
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
