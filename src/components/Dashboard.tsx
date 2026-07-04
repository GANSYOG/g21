import React, { useState } from 'react';
import { 
  Users, 
  TrendingUp, 
  Activity, 
  IndianRupee 
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { ViewState } from '../types';
import { useToast } from './Toast';

const data = [
  { name: 'Jan', revenue: 4000, active: 240 },
  { name: 'Feb', revenue: 3000, active: 139 },
  { name: 'Mar', revenue: 2000, active: 980 },
  { name: 'Apr', revenue: 2780, active: 390 },
  { name: 'May', revenue: 1890, active: 480 },
  { name: 'Jun', revenue: 2390, active: 380 },
  { name: 'Jul', revenue: 3490, active: 430 },
];

const StatCard = ({ title, value, trend, icon: Icon, color }: any) => (
  <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex items-start justify-between transition-transform hover:scale-[1.02] cursor-default">
    <div>
      <p className="text-sm font-medium text-gray-500 mb-1">{title}</p>
      <h3 className="text-2xl font-bold text-gray-900">{value}</h3>
      <p className={`text-sm mt-2 font-medium flex items-center ${trend >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
        <TrendingUp className={`w-4 h-4 mr-1 ${trend < 0 && 'rotate-180'}`} />
        {Math.abs(trend)}% from last month
      </p>
    </div>
    <div className={`p-3 rounded-xl ${color}`}>
      <Icon className="w-6 h-6" />
    </div>
  </div>
);

export function Dashboard({ onNavigate }: { onNavigate: (view: ViewState) => void }) {
  const { toast } = useToast();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Studio Overview</h1>
          <p className="text-gray-500 mt-1">Here's what's happening today.</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => toast('Report download started...', 'success')}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-sm transition-colors"
          >
            Download Report
          </button>
          <button 
            onClick={() => onNavigate('crm')}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium text-sm transition-colors shadow-sm shadow-emerald-200"
          >
            Add Student
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Total Revenue" 
          value="$12,450" 
          trend={12.5} 
          icon={IndianRupee} 
          color="bg-emerald-50 text-emerald-600" 
        />
        <StatCard 
          title="Active Students" 
          value="842" 
          trend={5.2} 
          icon={Users} 
          color="bg-blue-50 text-blue-600" 
        />
        <StatCard 
          title="Attendance Rate" 
          value="86%" 
          trend={-2.4} 
          icon={Activity} 
          color="bg-purple-50 text-purple-600" 
        />
        <StatCard 
          title="New Trials" 
          value="24" 
          trend={18.2} 
          icon={Users} 
          color="bg-amber-50 text-amber-600" 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-gray-900">Revenue Growth</h3>
            <select className="text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-gray-600">
              <option>Last 6 Months</option>
              <option>This Year</option>
            </select>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 12 }} dx={-10} />
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  labelStyle={{ fontWeight: 'bold', color: '#374151' }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-gray-900">Upcoming Classes</h3>
          </div>
          <div className="space-y-5 flex-1">
            {[
              { title: 'Vinyasa Flow', time: '09:00 AM', enrolled: 18, cap: 20 },
              { title: 'Beginner Hatha', time: '11:30 AM', enrolled: 12, cap: 15 },
              { title: 'Power Yoga', time: '05:00 PM', enrolled: 24, cap: 25 },
              { title: 'Restorative', time: '07:30 PM', enrolled: 8, cap: 15 },
            ].map((cls, i) => (
              <div key={i} className="flex items-center justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{cls.title}</p>
                  <p className="text-sm text-gray-500 mt-0.5">{cls.time}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-gray-900">{cls.enrolled}/{cls.cap}</p>
                  <p className="text-xs text-gray-500 mt-0.5">enrolled</p>
                </div>
              </div>
            ))}
          </div>
          <button 
            onClick={() => onNavigate('attendance')}
            className="w-full mt-6 text-emerald-600 text-sm font-medium hover:text-emerald-700 hover:bg-emerald-50 py-2 rounded-lg transition-colors"
          >
            View Schedule
          </button>
        </div>
      </div>
    </div>
  );
}
