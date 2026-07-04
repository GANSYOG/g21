import React from 'react';
import { CreditCard, MessageSquare, Database, Smartphone, Shield, User } from 'lucide-react';
import { useToast } from './Toast';

export function Settings() {
  const { toast } = useToast();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">System Settings</h1>
          <p className="text-gray-500 mt-1">Configure your integrations, payments, and studio preferences.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div 
          onClick={() => toast('Opening Stripe Configuration', 'info')}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-start hover:border-emerald-200 transition-colors cursor-pointer"
        >
          <div className="h-12 w-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
            <CreditCard className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Payments & Stripe</h3>
          <p className="text-sm text-gray-500 mt-2 mb-4">Configure subscription plans, taxes, and connect your Stripe account.</p>
          <span className="text-emerald-600 text-sm font-medium mt-auto flex items-center">
             <div className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></div>
             Connected
          </span>
        </div>

        <div 
          onClick={() => toast('Opening WhatsApp API Settings', 'info')}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-start hover:border-emerald-200 transition-colors cursor-pointer"
        >
          <div className="h-12 w-12 rounded-xl bg-green-50 text-green-600 flex items-center justify-center mb-4">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">WhatsApp Business API</h3>
          <p className="text-sm text-gray-500 mt-2 mb-4">Manage automated messages, templates, and chat assignment.</p>
          <span className="text-emerald-600 text-sm font-medium mt-auto flex items-center">
             <div className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></div>
             Active
          </span>
        </div>

        <div 
          onClick={() => toast('Opening Data Management panel', 'info')}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-start hover:border-emerald-200 transition-colors cursor-pointer"
        >
          <div className="h-12 w-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-4">
            <Database className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Data Management</h3>
          <p className="text-sm text-gray-500 mt-2 mb-4">Export student data, manage backups, and custom fields.</p>
          <span className="text-gray-500 text-sm font-medium mt-auto transition-colors group-hover:text-emerald-600">Configure →</span>
        </div>

        <div 
          onClick={() => toast('Opening Mobile App Customizer', 'info')}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-start hover:border-emerald-200 transition-colors cursor-pointer"
        >
          <div className="h-12 w-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-4">
            <Smartphone className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Mobile App UI</h3>
          <p className="text-sm text-gray-500 mt-2 mb-4">Customize the look and feel of your student-facing mobile application.</p>
           <span className="text-gray-500 text-sm font-medium mt-auto transition-colors group-hover:text-emerald-600">Customize →</span>
        </div>

        <div 
          onClick={() => toast('Opening Roles & Permissions editor', 'info')}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-start hover:border-emerald-200 transition-colors cursor-pointer"
        >
          <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
            <Shield className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Roles & Permissions</h3>
          <p className="text-sm text-gray-500 mt-2 mb-4">Manage instructor access, staff accounts, and administrative rights.</p>
           <span className="text-gray-500 text-sm font-medium mt-auto transition-colors group-hover:text-emerald-600">Manage Roles →</span>
        </div>

         <div 
          onClick={() => toast('Opening Studio Profile settings', 'info')}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-start hover:border-emerald-200 transition-colors cursor-pointer"
         >
          <div className="h-12 w-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <User className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">Studio Profile</h3>
          <p className="text-sm text-gray-500 mt-2 mb-4">Update studio name, location, contact info, and branding assets.</p>
           <span className="text-gray-500 text-sm font-medium mt-auto transition-colors group-hover:text-emerald-600">Edit Profile →</span>
        </div>
      </div>
    </div>
  );
}
