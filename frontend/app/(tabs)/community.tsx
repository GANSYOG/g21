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

type SubTab = 'parking' | 'staff' | 'vendors' | 'assets' | 'facilities' | 'complaints' | 'documents';

const SUB_TABS: { key: SubTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'complaints', label: 'Complaints', icon: 'chatbox-ellipses-outline' },
  { key: 'parking', label: 'Parking', icon: 'car-outline' },
  { key: 'facilities', label: 'Facilities', icon: 'fitness-outline' },
  { key: 'staff', label: 'Staff', icon: 'people-outline' },
  { key: 'vendors', label: 'Vendors', icon: 'briefcase-outline' },
  { key: 'assets', label: 'Assets', icon: 'cube-outline' },
  { key: 'documents', label: 'Docs', icon: 'document-text-outline' },
];

export default function CommunityScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SubTab>('complaints');
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState<Record<string, string>>({});

  const endpoints: Record<SubTab, string> = {
    parking: '/community/parking', staff: '/community/staff', vendors: '/community/vendors',
    assets: '/community/assets', facilities: '/community/facilities', complaints: '/complaints',
    documents: '/community/documents',
  };

  const fetchData = useCallback(async () => {
    try {
      const result = await apiCall(endpoints[activeTab]);
      setData(result || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, [activeTab]);

  useEffect(() => { setLoading(true); fetchData(); }, [fetchData]);

  const isAdmin = user?.role === 'admin' || user?.role === 'committee';

  const handleComplaintStatus = async (id: string, newStatus: string) => {
    try {
      await apiCall(`/complaints/${id}/status`, { method: 'PUT', body: JSON.stringify({ status: newStatus }) });
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleCreateComplaint = async () => {
    if (!formData.title?.trim()) { Alert.alert('Error', 'Title required'); return; }
    const flatInfo = user?.flat_info;
    try {
      await apiCall('/complaints', {
        method: 'POST',
        body: JSON.stringify({
          flat_id: flatInfo?.flat_id || '', flat_number: flatInfo?.flat_number || 'N/A',
          category: formData.category || 'other', title: formData.title,
          description: formData.description || '', priority: formData.priority || 'medium',
        }),
      });
      setShowForm(false); setFormData({}); fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleBookFacility = async (facilityId: string) => {
    try {
      const today = new Date().toISOString().split('T')[0];
      await apiCall('/community/bookings', {
        method: 'POST',
        body: JSON.stringify({ facility_id: facilityId, date: today, start_time: '10:00', end_time: '12:00', purpose: 'Booking' }),
      });
      Alert.alert('Success', 'Facility booked!');
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const getStatusColor = (s: string) => {
    if (['paid', 'completed', 'approved', 'resolved', 'closed', 'active'].includes(s)) return { bg: Colors.state.successBg, text: Colors.state.success };
    if (['overdue', 'rejected', 'retired', 'urgent'].includes(s)) return { bg: Colors.state.errorBg, text: Colors.state.error };
    if (['pending', 'partial', 'maintenance', 'in_progress', 'assigned'].includes(s)) return { bg: Colors.state.warningBg, text: Colors.state.warning };
    return { bg: Colors.bg.elevated, text: Colors.text.secondary };
  };

  const renderItem = (item: any, idx: number) => {
    switch (activeTab) {
      case 'complaints': {
        const sc = getStatusColor(item.status);
        const nextMap: Record<string, string> = { created: 'assigned', assigned: 'in_progress', in_progress: 'resolved' };
        return (
          <View key={item.id} style={styles.card} testID={`complaint-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: sc.bg }]}>
                <Ionicons name="chatbox-ellipses" size={18} color={sc.text} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardMeta}>{item.flat_number} • {item.category} • {item.priority}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: sc.bg }]}>
                <Text style={[styles.badgeText, { color: sc.text }]}>{item.status?.replace('_', ' ')}</Text>
              </View>
            </View>
            {isAdmin && nextMap[item.status] && (
              <TouchableOpacity style={styles.advanceBtn} onPress={() => handleComplaintStatus(item.id, nextMap[item.status])}>
                <Text style={styles.advanceBtnText}>{nextMap[item.status] === 'assigned' ? 'Assign' : nextMap[item.status] === 'in_progress' ? 'Start' : 'Resolve'}</Text>
                <Ionicons name="chevron-forward" size={14} color={Colors.brand.primary} />
              </TouchableOpacity>
            )}
          </View>
        );
      }
      case 'parking': {
        const sc = getStatusColor(item.status);
        return (
          <View key={item.id} style={styles.card} testID={`parking-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: sc.bg }]}>
                <Ionicons name={item.spot_type === 'bike' ? 'bicycle-outline' : item.spot_type === 'ev' ? 'flash-outline' : 'car-outline'} size={18} color={sc.text} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.spot_number}</Text>
                <Text style={styles.cardMeta}>{item.spot_type} • {item.flat_number || 'Unassigned'} {item.vehicle_number ? `• ${item.vehicle_number}` : ''}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: sc.bg }]}>
                <Text style={[styles.badgeText, { color: sc.text }]}>{item.status}</Text>
              </View>
            </View>
          </View>
        );
      }
      case 'staff':
        return (
          <View key={item.id} style={styles.card} testID={`staff-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: Colors.brand.secondary }]}>
                <Ionicons name="person" size={18} color={Colors.brand.primary} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardMeta}>{item.role} • {item.shift} shift • ₹{(item.salary || 0).toLocaleString('en-IN')}/mo</Text>
              </View>
            </View>
          </View>
        );
      case 'vendors':
        return (
          <View key={item.id} style={styles.card} testID={`vendor-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: Colors.state.infoBg }]}>
                <Ionicons name="briefcase" size={18} color={Colors.state.info} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardMeta}>{item.service_type} • {item.contact_person} • ₹{(item.contract_amount || 0).toLocaleString('en-IN')}/mo</Text>
              </View>
            </View>
          </View>
        );
      case 'assets': {
        const sc = getStatusColor(item.status);
        return (
          <View key={item.id} style={styles.card} testID={`asset-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: sc.bg }]}>
                <Ionicons name="cube" size={18} color={sc.text} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardMeta}>{item.category} • {item.location} • ₹{(item.purchase_cost || 0).toLocaleString('en-IN')}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: sc.bg }]}>
                <Text style={[styles.badgeText, { color: sc.text }]}>{item.status}</Text>
              </View>
            </View>
          </View>
        );
      }
      case 'facilities':
        return (
          <View key={item.id} style={styles.card} testID={`facility-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: Colors.state.successBg }]}>
                <Ionicons name="fitness" size={18} color={Colors.state.success} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.name}</Text>
                <Text style={styles.cardMeta}>{item.facility_type} • Cap: {item.capacity} • {item.timings}</Text>
                {item.booking_fee > 0 && <Text style={styles.cardMeta}>Fee: ₹{item.booking_fee}</Text>}
              </View>
              <TouchableOpacity style={styles.bookBtn} onPress={() => handleBookFacility(item.id)} testID={`book-${item.id}`}>
                <Text style={styles.bookBtnText}>Book</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      case 'documents':
        return (
          <View key={item.id} style={styles.card} testID={`doc-${item.id}`}>
            <View style={styles.cardRow}>
              <View style={[styles.iconWrap, { backgroundColor: Colors.state.infoBg }]}>
                <Ionicons name="document-text" size={18} color={Colors.state.info} />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardMeta}>{item.doc_type} • {item.category} • By {item.created_by_name || 'Admin'}</Text>
                {item.content ? <Text style={styles.cardDesc} numberOfLines={2}>{item.content}</Text> : null}
              </View>
            </View>
          </View>
        );
      default:
        return null;
    }
  };

  if (loading) return <SafeAreaView style={styles.container}><View style={styles.center}><ActivityIndicator size="large" color={Colors.brand.primary} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} testID="community-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Community</Text>
        {activeTab === 'complaints' && (
          <TouchableOpacity testID="add-complaint-btn" style={styles.addBtn} onPress={() => { setFormData({ category: 'other', priority: 'medium' }); setShowForm(true); }}>
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.addBtnText}>New</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Sub tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabRow}>
        {SUB_TABS.map((tab) => (
          <TouchableOpacity key={tab.key} testID={`community-tab-${tab.key}`} style={[styles.subTab, activeTab === tab.key && styles.subTabActive]} onPress={() => setActiveTab(tab.key)}>
            <Ionicons name={tab.icon} size={16} color={activeTab === tab.key ? '#fff' : Colors.text.secondary} />
            <Text style={[styles.subTabText, activeTab === tab.key && styles.subTabTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={Colors.brand.primary} />}
      >
        {data.map((item, idx) => renderItem(item, idx))}
        {data.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="folder-open-outline" size={48} color={Colors.text.tertiary} />
            <Text style={styles.emptyText}>No {activeTab} found</Text>
          </View>
        )}
      </ScrollView>

      {/* Complaint Form Modal */}
      <Modal visible={showForm && activeTab === 'complaints'} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>New Complaint</Text>
            <View style={styles.chipRow}>
              {['plumbing', 'electrical', 'cleanliness', 'noise', 'parking', 'security', 'other'].map((c) => (
                <TouchableOpacity key={c} style={[styles.chip, formData.category === c && styles.chipActive]} onPress={() => setFormData({ ...formData, category: c })}>
                  <Text style={[styles.chipText, formData.category === c && styles.chipTextActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>TITLE *</Text>
              <TextInput testID="complaint-title" style={styles.textInput} value={formData.title || ''} onChangeText={(v) => setFormData({ ...formData, title: v })} placeholder="Brief description" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>DETAILS</Text>
              <TextInput testID="complaint-desc" style={[styles.textInput, { height: 70, textAlignVertical: 'top' }]} value={formData.description || ''} onChangeText={(v) => setFormData({ ...formData, description: v })} placeholder="Detailed description" placeholderTextColor={Colors.text.tertiary} multiline />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowForm(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="submit-complaint" style={styles.confirmBtn} onPress={handleCreateComplaint}>
                <Text style={styles.confirmBtnText}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg.default },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  headerTitle: { fontSize: 26, fontWeight: '800', color: Colors.text.primary },
  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.brand.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, gap: 4 },
  addBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  subTabRow: { paddingHorizontal: 16, paddingBottom: 10, gap: 6 },
  subTab: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: Colors.bg.elevated, gap: 4 },
  subTabActive: { backgroundColor: Colors.brand.primary },
  subTabText: { fontSize: 12, fontWeight: '600', color: Colors.text.secondary },
  subTabTextActive: { color: '#fff' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  card: { backgroundColor: Colors.bg.surface, borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: Colors.border.default },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  iconWrap: { width: 38, height: 38, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: Colors.text.primary },
  cardMeta: { fontSize: 11, color: Colors.text.secondary, marginTop: 1 },
  cardDesc: { fontSize: 12, color: Colors.text.tertiary, marginTop: 4, lineHeight: 16 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  advanceBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 8, gap: 2 },
  advanceBtnText: { fontSize: 13, fontWeight: '600', color: Colors.brand.primary },
  bookBtn: { backgroundColor: Colors.brand.primary, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  bookBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: Colors.text.tertiary, marginTop: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: Colors.bg.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: Colors.text.primary, marginBottom: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.bg.elevated, borderWidth: 1, borderColor: Colors.border.default },
  chipActive: { backgroundColor: Colors.brand.primary, borderColor: Colors.brand.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.text.secondary, textTransform: 'capitalize' },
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
