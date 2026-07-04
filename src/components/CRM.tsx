import React, { useState, useMemo } from 'react';
import { Search, Filter, MoreVertical, MessageCircle, Mail, Phone, Download, Plus } from 'lucide-react';
import { Student } from '../types';
import { useToast } from './Toast';
import { Modal } from './Modal';

const mockStudents: Student[] = [
  { id: '1', name: 'Sarah Connor', email: 'sarah.c@example.com', phone: '+1 555-0123', status: 'active', joinDate: '2023-08-15', plan: 'Unlimited Pro' },
  { id: '2', name: 'John Smith', email: 'john.s@example.com', phone: '+1 555-0124', status: 'trial', joinDate: '2023-10-22', plan: '7-Day Trial' },
  { id: '3', name: 'Emma Watson', email: 'emma.w@example.com', phone: '+1 555-0125', status: 'active', joinDate: '2022-04-10', plan: '8 Classes/Month' },
  { id: '4', name: 'Michael Chen', email: 'm.chen@example.com', phone: '+1 555-0126', status: 'inactive', joinDate: '2023-01-05', plan: 'Drop-in' },
  { id: '5', name: 'Lisa Ray', email: 'lisa.r@example.com', phone: '+1 555-0127', status: 'active', joinDate: '2023-09-01', plan: 'Unlimited Pro' },
];

export function CRM() {
  const [searchTerm, setSearchTerm] = useState('');
  const [students, setStudents] = useState<Student[]>(mockStudents);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  
  // New Student Form State
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPlan, setNewPlan] = useState('Unlimited Pro');

  const { toast } = useToast();

  const statusColors = {
    active: 'bg-emerald-100 text-emerald-700',
    trial: 'bg-amber-100 text-amber-700',
    inactive: 'bg-gray-100 text-gray-700'
  };

  const filteredStudents = useMemo(() => {
    return students.filter(s => 
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.phone.includes(searchTerm)
    );
  }, [students, searchTerm]);

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newEmail) {
      toast('Please fill in all required fields.', 'error');
      return;
    }
    const newStudent: Student = {
      id: Math.random().toString(36).substr(2, 6).toUpperCase(),
      name: newName,
      email: newEmail,
      phone: newPhone || '+1 Not Provided',
      status: 'active',
      joinDate: new Date().toISOString(),
      plan: newPlan
    };
    setStudents(prev => [newStudent, ...prev]);
    setIsAddModalOpen(false);
    toast(`${newName} added successfully!`, 'success');
    
    // Reset form
    setNewName(''); setNewEmail(''); setNewPhone(''); setNewPlan('Unlimited Pro');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Students</h1>
          <p className="text-gray-500 mt-1">Manage your community and memberships.</p>
        </div>
        <div className="flex gap-3">
          <button 
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium text-sm transition-colors shadow-sm shadow-emerald-200"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add New Student
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row gap-4 justify-between items-center bg-gray-50/50">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input 
              type="text" 
              placeholder="Search by name, email or phone..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
            />
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={() => toast('Filter options panel opened.', 'info')}
              className="flex items-center justify-center px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors w-full sm:w-auto"
            >
              <Filter className="w-4 h-4 mr-2" />
              Filters
            </button>
            <button 
              onClick={() => toast('Exporting CRM data as CSV...', 'success')}
              className="flex items-center justify-center px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors w-full sm:w-auto"
            >
              <Download className="w-4 h-4 mr-2" />
              Export
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-100 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                <th className="p-4 pl-6">Student</th>
                <th className="p-4">Contact</th>
                <th className="p-4">Status</th>
                <th className="p-4">Plan</th>
                <th className="p-4">Joined</th>
                <th className="p-4 pr-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-gray-500">
                    No students found matching your search.
                  </td>
                </tr>
              ) : filteredStudents.map((student) => (
                <tr key={student.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="p-4 pl-6">
                    <div className="flex items-center">
                      <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold mr-3 border border-emerald-200">
                        {student.name.split(' ').map(n => n[0]).join('')}
                      </div>
                      <div>
                        <div className="font-semibold text-gray-900">{student.name}</div>
                        <div className="text-xs text-gray-500">ID: {student.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="text-sm text-gray-900">{student.email}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{student.phone}</div>
                  </td>
                  <td className="p-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${statusColors[student.status]}`}>
                      {student.status}
                    </span>
                  </td>
                  <td className="p-4 text-sm text-gray-600 font-medium">
                    {student.plan}
                  </td>
                  <td className="p-4 text-sm text-gray-600">
                    {new Date(student.joinDate).toLocaleDateString()}
                  </td>
                  <td className="p-4 pr-6 text-right">
                    <div className="flex justify-end gap-2">
                      <button 
                        onClick={() => toast(`WhatsApp integration triggered for ${student.name}`, 'info')}
                        className="p-1.5 text-gray-400 hover:text-emerald-600 rounded flex items-center justify-center transition-colors" 
                        title="WhatsApp Message"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => toast(`Opening email composer for ${student.email}`, 'info')}
                        className="p-1.5 text-gray-400 hover:text-blue-600 rounded flex items-center justify-center transition-colors" 
                        title="Email"
                      >
                        <Mail className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => toast(`Opening profile actions for ${student.name}`, 'info')}
                        className="p-1.5 text-gray-400 hover:text-gray-900 rounded flex items-center justify-center transition-colors"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-gray-100 flex justify-between items-center text-sm text-gray-500">
          Showing {filteredStudents.length} entries
          <div className="flex gap-1">
            <button disabled className="px-3 py-1 rounded border border-gray-200 disabled:opacity-50 text-gray-700 font-medium">Prev</button>
            <button className="px-3 py-1 rounded border border-emerald-500 text-emerald-700 font-medium bg-emerald-50">1</button>
            <button disabled className="px-3 py-1 rounded border border-gray-200 disabled:opacity-50 text-gray-700 font-medium hover:bg-gray-50">Next</button>
          </div>
        </div>
      </div>

      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add New Student">
        <form onSubmit={handleAddStudent} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
            <input 
              type="text" 
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500" 
              placeholder="Jane Doe"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email Address *</label>
            <input 
              type="email" 
              value={newEmail}
              onChange={e => setNewEmail(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500" 
              placeholder="jane@example.com"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
            <input 
              type="tel" 
              value={newPhone}
              onChange={e => setNewPhone(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500" 
              placeholder="+1 555-0000"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Membership Plan</label>
            <select 
              value={newPlan}
              onChange={e => setNewPlan(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="Unlimited Pro">Unlimited Pro</option>
              <option value="8 Classes/Month">8 Classes/Month</option>
              <option value="7-Day Trial">7-Day Trial</option>
              <option value="Drop-in">Drop-in</option>
            </select>
          </div>
          <div className="pt-4 flex justify-end gap-3">
            <button 
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="px-4 py-2 text-gray-700 font-medium hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="px-4 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition-colors shadow-sm shadow-emerald-200"
            >
              Add Student
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
