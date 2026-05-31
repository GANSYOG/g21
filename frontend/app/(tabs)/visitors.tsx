import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, Modal, TextInput, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { apiCall } from '../../src/utils/api';
import { Colors } from '../../src/utils/colors';

type Visitor = {
  id: string; flat_number: string; name: string; phone: string;
  visitor_type: string; purpose: string; status: string;
  entry_time: string | null; exit_time: string | null;
  created_by_name: string; created_at: string;
};

export default function VisitorsScreen() {
  const { user } = useAuth();
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', visitor_type: 'guest', purpose: '' });
  const [filter, setFilter] = useState('all');

  const fetchVisitors = useCallback(async () => {
    try {
      const data = await apiCall('/visitors');
      setVisitors(data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetchVisitors(); }, [fetchVisitors]);

  const handleAdd = async () => {
    if (!form.name.trim()) { Alert.alert('Error', 'Visitor name is required'); return; }
    const flatInfo = user?.flat_info;
    try {
      await apiCall('/visitors', {
        method: 'POST',
        body: JSON.stringify({
          flat_id: flatInfo?.flat_id || '',
          flat_number: flatInfo?.flat_number || 'N/A',
          name: form.name, phone: form.phone,
          visitor_type: form.visitor_type, purpose: form.purpose,
        }),
      });
      setShowAdd(false);
      setForm({ name: '', phone: '', visitor_type: 'guest', purpose: '' });
      fetchVisitors();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleAction = async (id: string, action: string) => {
    try {
      await apiCall(`/visitors/${id}/${action}`, { method: 'PUT' });
      fetchVisitors();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'checked_in': return { bg: Colors.state.successBg, color: Colors.state.success, icon: 'enter-outline' as const };
      case 'checked_out': return { bg: Colors.bg.elevated, color: Colors.text.tertiary, icon: 'exit-outline' as const };
      case 'rejected': return { bg: Colors.state.errorBg, color: Colors.state.error, icon: 'close-circle-outline' as const };
      default: return { bg: Colors.state.infoBg, color: Colors.state.info, icon: 'time-outline' as const };
    }
  };

  const getTypeIcon = (type: string): keyof typeof Ionicons.glyphMap => {
    switch (type) {
      case 'delivery': return 'cube-outline';
      case 'service': return 'construct-outline';
      case 'cab': return 'car-outline';
      default: return 'person-outline';
    }
  };

  const filtered = filter === 'all' ? visitors : visitors.filter(v => v.status === filter);
  const isGuard = user?.role === 'guard';

  if (loading) return <SafeAreaView style={styles.container}><View style={styles.center}><ActivityIndicator size="large" color={Colors.brand.primary} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} testID="visitors-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Visitors</Text>
        <TouchableOpacity testID="add-visitor-btn" style={styles.addBtn} onPress={() => setShowAdd(true)}>
          <Ionicons name="add" size={20} color={Colors.text.inverse} />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {/* Filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {['all', 'expected', 'checked_in', 'checked_out'].map((f) => (
          <TouchableOpacity key={f} style={[styles.filterChip, filter === f && styles.filterChipActive]} onPress={() => setFilter(f)}>
            <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>
              {f === 'all' ? 'All' : f.replace('_', ' ')}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchVisitors(); }} tintColor={Colors.brand.primary} />}
      >
        {filtered.map((v) => {
          const ss = getStatusStyle(v.status);
          return (
            <View key={v.id} style={styles.card} testID={`visitor-card-${v.id}`}>
              <View style={styles.cardRow}>
                <View style={[styles.typeIcon, { backgroundColor: ss.bg }]}>
                  <Ionicons name={getTypeIcon(v.visitor_type)} size={22} color={ss.color} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName}>{v.name}</Text>
                  <Text style={styles.cardMeta}>{v.flat_number} • {v.visitor_type} {v.purpose ? `• ${v.purpose}` : ''}</Text>
                  {v.phone ? <Text style={styles.cardPhone}>{v.phone}</Text> : null}
                </View>
                <View style={[styles.statusBadge, { backgroundColor: ss.bg }]}>
                  <Text style={[styles.statusText, { color: ss.color }]}>{v.status.replace('_', ' ')}</Text>
                </View>
              </View>

              {/* Action buttons */}
              {(v.status === 'expected') && (
                <View style={styles.actionRow}>
                  <TouchableOpacity testID={`checkin-${v.id}`} style={[styles.actionBtn, { backgroundColor: Colors.state.success }]} onPress={() => handleAction(v.id, 'checkin')}>
                    <Ionicons name="enter-outline" size={16} color="#fff" />
                    <Text style={styles.actionBtnText}>Check In</Text>
                  </TouchableOpacity>
                  <TouchableOpacity testID={`reject-visitor-${v.id}`} style={[styles.actionBtn, { backgroundColor: Colors.state.error }]} onPress={() => handleAction(v.id, 'reject')}>
                    <Ionicons name="close" size={16} color="#fff" />
                    <Text style={styles.actionBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              )}
              {v.status === 'checked_in' && (
                <View style={styles.actionRow}>
                  <TouchableOpacity testID={`checkout-${v.id}`} style={[styles.actionBtn, { backgroundColor: Colors.brand.primary }]} onPress={() => handleAction(v.id, 'checkout')}>
                    <Ionicons name="exit-outline" size={16} color="#fff" />
                    <Text style={styles.actionBtnText}>Check Out</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}

        {filtered.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={48} color={Colors.text.tertiary} />
            <Text style={styles.emptyText}>No visitors found</Text>
          </View>
        )}
      </ScrollView>

      {/* Add Visitor Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Visitor</Text>
            <View style={styles.chipRow}>
              {['guest', 'delivery', 'service', 'cab'].map((t) => (
                <TouchableOpacity key={t} style={[styles.chip, form.visitor_type === t && styles.chipActive]} onPress={() => setForm({ ...form, visitor_type: t })}>
                  <Text style={[styles.chipText, form.visitor_type === t && styles.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>NAME *</Text>
              <TextInput testID="visitor-name-input" style={styles.textInput} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="Visitor name" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PHONE</Text>
              <TextInput testID="visitor-phone-input" style={styles.textInput} value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} placeholder="Phone number" placeholderTextColor={Colors.text.tertiary} keyboardType="phone-pad" />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PURPOSE</Text>
              <TextInput testID="visitor-purpose-input" style={styles.textInput} value={form.purpose} onChangeText={(v) => setForm({ ...form, purpose: v })} placeholder="Purpose of visit" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAdd(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="submit-visitor" style={styles.confirmBtn} onPress={handleAdd}>
                <Text style={styles.confirmBtnText}>Add Visitor</Text>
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
  filterRow: { paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.bg.elevated },
  filterChipActive: { backgroundColor: Colors.brand.primary },
  filterChipText: { fontSize: 13, fontWeight: '600', color: Colors.text.secondary, textTransform: 'capitalize' },
  filterChipTextActive: { color: '#fff' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  card: { backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: Colors.border.default },
  cardRow: { flexDirection: 'row', alignItems: 'center' },
  typeIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  cardMeta: { fontSize: 12, color: Colors.text.secondary, marginTop: 2 },
  cardPhone: { fontSize: 12, color: Colors.text.tertiary, marginTop: 1 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border.default },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, gap: 4 },
  actionBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: Colors.text.tertiary, marginTop: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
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
