/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { CRM } from './components/CRM';
import { Attendance } from './components/Attendance';
import { AICoach } from './components/AICoach';
import { Settings } from './components/Settings';
import { ToastProvider } from './components/Toast';
import { ViewState } from './types';

export default function App() {
  const [currentView, setCurrentView] = useState<ViewState>('dashboard');

  return (
    <ToastProvider>
      <Layout currentView={currentView} onViewChange={setCurrentView}>
        {currentView === 'dashboard' && <Dashboard onNavigate={setCurrentView} />}
        {currentView === 'crm' && <CRM />}
        {currentView === 'attendance' && <Attendance />}
        {currentView === 'ai-coach' && <AICoach />}
        {currentView === 'settings' && <Settings />}
      </Layout>
    </ToastProvider>
  );
}
