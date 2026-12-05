/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { AccessibilityBar } from './components/AccessibilityBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { VoiceControlsBar } from './components/VoiceControlsBar';
import { AppProvider } from './context/AppContext';
import { AccountPage } from './pages/AccountPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ApplyPage } from './pages/ApplyPage';
import { LandingPage } from './pages/LandingPage';
import { LibraryPage } from './pages/LibraryPage';
import { LoginPage } from './pages/LoginPage';
import { QuizPage } from './pages/QuizPage';
import { ResultsPage } from './pages/ResultsPage';
import { SchemeDetailPage } from './pages/SchemeDetailPage';
import { SignupPage } from './pages/SignupPage';

function AutostartRedirector() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (searchParams.get('autostart') === '1') {
      navigate('/quiz', { replace: true });
    }
  }, [searchParams, navigate]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <AutostartRedirector />
          <div className="min-h-screen flex flex-col bg-[#F6F7F2] text-[#26332E]">
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#123B32] focus:text-white focus:font-semibold focus:shadow-lg"
            >
              Skip to main content
            </a>
            <Header />
            <AccessibilityBar />
            <VoiceControlsBar />
            <div id="main-content" className="flex-1 min-w-0">
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/quiz" element={<QuizPage />} />
                <Route path="/results/:profileId" element={<ResultsPage />} />
                <Route path="/apply/:profileId" element={<ApplyPage />} />
                <Route path="/schemes" element={<LibraryPage />} />
                <Route path="/schemes/:schemeId" element={<SchemeDetailPage />} />
                <Route path="/dashboard" element={<AccountPage />} />
                <Route path="/admin" element={<AdminDashboardPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
            <Footer />
          </div>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
