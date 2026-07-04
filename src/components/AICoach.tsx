import React, { useState } from 'react';
import { Bot, Send, Sparkles, User, Zap, Users, ShieldAlert } from 'lucide-react';

export function AICoach() {
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Hello! I am your AI Studio Assistant. How can I help you optimize your studio today? I can help with student wellness plans, marketing copy, class schedules, or analyzing your attendance data.' }
  ]);
  const [input, setInput] = useState('');

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    
    setMessages([...messages, { role: 'user', text: input }]);
    setInput('');
    
    // Mock response
    setTimeout(() => {
      setMessages(prev => [...prev, { 
        role: 'assistant', 
        text: 'That sounds like a great initiative. I can generate a 4-week beginner wellness plan that you can instantly distribute via your WhatsApp integration. Would you like me to focus on flexibility, strength, or mindfulness for this cohort?' 
      }]);
    }, 1000);
  };

  const suggestions = [
    "Draft a WhatsApp message for missing students",
    "Generate a 30-day beginner yoga plan",
    "Analyze why drop-off happens after 3 months",
    "Suggest a workshop topic based on attendance"
  ];

  return (
    <div className="space-y-6 h-[calc(100vh-140px)] flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center">
            <Sparkles className="w-6 h-6 mr-2 text-emerald-500" />
            AI Studio Assistant
          </h1>
          <p className="text-gray-500 mt-1">Your copilot for operations, marketing, and student wellness.</p>
        </div>
      </div>

      <div className="flex-1 flex gap-6 min-h-0 overflow-hidden">
        {/* Chat Area */}
        <div className="flex-1 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden relative">
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex max-w-[80%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`shrink-0 h-8 w-8 rounded-full flex items-center justify-center border ${
                    msg.role === 'user' 
                      ? 'ml-3 bg-emerald-100 border-emerald-200 text-emerald-700' 
                      : 'mr-3 bg-gradient-to-br from-emerald-500 to-teal-600 border-none text-white'
                  }`}>
                    {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                  </div>
                  <div className={`p-4 rounded-2xl ${
                    msg.role === 'user' 
                      ? 'bg-emerald-600 text-white rounded-tr-sm' 
                      : 'bg-gray-50 border border-gray-100 text-gray-800 rounded-tl-sm'
                  }`}>
                    <p className="text-sm leading-relaxed">{msg.text}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 bg-white border-t border-gray-100 shrink-0">
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2 scrollbar-none">
              {suggestions.map((s, i) => (
                <button 
                  key={i} 
                  onClick={() => setInput(s)}
                  className="whitespace-nowrap px-4 py-2 bg-white border border-emerald-100 text-emerald-700 text-sm font-medium rounded-full hover:bg-emerald-50 transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
            <form onSubmit={handleSend} className="relative flex items-center">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask the AI Assistant..."
                className="w-full pl-4 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-medium text-gray-800 placeholder:font-normal"
              />
              <button 
                type="submit"
                disabled={!input.trim()}
                className="absolute right-2 p-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:hover:bg-emerald-600 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        {/* AI Capabilities Sidebar */}
        <div className="hidden lg:flex w-80 flex-col gap-4 overflow-y-auto shrink-0">
          <div className="bg-gradient-to-br from-emerald-900 to-teal-900 rounded-2xl p-6 text-white shadow-sm">
            <h3 className="font-bold text-lg mb-2 flex items-center">
              <Zap className="w-5 h-5 mr-2 text-emerald-400" />
              Active Automations
            </h3>
            <ul className="space-y-3 mt-4 text-sm text-emerald-100">
              <li className="flex items-start">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 mr-2 shrink-0 animate-pulse" />
                Welcome sequence for new trials
              </li>
              <li className="flex items-start">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 mr-2 shrink-0 animate-pulse" />
                "We miss you" WhatsApp to 2-week absentees
              </li>
              <li className="flex items-start">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 mr-2 shrink-0 animate-pulse" />
                Automated invoice reminders
              </li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
             <h3 className="font-bold text-gray-900 mb-4 flex items-center">
              <ShieldAlert className="w-5 h-5 mr-2 text-amber-500" />
              Insights
            </h3>
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                <p className="text-sm text-amber-800">
                  <span className="font-bold">Retention Risk:</span> 12 students haven't attended class in the last 10 days. 
                </p>
                <button 
                  onClick={() => setInput("Generate Re-engagement Campaign for the 12 inactive students")}
                  className="text-xs font-bold text-amber-600 mt-2 hover:text-amber-700 transition-colors"
                >
                  Generate Re-engagement Campaign →
                </button>
              </div>
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-100">
                <p className="text-sm text-blue-800">
                  <span className="font-bold">Trending:</span> "Power Yoga Intensive" is filled to 96% capacity for the next 3 weeks.
                </p>
                <button 
                  onClick={() => setInput('Suggest a new time slot to add based on the high capacity of "Power Yoga Intensive"')}
                  className="text-xs font-bold text-blue-600 mt-2 hover:text-blue-700 transition-colors"
                >
                  Suggest Adding New Time Slot →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
