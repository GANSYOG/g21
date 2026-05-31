import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { apiCall } from '../../src/utils/api';
import { Colors } from '../../src/utils/colors';

type Event = {
  id: string; flat_number: string; title: string; description: string;
  event_type: string; guests: number; start_time: string; end_time: string;
  status: string; risk_score: number; created_by_name: string;
};
type Notification = {
  id: string; title: string; message: string; type: string;
  read: boolean; created_at: string;
};

const SECTIONS = ['Events', 'Notifications', 'Profile'];

export default function MoreScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState(0);
  const [events, setEvents] = useState<Event[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ title: '', description: '', event_type: 'flat_event', guests: '', start_time: '', end_time: '' });

  const fetchData = useCallback(async () => {
    try {
      const [e, n] = await Promise.all([
        apiCall('/events'),
        apiCall('/notifications'),
      ]);
      setEvents(e || []);
      setNotifications(n || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleCreateEvent = async () => {
    if (!eventForm.title.trim()) { Alert.alert('Error', 'Event title is required'); return; }
    const flatInfo = user?.flat_info;
    try {
      await apiCall('/events', {
        method: 'POST',
        body: JSON.stringify({
          flat_id: flatInfo?.flat_id || '',
          flat_number: flatInfo?.flat_number || 'N/A',
          title: eventForm.title,
          description: eventForm.description,
          event_type: eventForm.event_type,
          guests: parseInt(eventForm.guests) || 0,
          start_time: eventForm.start_time || new Date().toISOString(),
          end_time: eventForm.end_time || '',
        }),
      });
      setShowEventForm(false);
      setEventForm({ title: '', description: '', event_type: 'flat_event', guests: '', start_time: '', end_time: '' });
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleApproveEvent = async (id: string) => {
    try {
      await apiCall(`/events/${id}/approve`, { method: 'PUT' });
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiCall('/notifications/read-all', { method: 'PUT' });
      fetchData();
    } catch (e: any) { console.error(e); }
  };

  const handleRunAutomation = async () => {
    try {
      const result = await apiCall('/automation/run', { method: 'POST' });
      Alert.alert('Automation Complete', result.results?.join('\n') || 'Done');
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => { await logout(); router.replace('/'); } },
    ]);
  };

  const getEventStatusColor = (s: string) => {
    switch (s) {
      case 'approved': return { bg: Colors.state.successBg, text: Colors.state.success };
      case 'rejected': return { bg: Colors.state.errorBg, text: Colors.state.error };
      default: return { bg: Colors.state.warningBg, text: Colors.state.warning };
    }
  };

  const getNotifIcon = (type: string): keyof typeof Ionicons.glyphMap => {
    switch (type) {
      case 'success': return 'checkmark-circle';
      case 'warning': return 'warning';
      case 'alert': return 'alert-circle';
      default: return 'information-circle';
    }
  };

  const getNotifColor = (type: string) => {
    switch (type) {
      case 'success': return Colors.state.success;
      case 'warning': return Colors.state.warning;
      case 'alert': return Colors.state.error;
      default: return Colors.state.info;
    }
  };

  const isAdmin = user?.role === 'admin' || user?.role === 'committee';

  if (loading) return <SafeAreaView style={styles.container}><View style={styles.center}><ActivityIndicator size="large" color={Colors.brand.primary} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} testID="more-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>More</Text>
      </View>

      {/* Section Tabs */}
      <View style={styles.tabBar}>
        {SECTIONS.map((s, i) => (
          <TouchableOpacity key={s} testID={`more-tab-${s.toLowerCase()}`} style={[styles.tab, activeSection === i && styles.tabActive]} onPress={() => setActiveSection(i)}>
            <Text style={[styles.tabText, activeSection === i && styles.tabTextActive]}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={Colors.brand.primary} />}
      >
        {/* EVENTS */}
        {activeSection === 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionCount}>{events.length} events</Text>
              <TouchableOpacity testID="add-event-btn" style={styles.addBtn} onPress={() => setShowEventForm(true)}>
                <Ionicons name="add" size={18} color="#fff" />
                <Text style={styles.addBtnText}>Create</Text>
              </TouchableOpacity>
            </View>
            {events.map((ev) => {
              const sc = getEventStatusColor(ev.status);
              return (
                <View key={ev.id} style={styles.card} testID={`event-card-${ev.id}`}>
                  <View style={styles.cardRow}>
                    <View style={[styles.eventIcon, { backgroundColor: sc.bg }]}>
                      <Ionicons name="calendar" size={20} color={sc.text} />
                    </View>
                    <View style={styles.cardInfo}>
                      <Text style={styles.cardTitle}>{ev.title}</Text>
                      <Text style={styles.cardMeta}>
                        {ev.flat_number} • {ev.event_type.replace('_', ' ')} • {ev.guests} guests
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
                      <Text style={[styles.statusText, { color: sc.text }]}>{ev.status}</Text>
                    </View>
                  </View>
                  {ev.description ? <Text style={styles.cardDesc} numberOfLines={2}>{ev.description}</Text> : null}
                  {ev.risk_score >= 2 && (
                    <View style={styles.riskBadge}>
                      <Ionicons name="warning" size={14} color={Colors.state.warning} />
                      <Text style={styles.riskText}>Risk Score: {ev.risk_score}/3</Text>
                    </View>
                  )}
                  {ev.status === 'pending' && isAdmin && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity testID={`approve-event-${ev.id}`} style={[styles.actionBtn, { backgroundColor: Colors.state.success }]} onPress={() => handleApproveEvent(ev.id)}>
                        <Ionicons name="checkmark" size={16} color="#fff" />
                        <Text style={styles.actionBtnText}>Approve</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
            {events.length === 0 && (
              <View style={styles.emptyState}>
                <Ionicons name="calendar-outline" size={48} color={Colors.text.tertiary} />
                <Text style={styles.emptyText}>No events</Text>
              </View>
            )}
          </>
        )}

        {/* NOTIFICATIONS */}
        {activeSection === 1 && (
          <>
            {notifications.filter(n => !n.read).length > 0 && (
              <TouchableOpacity testID="mark-all-read-btn" style={styles.markAllBtn} onPress={handleMarkAllRead}>
                <Text style={styles.markAllText}>Mark all as read</Text>
              </TouchableOpacity>
            )}
            {notifications.map((n) => (
              <View key={n.id} style={[styles.notifCard, !n.read && styles.notifUnread]} testID={`notif-${n.id}`}>
                <Ionicons name={getNotifIcon(n.type)} size={22} color={getNotifColor(n.type)} style={styles.notifIcon} />
                <View style={styles.notifContent}>
                  <Text style={styles.notifTitle}>{n.title}</Text>
                  <Text style={styles.notifMessage}>{n.message}</Text>
                </View>
              </View>
            ))}
            {notifications.length === 0 && (
              <View style={styles.emptyState}>
                <Ionicons name="notifications-off-outline" size={48} color={Colors.text.tertiary} />
                <Text style={styles.emptyText}>No notifications</Text>
              </View>
            )}
          </>
        )}

        {/* PROFILE */}
        {activeSection === 2 && (
          <>
            <View style={styles.profileCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{user?.name?.charAt(0) || 'U'}</Text>
              </View>
              <Text style={styles.profileName}>{user?.name}</Text>
              <Text style={styles.profileRole}>{user?.role?.toUpperCase()}</Text>
              <Text style={styles.profileEmail}>{user?.email}</Text>
              {user?.flat_info && <Text style={styles.profileFlat}>Flat: {user.flat_info.flat_number}</Text>}
            </View>

            {isAdmin && (
              <View style={styles.adminSection}>
                <Text style={styles.adminTitle}>Admin Tools</Text>
                <TouchableOpacity testID="run-automation-btn" style={styles.adminBtn} onPress={handleRunAutomation}>
                  <Ionicons name="flash-outline" size={20} color={Colors.brand.primary} />
                  <View style={styles.adminBtnContent}>
                    <Text style={styles.adminBtnTitle}>Run Automation</Text>
                    <Text style={styles.adminBtnSub}>Check overdue, escalate complaints</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
                </TouchableOpacity>
                <TouchableOpacity testID="view-audit-btn" style={styles.adminBtn} onPress={async () => {
                  try {
                    const logs = await apiCall('/audit-logs');
                    Alert.alert('Audit Logs', `${logs.length} log entries recorded`);
                  } catch (e: any) { Alert.alert('Error', e.message); }
                }}>
                  <Ionicons name="document-text-outline" size={20} color={Colors.brand.primary} />
                  <View style={styles.adminBtnContent}>
                    <Text style={styles.adminBtnTitle}>Audit Logs</Text>
                    <Text style={styles.adminBtnSub}>View all system activity</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity testID="logout-btn" style={styles.logoutBtn} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color={Colors.state.error} />
              <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* Event Modal */}
      <Modal visible={showEventForm} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Create Event</Text>
              <View style={styles.chipRow}>
                {['flat_event', 'society_event'].map((t) => (
                  <TouchableOpacity key={t} style={[styles.chip, eventForm.event_type === t && styles.chipActive]} onPress={() => setEventForm({ ...eventForm, event_type: t })}>
                    <Text style={[styles.chipText, eventForm.event_type === t && styles.chipTextActive]}>{t.replace('_', ' ')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>TITLE *</Text>
                <TextInput testID="event-title-input" style={styles.textInput} value={eventForm.title} onChangeText={(v) => setEventForm({ ...eventForm, title: v })} placeholder="Event title" placeholderTextColor={Colors.text.tertiary} />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>DESCRIPTION</Text>
                <TextInput testID="event-desc-input" style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]} value={eventForm.description} onChangeText={(v) => setEventForm({ ...eventForm, description: v })} placeholder="Event details" placeholderTextColor={Colors.text.tertiary} multiline />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>EXPECTED GUESTS</Text>
                <TextInput testID="event-guests-input" style={styles.textInput} value={eventForm.guests} onChangeText={(v) => setEventForm({ ...eventForm, guests: v })} placeholder="0" keyboardType="numeric" placeholderTextColor={Colors.text.tertiary} />
              </View>
              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowEventForm(false)}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity testID="submit-event" style={styles.confirmBtn} onPress={handleCreateEvent}>
                  <Text style={styles.confirmBtnText}>Create Event</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg.default },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  headerTitle: { fontSize: 26, fontWeight: '800', color: Colors.text.primary },
  tabBar: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 8, gap: 8 },
  tab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: Colors.bg.elevated },
  tabActive: { backgroundColor: Colors.brand.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: Colors.text.secondary },
  tabTextActive: { color: '#fff' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionCount: { fontSize: 14, color: Colors.text.secondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.brand.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, gap: 4 },
  addBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: Colors.border.default },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  eventIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  cardMeta: { fontSize: 12, color: Colors.text.secondary, marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  cardDesc: { fontSize: 13, color: Colors.text.secondary, marginTop: 8 },
  riskBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8, backgroundColor: Colors.state.warningBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: 'flex-start' },
  riskText: { fontSize: 12, fontWeight: '600', color: Colors.state.warning },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border.default },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, gap: 4 },
  actionBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: Colors.text.tertiary, marginTop: 12 },
  markAllBtn: { alignSelf: 'flex-end', paddingVertical: 6, paddingHorizontal: 12, marginBottom: 8 },
  markAllText: { fontSize: 13, fontWeight: '600', color: Colors.brand.primary },
  notifCard: { flexDirection: 'row', backgroundColor: Colors.bg.surface, borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: Colors.border.default },
  notifUnread: { borderLeftWidth: 3, borderLeftColor: Colors.brand.primary },
  notifIcon: { marginRight: 12, marginTop: 2 },
  notifContent: { flex: 1 },
  notifTitle: { fontSize: 14, fontWeight: '700', color: Colors.text.primary },
  notifMessage: { fontSize: 13, color: Colors.text.secondary, marginTop: 2 },
  profileCard: { backgroundColor: Colors.bg.surface, borderRadius: 20, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: Colors.border.default, marginBottom: 16 },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.brand.primary, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  avatarText: { fontSize: 28, fontWeight: '800', color: '#fff' },
  profileName: { fontSize: 22, fontWeight: '800', color: Colors.text.primary },
  profileRole: { fontSize: 12, fontWeight: '700', color: Colors.brand.primary, letterSpacing: 1, marginTop: 4, backgroundColor: Colors.brand.secondary, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8 },
  profileEmail: { fontSize: 14, color: Colors.text.secondary, marginTop: 8 },
  profileFlat: { fontSize: 14, color: Colors.text.secondary, marginTop: 4 },
  adminSection: { marginBottom: 16 },
  adminTitle: { fontSize: 14, fontWeight: '700', color: Colors.text.secondary, letterSpacing: 0.5, marginBottom: 8 },
  adminBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bg.surface, borderRadius: 14, padding: 16, marginBottom: 8, borderWidth: 1, borderColor: Colors.border.default },
  adminBtnContent: { flex: 1, marginLeft: 12 },
  adminBtnTitle: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  adminBtnSub: { fontSize: 12, color: Colors.text.secondary, marginTop: 1 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.state.errorBg, borderRadius: 50, paddingVertical: 16, gap: 8, marginTop: 8 },
  logoutText: { fontSize: 16, fontWeight: '600', color: Colors.state.error },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalScroll: { flexGrow: 1, justifyContent: 'flex-end' },
  modalContent: { backgroundColor: Colors.bg.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: Colors.text.primary, marginBottom: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: Colors.bg.elevated, borderWidth: 1, borderColor: Colors.border.default },
  chipActive: { backgroundColor: Colors.brand.primary, borderColor: Colors.brand.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.text.secondary, textTransform: 'capitalize' },
  chipTextActive: { color: '#fff' },
  inputGroup: { marginBottom: 14 },
  inputLabel: { fontSize: 11, fontWeight: '700', color: Colors.text.secondary, letterSpacing: 1, marginBottom: 6 },
  textInput: { backgroundColor: Colors.bg.default, borderWidth: 1, borderColor: Colors.border.default, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.text.primary },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 50, backgroundColor: Colors.bg.elevated, alignItems: 'center' },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: Colors.text.secondary },
  confirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 50, backgroundColor: Colors.brand.primary, alignItems: 'center' },
  confirmBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
