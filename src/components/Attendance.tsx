import React, { useState } from 'react';
import { Calendar as CalendarIcon, Clock, Users, Plus, CheckCircle2, Circle } from 'lucide-react';
import { ClassSession } from '../types';
import { useToast } from './Toast';
import { Modal } from './Modal';

const initialClasses: ClassSession[] = [
  { id: '1', title: 'Morning Vinyasa Flow', date: '2023-11-01', time: '07:00 AM', instructor: 'Sarah J.', enrolled: 15, capacity: 20, status: 'completed' },
  { id: '2', title: 'Beginner Hatha Yoga', date: '2023-11-01', time: '10:00 AM', instructor: 'Mike D.', enrolled: 12, capacity: 15, status: 'ongoing' },
  { id: '3', title: 'Lunchtime Stretch', date: '2023-11-01', time: '12:30 PM', instructor: 'Sarah J.', enrolled: 8, capacity: 15, status: 'upcoming' },
  { id: '4', title: 'Power Yoga Intensive', date: '2023-11-01', time: '05:30 PM', instructor: 'Elena R.', enrolled: 24, capacity: 25, status: 'upcoming' },
];

const mockAttendees = [
  { id: '1', name: 'Sarah Connor', plan: 'Unlimited', st: 'attended' },
  { id: '2', name: 'John Smith', plan: 'Drop-in', st: 'attended' },
  { id: '3', name: 'Emma Watson', plan: '8 Classes/Month', st: 'absent' },
  { id: '4', name: 'Lisa Ray', plan: 'Unlimited Pro', st: 'pending' },
  { id: '5', name: 'Michael Chen', plan: '10-Class Pack', st: 'pending' },
];

export function Attendance() {
  const [classes, setClasses] = useState(initialClasses);
  const [selectedClassId, setSelectedClassId] = useState('2');
  const [attendees, setAttendees] = useState(mockAttendees);
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  
  // New Class Form State
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newInstructor, setNewInstructor] = useState('');

  const { toast } = useToast();
  
  const selectedClass = classes.find(c => c.id === selectedClassId) || classes[1];

  const handleToggleAttendance = (id: string, status: 'attended' | 'absent' | 'pending') => {
    setAttendees(prev => prev.map(a => a.id === id ? { ...a, st: status } : a));
  };

  const handleSaveAttendance = () => {
    toast(`Attendance saved for ${selectedClass.title}`, 'success');
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newTime || !newInstructor) {
      toast('Please fill all fields', 'error');
      return;
    }
    const newClass: ClassSession = {
      id: Math.random().toString(),
      title: newTitle,
      time: newTime,
      instructor: newInstructor,
      enrolled: 0,
      capacity: 20,
      status: 'upcoming',
      date: new Date().toISOString().split('T')[0]
    };
    
    setClasses(prev => [...prev, newClass]);
    setIsAddClassModalOpen(false);
    toast(`${newTitle} added to the schedule`, 'success');
    setNewTitle(''); setNewTime(''); setNewInstructor('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Class Schedule & Attendance</h1>
          <p className="text-gray-500 mt-1">Manage your daily classes and mark student attendance.</p>
        </div>
        <div className="flex gap-3">
          <div 
            onClick={() => toast('Date picker is viewed', 'info')}
            className="flex items-center px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 shadow-sm cursor-pointer hover:bg-gray-50"
          >
            <CalendarIcon className="w-4 h-4 mr-2" />
            Today, Nov 1
          </div>
          <button 
            onClick={() => setIsAddClassModalOpen(true)}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-medium text-sm transition-colors shadow-sm shadow-emerald-200 flex items-center"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Class
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <h3 className="font-semibold text-gray-900">Today's Classes</h3>
          {classes.map((cls) => (
            <div 
              key={cls.id} 
              onClick={() => setSelectedClassId(cls.id)}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                selectedClassId === cls.id 
                  ? 'bg-emerald-50 border-emerald-200 ring-1 ring-emerald-500 shadow-sm' 
                  : 'bg-white border-gray-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className={`text-xs font-bold uppercase tracking-wider px-2 py-1 rounded-md ${
                  cls.status === 'completed' ? 'bg-gray-100 text-gray-600' :
                  cls.status === 'ongoing' ? 'bg-emerald-100 text-emerald-700' :
                  'bg-blue-100 text-blue-700'
                }`}>
                  {cls.status}
                </span>
                <span className="text-sm font-medium text-gray-500 flex items-center">
                  <Clock className="w-3.5 h-3.5 mr-1" />
                  {cls.time}
                </span>
              </div>
              <h4 className="font-bold text-gray-900 text-lg">{cls.title}</h4>
              <p className="text-sm text-gray-500 mt-1">with {cls.instructor}</p>
              
              <div className="mt-4 flex items-center justify-between text-sm">
                <div className="flex items-center text-gray-600 font-medium">
                  <Users className="w-4 h-4 mr-1.5 text-gray-400" />
                  {cls.enrolled} / {cls.capacity} Booked
                </div>
                {cls.status === 'ongoing' && (
                  <span className="text-emerald-600 font-semibold">Take Attendance →</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
          <div className="p-6 border-b border-gray-100 bg-gray-50/50">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{selectedClass.title}</h2>
                <p className="text-gray-500 flex items-center mt-1">
                  <Clock className="w-4 h-4 mr-1" /> {selectedClass.time}
                  <span className="mx-2">•</span>
                  {selectedClass.instructor}
                </p>
              </div>
              <button 
                onClick={handleSaveAttendance}
                className="px-4 py-2 border border-emerald-200 text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 font-medium text-sm transition-colors"
              >
                Save Attendance
              </button>
            </div>
          </div>
          
          <div className="flex-1 overflow-auto p-0">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white border-b border-gray-100 text-xs uppercase tracking-wider text-gray-500 font-semibold">
                  <th className="p-4 pl-6">Student</th>
                  <th className="p-4">Plan</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {attendees.map((s, i) => (
                  <tr key={s.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="p-4 pl-6">
                      <div className="font-medium text-gray-900">{s.name}</div>
                    </td>
                    <td className="p-4 text-sm text-gray-500">
                      {s.plan}
                    </td>
                    <td className="p-4 text-center">
                      {s.st === 'attended' && <span className="inline-flex text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Attended</span>}
                      {s.st === 'absent' && <span className="inline-flex text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider">No Show</span>}
                      {s.st === 'pending' && <span className="inline-flex text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Pending</span>}
                    </td>
                    <td className="p-4 pr-6 text-right">
                       <div className="flex justify-end gap-3">
                        <button 
                          onClick={() => handleToggleAttendance(s.id, 'attended')}
                          className={`p-1.5 rounded-full transition-colors ${s.st === 'attended' ? 'text-emerald-500 bg-emerald-50' : 'text-gray-300 hover:text-emerald-500 hover:bg-emerald-50'}`}
                        >
                          <CheckCircle2 className="w-6 h-6" />
                        </button>
                        <button 
                          onClick={() => handleToggleAttendance(s.id, 'absent')}
                          className={`p-1.5 rounded-full transition-colors ${s.st === 'absent' ? 'text-rose-500 bg-rose-50' : 'text-gray-300 hover:text-rose-500 hover:bg-rose-50'}`}
                        >
                          <Circle className="w-6 h-6" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Modal isOpen={isAddClassModalOpen} onClose={() => setIsAddClassModalOpen(false)} title="Schedule New Class">
        <form onSubmit={handleAddClass} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Class Title *</label>
            <input 
              type="text" 
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500" 
              placeholder="e.g. Ashtanga Session"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Time *</label>
            <input 
              type="time" 
              value={newTime}
              onChange={e => setNewTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500" 
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Instructor *</label>
            <input 
              type="text" 
              value={newInstructor}
              onChange={e => setNewInstructor(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500" 
              placeholder="e.g. Sarah J."
              required
            />
          </div>
          <div className="pt-4 flex justify-end gap-3">
            <button 
              type="button"
              onClick={() => setIsAddClassModalOpen(false)}
              className="px-4 py-2 text-gray-700 font-medium hover:bg-gray-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="px-4 py-2 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition-colors shadow-sm shadow-emerald-200"
            >
              Schedule Class
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
