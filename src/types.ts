export type ViewState = 'dashboard' | 'crm' | 'attendance' | 'ai-coach' | 'settings';

export interface Student {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: 'active' | 'inactive' | 'trial';
  joinDate: string;
  plan: string;
}

export interface ClassSession {
  id: string;
  title: string;
  date: string;
  time: string;
  instructor: string;
  enrolled: number;
  capacity: number;
  status: 'upcoming' | 'ongoing' | 'completed';
}
