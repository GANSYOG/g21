import React, { useState } from 'react';
import { 
  Home, 
  Users, 
  CalendarCheck, 
  Bot, 
  Settings, 
  Search, 
  Bell, 
  Menu,
  LogOut
} from 'lucide-react';
import { cn } from '../lib/utils';
import { ViewState } from '../types';
import { useToast } from './Toast';

interface LayoutProps {
  children: React.ReactNode;
  currentView: ViewState;
  onViewChange: (view: ViewState) => void;
}

export function Layout({ children, currentView, onViewChange }: LayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { toast } = useToast();

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'crm', label: 'Students (CRM)', icon: Users },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'ai-coach', label: 'AI Coach', icon: Bot },
    { id: 'settings', label: 'Settings', icon: Settings },
  ] as const;

  return (
    <div className="min-h-screen bg-gray-50 flex font-sans">
      {/* Sidebar */}
      <aside 
        className={cn(
          "bg-white border-r border-gray-200 transition-all duration-300 flex flex-col",
          sidebarOpen ? "w-64" : "w-20"
        )}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-100">
          {sidebarOpen && (
            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-emerald-600 to-teal-500">
              YogaOS
            </span>
          )}
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 py-6 px-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            
            return (
              <button
                key={item.id}
                onClick={() => onViewChange(item.id as ViewState)}
                className={cn(
                  "w-full flex items-center px-3 py-2.5 rounded-lg transition-colors group",
                  isActive 
                    ? "bg-emerald-50 text-emerald-700" 
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                )}
              >
                <Icon className={cn("w-5 h-5 shrink-0", isActive ? "text-emerald-600" : "text-gray-400 group-hover:text-gray-600")} />
                {sidebarOpen && (
                  <span className="ml-3 font-medium text-sm">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-100">
          <button 
            onClick={() => toast('Logged out successfully! (Demo)', 'info')}
            className="flex items-center text-gray-500 hover:text-rose-600 text-sm font-medium w-full transition-colors"
          >
            <LogOut className="w-5 h-5" />
            {sidebarOpen && <span className="ml-3">Log Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-8 sticky top-0 z-10 shrink-0">
          <div className="flex-1 flex text-gray-600 font-medium capitalize">
            {currentView.replace('-', ' ')}
          </div>
          
          <div className="flex flex-1 items-center justify-end space-x-6">
            <div className="relative max-w-md w-full ml-auto hidden md:block">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input 
                type="text" 
                placeholder="Global search (Ctrl+K)..." 
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    toast('Search functionality is mocked for the demo.', 'info');
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent bg-gray-50 focus:bg-white transition-all"
              />
            </div>
            <button 
              onClick={() => toast('You have 3 new notifications.', 'info')}
              className="relative p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white"></span>
            </button>
            <div 
              onClick={() => {
                onViewChange('settings');
                toast('Opening user profile settings.', 'info');
              }}
              className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm shrink-0 border border-emerald-200 cursor-pointer hover:bg-emerald-200 transition-colors"
            >
              JD
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-8">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
