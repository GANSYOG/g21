import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, TextInput, Alert,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { apiCall } from '../../src/utils/api';
import { Colors } from '../../src/utils/colors';

type Section = 'ai' | 'events' | 'notifications' | 'profile';

type ChatMsg = { role: 'user' | 'assistant'; content: string };

export default function MoreScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [section, setSection] = useState<Section>('ai');
  const [events, setEvents] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // AI Chat state
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [aiInsights, setAiInsights] = useState<any[]>([]);
  const scrollRef = useRef<ScrollView>(null);

  // Event form
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ title: '', description: '', event_type: 'flat_event', guests: '' });

  const fetchData = useCallback(async () => {
    try {
      const [e, n] = await Promise.all([apiCall('/events'), apiCall('/notifications')]);
      setEvents(e || []);
      setNotifications(n || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { setLoading(true); fetchData(); }, [fetchData]);

  const sendChat = async () => {
    if (!chatInput.trim()) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: msg }]);
    setChatLoading(true);
    try {
      const res = await apiCall('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: msg, conversation_id: conversationId }),
      });
      setChatMessages(prev => [...prev, { role: 'assistant', content: res.response }]);
      if (res.conversation_id) setConversationId(res.conversation_id);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      setChatMessages(prev => [...prev, { role: 'assistant', content: `Error: ${e.message}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  const fetchAiInsights = async () => {
    setChatLoading(true);
    try {
      const res = await apiCall('/ai/insights');
      setAiInsights(res.insights || []);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setChatLoading(false);
    }
  };

  const handleCreateEvent = async () => {
    if (!eventForm.title.trim()) { Alert.alert('Error', 'Title required'); return; }
    const flatInfo = user?.flat_info;
    try {
      await apiCall('/events', {
        method: 'POST',
        body: JSON.stringify({
          flat_id: flatInfo?.flat_id || '', flat_number: flatInfo?.flat_number || 'N/A',
          ...eventForm, guests: parseInt(eventForm.guests) || 0,
          start_time: new Date().toISOString(), end_time: '',
        }),
      });
      setShowEventForm(false);
      setEventForm({ title: '', description: '', event_type: 'flat_event', guests: '' });
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleApproveEvent = async (id: string) => {
    try { await apiCall(`/events/${id}/approve`, { method: 'PUT' }); fetchData(); }
    catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleMarkAllRead = async () => {
    try { await apiCall('/notifications/read-all', { method: 'PUT' }); fetchData(); }
    catch (e: any) { console.error(e); }
  };

  const handleRunAutomation = async () => {
    try {
      const result = await apiCall('/automation/run', { method: 'POST' });
      Alert.alert('Automation Complete', result.results?.join('\n') || 'Done');
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    setShowLogoutConfirm(false);
    await logout();
    router.replace('/');
  };

  const isAdmin = user?.role === 'admin' || user?.role === 'committee';

  const getInsightColor = (s: string) => {
    if (s === 'high') return Colors.state.error;
    if (s === 'medium') return Colors.state.warning;
    return Colors.state.info;
  };

  return (
    <SafeAreaView style={styles.container} testID="more-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>More</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sectionRow}>
        {([
          { key: 'ai', label: 'AI Assistant', icon: 'sparkles-outline' },
          { key: 'events', label: 'Events', icon: 'calendar-outline' },
          { key: 'notifications', label: 'Notifications', icon: 'notifications-outline' },
          { key: 'profile', label: 'Profile', icon: 'person-outline' },
        ] as { key: Section; label: string; icon: keyof typeof Ionicons.glyphMap }[]).map((s) => (
          <TouchableOpacity key={s.key} testID={`more-tab-${s.key}`} style={[styles.sectionTab, section === s.key && styles.sectionTabActive]} onPress={() => setSection(s.key)}>
            <Ionicons name={s.icon} size={16} color={section === s.key ? '#fff' : Colors.text.secondary} />
            <Text style={[styles.sectionTabText, section === s.key && styles.sectionTabTextActive]}>{s.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* AI ASSISTANT */}
      {section === 'ai' && (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex} keyboardVerticalOffset={120}>
          <ScrollView ref={scrollRef} contentContainerStyle={styles.chatScroll} showsVerticalScrollIndicator={false}>
            {chatMessages.length === 0 && (
              <View style={styles.aiWelcome}>
                <View style={styles.aiIcon}>
                  <Ionicons name="sparkles" size={32} color={Colors.brand.primary} />
                </View>
                <Text style={styles.aiWelcomeTitle}>Society OS AI</Text>
                <Text style={styles.aiWelcomeSub}>Powered by NVIDIA Nemotron AI</Text>
                <Text style={styles.aiWelcomeText}>Ask about finances, complaints, visitors, or get analysis on your society data.</Text>

                <TouchableOpacity testID="get-ai-insights-btn" style={styles.insightBtn} onPress={fetchAiInsights}>
                  {chatLoading ? <ActivityIndicator color="#fff" size="small" /> : (
                    <>
                      <Ionicons name="analytics" size={18} color="#fff" />
                      <Text style={styles.insightBtnText}>Generate AI Insights</Text>
                    </>
                  )}
                </TouchableOpacity>

                {aiInsights.map((ins, i) => (
                  <View key={i} style={[styles.insightCard, { borderLeftColor: getInsightColor(ins.severity) }]}>
                    <Text style={styles.insightTitle}>{ins.title}</Text>
                    <Text style={styles.insightAnalysis}>{ins.analysis}</Text>
                    <Text style={[styles.insightAction, { color: getInsightColor(ins.severity) }]}>→ {ins.action}</Text>
                  </View>
                ))}

                <View style={styles.quickPrompts}>
                  {['What are the overdue bills?', 'Summarize complaint trends', 'How is our collection rate?', 'Suggest cost optimizations'].map((p) => (
                    <TouchableOpacity key={p} style={styles.quickPrompt} onPress={() => { setChatInput(p); }}>
                      <Text style={styles.quickPromptText}>{p}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {chatMessages.map((msg, i) => (
              <View key={i} style={[styles.chatBubble, msg.role === 'user' ? styles.userBubble : styles.aiBubble]}>
                {msg.role === 'assistant' && <Ionicons name="sparkles" size={14} color={Colors.brand.primary} style={{ marginRight: 6 }} />}
                <Text style={[styles.chatText, msg.role === 'user' && styles.userChatText]}>{msg.content}</Text>
              </View>
            ))}
            {chatLoading && chatMessages.length > 0 && (
              <View style={styles.aiBubble}>
                <ActivityIndicator size="small" color={Colors.brand.primary} />
                <Text style={styles.thinkingText}>Thinking...</Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.chatInputRow}>
            <TextInput testID="ai-chat-input" style={styles.chatTextInput} value={chatInput} onChangeText={setChatInput} placeholder="Ask anything about your society..." placeholderTextColor={Colors.text.tertiary} multiline />
            <TouchableOpacity testID="send-chat-btn" style={[styles.sendBtn, !chatInput.trim() && styles.sendBtnDisabled]} onPress={sendChat} disabled={chatLoading || !chatInput.trim()}>
              <Ionicons name="send" size={20} color={chatInput.trim() ? '#fff' : Colors.text.tertiary} />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {/* EVENTS */}
      {section === 'events' && (
        <ScrollView contentContainerStyle={styles.listContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}>
          <View style={styles.listHeader}>
            <Text style={styles.listCount}>{events.length} events</Text>
            <TouchableOpacity testID="add-event-btn" style={styles.addBtn} onPress={() => setShowEventForm(true)}>
              <Ionicons name="add" size={16} color="#fff" />
              <Text style={styles.addBtnText}>Create</Text>
            </TouchableOpacity>
          </View>
          {events.map((ev) => (
            <View key={ev.id} style={styles.card} testID={`event-${ev.id}`}>
              <View style={styles.cardRow}>
                <View style={[styles.iconW, { backgroundColor: ev.status === 'approved' ? Colors.state.successBg : Colors.state.warningBg }]}>
                  <Ionicons name="calendar" size={18} color={ev.status === 'approved' ? Colors.state.success : Colors.state.warning} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardTitle}>{ev.title}</Text>
                  <Text style={styles.cardMeta}>{ev.flat_number} • {ev.guests} guests • {ev.event_type?.replace('_', ' ')}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: ev.status === 'approved' ? Colors.state.successBg : Colors.state.warningBg }]}>
                  <Text style={[styles.badgeText, { color: ev.status === 'approved' ? Colors.state.success : Colors.state.warning }]}>{ev.status}</Text>
                </View>
              </View>
              {ev.status === 'pending' && isAdmin && (
                <TouchableOpacity testID={`approve-ev-${ev.id}`} style={styles.actionSmall} onPress={() => handleApproveEvent(ev.id)}>
                  <Text style={styles.actionSmallText}>Approve</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
          {events.length === 0 && <View style={styles.emptyState}><Ionicons name="calendar-outline" size={48} color={Colors.text.tertiary} /><Text style={styles.emptyText}>No events</Text></View>}

          {/* Event Form */}
          {showEventForm && (
            <View style={styles.inlineForm}>
              <TextInput testID="event-title" style={styles.formInput} value={eventForm.title} onChangeText={(v) => setEventForm({ ...eventForm, title: v })} placeholder="Event title *" placeholderTextColor={Colors.text.tertiary} />
              <TextInput style={styles.formInput} value={eventForm.guests} onChangeText={(v) => setEventForm({ ...eventForm, guests: v })} placeholder="Expected guests" keyboardType="numeric" placeholderTextColor={Colors.text.tertiary} />
              <View style={styles.formRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowEventForm(false)}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity testID="submit-event" style={styles.confirmBtn} onPress={handleCreateEvent}>
                  <Text style={styles.confirmBtnText}>Create</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {/* NOTIFICATIONS */}
      {section === 'notifications' && (
        <ScrollView contentContainerStyle={styles.listContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}>
          {notifications.filter(n => !n.read).length > 0 && (
            <TouchableOpacity testID="mark-all-read" style={styles.markAll} onPress={handleMarkAllRead}>
              <Text style={styles.markAllText}>Mark all as read</Text>
            </TouchableOpacity>
          )}
          {notifications.map((n) => (
            <View key={n.id} style={[styles.notifCard, !n.read && styles.notifUnread]} testID={`notif-${n.id}`}>
              <Ionicons name={n.type === 'success' ? 'checkmark-circle' : n.type === 'warning' ? 'warning' : n.type === 'alert' ? 'alert-circle' : 'information-circle'} size={20} color={n.type === 'success' ? Colors.state.success : n.type === 'warning' ? Colors.state.warning : n.type === 'alert' ? Colors.state.error : Colors.state.info} />
              <View style={styles.notifInfo}>
                <Text style={styles.notifTitle}>{n.title}</Text>
                <Text style={styles.notifMsg}>{n.message}</Text>
              </View>
            </View>
          ))}
          {notifications.length === 0 && <View style={styles.emptyState}><Ionicons name="notifications-off-outline" size={48} color={Colors.text.tertiary} /><Text style={styles.emptyText}>No notifications</Text></View>}
        </ScrollView>
      )}

      {/* PROFILE */}
      {section === 'profile' && (
        <ScrollView contentContainerStyle={styles.listContent}>
          <View style={styles.profileCard}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{user?.name?.charAt(0) || 'U'}</Text></View>
            <Text style={styles.profileName}>{user?.name}</Text>
            <View style={styles.roleChip}><Text style={styles.roleChipText}>{user?.role?.toUpperCase()}</Text></View>
            <Text style={styles.profileEmail}>{user?.email}</Text>
            {user?.flat_info && <Text style={styles.profileFlat}>Flat: {user.flat_info.flat_number}</Text>}
          </View>

          {isAdmin && (
            <View style={styles.adminSection}>
              <Text style={styles.sectionLabel}>Admin Tools</Text>
              <TouchableOpacity testID="run-automation" style={styles.adminRow} onPress={handleRunAutomation}>
                <Ionicons name="flash-outline" size={20} color={Colors.brand.primary} />
                <View style={styles.adminRowInfo}>
                  <Text style={styles.adminRowTitle}>Run Automation</Text>
                  <Text style={styles.adminRowSub}>Check overdue, escalate complaints</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
              </TouchableOpacity>
              <TouchableOpacity testID="run-ai-analysis" style={styles.adminRow} onPress={async () => {
                try {
                  const res = await apiCall('/ai/analyze', { method: 'POST', body: JSON.stringify({ analysis_type: 'finance' }) });
                  Alert.alert('AI Finance Analysis', res.analysis?.substring(0, 500) || 'No analysis');
                } catch (e: any) { Alert.alert('Error', e.message); }
              }}>
                <Ionicons name="sparkles-outline" size={20} color={Colors.brand.accent} />
                <View style={styles.adminRowInfo}>
                  <Text style={styles.adminRowTitle}>AI Finance Analysis</Text>
                  <Text style={styles.adminRowSub}>Deep analysis powered by NVIDIA AI</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
              </TouchableOpacity>
              <TouchableOpacity testID="view-audit" style={styles.adminRow} onPress={async () => {
                try { const logs = await apiCall('/audit-logs'); Alert.alert('Audit Logs', `${logs.length} entries recorded`); }
                catch (e: any) { Alert.alert('Error', e.message); }
              }}>
                <Ionicons name="document-text-outline" size={20} color={Colors.brand.primary} />
                <View style={styles.adminRowInfo}>
                  <Text style={styles.adminRowTitle}>Audit Logs</Text>
                  <Text style={styles.adminRowSub}>View all system activity</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
              </TouchableOpacity>
            </View>
          )}

          <TouchableOpacity testID="logout-btn" style={styles.logoutBtn} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={20} color={Colors.state.error} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>

          {/* Logout Confirmation */}
          {showLogoutConfirm && (
            <View style={styles.logoutOverlay}>
              <View style={styles.logoutDialog}>
                <Text style={styles.logoutDialogTitle}>Logout</Text>
                <Text style={styles.logoutDialogMsg}>Are you sure you want to logout?</Text>
                <View style={styles.logoutDialogActions}>
                  <TouchableOpacity testID="cancel-logout-btn" style={styles.cancelBtn} onPress={() => setShowLogoutConfirm(false)}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity testID="confirm-logout-btn" style={[styles.confirmBtn, { backgroundColor: Colors.state.error }]} onPress={confirmLogout}>
                    <Text style={styles.confirmBtnText}>Logout</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg.default },
  flex: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  headerTitle: { fontSize: 26, fontWeight: '800', color: Colors.text.primary },
  sectionRow: { paddingHorizontal: 16, paddingVertical: 8, gap: 6 },
  sectionTab: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: Colors.bg.elevated, gap: 5 },
  sectionTabActive: { backgroundColor: Colors.brand.primary },
  sectionTabText: { fontSize: 13, fontWeight: '600', color: Colors.text.secondary },
  sectionTabTextActive: { color: '#fff' },
  // AI Chat
  chatScroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  aiWelcome: { alignItems: 'center', paddingVertical: 24 },
  aiIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.brand.secondary, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  aiWelcomeTitle: { fontSize: 22, fontWeight: '800', color: Colors.text.primary },
  aiWelcomeSub: { fontSize: 12, color: Colors.brand.accent, fontWeight: '600', marginTop: 2 },
  aiWelcomeText: { fontSize: 14, color: Colors.text.secondary, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 20 },
  insightBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.brand.primary, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 12, gap: 8, marginTop: 20 },
  insightBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  insightCard: { backgroundColor: Colors.bg.surface, borderRadius: 14, padding: 14, marginTop: 12, borderLeftWidth: 4, borderWidth: 1, borderColor: Colors.border.default, width: '100%' },
  insightTitle: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  insightAnalysis: { fontSize: 13, color: Colors.text.secondary, marginTop: 4, lineHeight: 18 },
  insightAction: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  quickPrompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20, justifyContent: 'center' },
  quickPrompt: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: Colors.bg.surface, borderRadius: 20, borderWidth: 1, borderColor: Colors.border.default },
  quickPromptText: { fontSize: 12, color: Colors.brand.primary, fontWeight: '600' },
  chatBubble: { marginBottom: 10, maxWidth: '85%', padding: 12, borderRadius: 16 },
  userBubble: { backgroundColor: Colors.brand.primary, alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  aiBubble: { backgroundColor: Colors.bg.surface, alignSelf: 'flex-start', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: Colors.border.default, flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap' },
  chatText: { fontSize: 14, color: Colors.text.primary, lineHeight: 20, flex: 1 },
  userChatText: { color: '#fff' },
  thinkingText: { fontSize: 13, color: Colors.text.tertiary, marginLeft: 8 },
  chatInputRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border.default, backgroundColor: Colors.bg.surface, gap: 8 },
  chatTextInput: { flex: 1, backgroundColor: Colors.bg.default, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: Colors.text.primary, maxHeight: 100, borderWidth: 1, borderColor: Colors.border.default },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.brand.primary, justifyContent: 'center', alignItems: 'center' },
  sendBtnDisabled: { backgroundColor: Colors.bg.elevated },
  // Lists
  listContent: { paddingHorizontal: 20, paddingBottom: 24 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  listCount: { fontSize: 14, color: Colors.text.secondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.brand.primary, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6, gap: 4 },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  card: { backgroundColor: Colors.bg.surface, borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: Colors.border.default },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  iconW: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: Colors.text.primary },
  cardMeta: { fontSize: 11, color: Colors.text.secondary, marginTop: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  actionSmall: { alignSelf: 'flex-end', marginTop: 8 },
  actionSmallText: { fontSize: 13, fontWeight: '600', color: Colors.brand.primary },
  // Inline form
  inlineForm: { backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, marginTop: 8, borderWidth: 1, borderColor: Colors.border.default },
  formInput: { backgroundColor: Colors.bg.default, borderWidth: 1, borderColor: Colors.border.default, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: Colors.text.primary, marginBottom: 8 },
  formRow: { flexDirection: 'row', gap: 8 },
  cancelBtn: { flex: 1, paddingVertical: 10, borderRadius: 50, backgroundColor: Colors.bg.elevated, alignItems: 'center' },
  cancelBtnText: { fontSize: 14, fontWeight: '600', color: Colors.text.secondary },
  confirmBtn: { flex: 1, paddingVertical: 10, borderRadius: 50, backgroundColor: Colors.brand.primary, alignItems: 'center' },
  confirmBtnText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  // Notifications
  markAll: { alignSelf: 'flex-end', paddingVertical: 6, marginBottom: 8 },
  markAllText: { fontSize: 13, fontWeight: '600', color: Colors.brand.primary },
  notifCard: { flexDirection: 'row', backgroundColor: Colors.bg.surface, borderRadius: 12, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: Colors.border.default, gap: 10, alignItems: 'flex-start' },
  notifUnread: { borderLeftWidth: 3, borderLeftColor: Colors.brand.primary },
  notifInfo: { flex: 1 },
  notifTitle: { fontSize: 13, fontWeight: '700', color: Colors.text.primary },
  notifMsg: { fontSize: 12, color: Colors.text.secondary, marginTop: 1 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: Colors.text.tertiary, marginTop: 12 },
  // Profile
  profileCard: { backgroundColor: Colors.bg.surface, borderRadius: 20, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: Colors.border.default, marginBottom: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.brand.primary, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  avatarText: { fontSize: 24, fontWeight: '800', color: '#fff' },
  profileName: { fontSize: 20, fontWeight: '800', color: Colors.text.primary },
  roleChip: { backgroundColor: Colors.brand.secondary, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8, marginTop: 4 },
  roleChipText: { fontSize: 11, fontWeight: '700', color: Colors.brand.primary, letterSpacing: 1 },
  profileEmail: { fontSize: 14, color: Colors.text.secondary, marginTop: 6 },
  profileFlat: { fontSize: 14, color: Colors.text.secondary, marginTop: 2 },
  adminSection: { marginBottom: 16 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: Colors.text.tertiary, letterSpacing: 0.5, marginBottom: 8 },
  adminRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bg.surface, borderRadius: 14, padding: 14, marginBottom: 6, borderWidth: 1, borderColor: Colors.border.default },
  adminRowInfo: { flex: 1, marginLeft: 12 },
  adminRowTitle: { fontSize: 14, fontWeight: '700', color: Colors.text.primary },
  adminRowSub: { fontSize: 11, color: Colors.text.secondary, marginTop: 1 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.state.errorBg, borderRadius: 50, paddingVertical: 14, gap: 8, marginTop: 8 },
  logoutText: { fontSize: 15, fontWeight: '600', color: Colors.state.error },
  // Logout dialog
  logoutOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', zIndex: 100 },
  logoutDialog: { backgroundColor: Colors.bg.surface, borderRadius: 20, padding: 24, width: '80%', maxWidth: 320, alignItems: 'center' },
  logoutDialogTitle: { fontSize: 18, fontWeight: '800', color: Colors.text.primary, marginBottom: 8 },
  logoutDialogMsg: { fontSize: 14, color: Colors.text.secondary, textAlign: 'center', marginBottom: 20 },
  logoutDialogActions: { flexDirection: 'row', gap: 12, width: '100%' },
});
