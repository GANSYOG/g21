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

type Complaint = {
  id: string; flat_number: string; category: string; title: string;
  description: string; priority: string; status: string;
  assigned_to_name: string | null; created_by_name: string; created_at: string;
};

const STATUS_FLOW = ['created', 'assigned', 'in_progress', 'resolved', 'closed'];

export default function ComplaintsScreen() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ category: 'other', title: '', description: '', priority: 'medium' });
  const [filter, setFilter] = useState('all');

  const fetchComplaints = useCallback(async () => {
    try {
      const data = await apiCall('/complaints');
      setComplaints(data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetchComplaints(); }, [fetchComplaints]);

  const handleCreate = async () => {
    if (!form.title.trim()) { Alert.alert('Error', 'Title is required'); return; }
    const flatInfo = user?.flat_info;
    try {
      await apiCall('/complaints', {
        method: 'POST',
        body: JSON.stringify({
          flat_id: flatInfo?.flat_id || '',
          flat_number: flatInfo?.flat_number || 'N/A',
          ...form,
        }),
      });
      setShowAdd(false);
      setForm({ category: 'other', title: '', description: '', priority: 'medium' });
      fetchComplaints();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    try {
      await apiCall(`/complaints/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
      fetchComplaints();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const getPriorityColor = (p: string) => {
    switch (p) {
      case 'urgent': return Colors.state.error;
      case 'high': return Colors.state.warning;
      case 'medium': return Colors.state.info;
      default: return Colors.text.tertiary;
    }
  };

  const getStatusColor = (s: string) => {
    switch (s) {
      case 'resolved': case 'closed': return { bg: Colors.state.successBg, text: Colors.state.success };
      case 'in_progress': return { bg: Colors.state.infoBg, text: Colors.state.info };
      case 'assigned': return { bg: Colors.state.warningBg, text: Colors.state.warning };
      default: return { bg: Colors.bg.elevated, text: Colors.text.secondary };
    }
  };

  const getCategoryIcon = (c: string): keyof typeof Ionicons.glyphMap => {
    const map: Record<string, keyof typeof Ionicons.glyphMap> = {
      plumbing: 'water-outline', electrical: 'flash-outline',
      cleanliness: 'leaf-outline', noise: 'volume-high-outline',
      parking: 'car-outline', security: 'shield-outline',
    };
    return map[c] || 'help-circle-outline';
  };

  const filtered = filter === 'all' ? complaints : complaints.filter(c => c.status === filter);
  const isAdmin = user?.role === 'admin' || user?.role === 'committee';

  if (loading) return <SafeAreaView style={styles.container}><View style={styles.center}><ActivityIndicator size="large" color={Colors.brand.primary} /></View></SafeAreaView>;

  return (
    <SafeAreaView style={styles.container} testID="complaints-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Complaints</Text>
        <TouchableOpacity testID="add-complaint-btn" style={styles.addBtn} onPress={() => setShowAdd(true)}>
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.addBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {['all', 'created', 'assigned', 'in_progress', 'resolved'].map((f) => (
          <TouchableOpacity key={f} style={[styles.filterChip, filter === f && styles.filterChipActive]} onPress={() => setFilter(f)}>
            <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>
              {f === 'all' ? 'All' : f.replace('_', ' ')}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchComplaints(); }} tintColor={Colors.brand.primary} />}
      >
        {filtered.map((c) => {
          const sc = getStatusColor(c.status);
          const nextStatus = STATUS_FLOW[STATUS_FLOW.indexOf(c.status) + 1];
          return (
            <View key={c.id} style={styles.card} testID={`complaint-card-${c.id}`}>
              <View style={styles.cardTop}>
                <View style={[styles.catIcon, { backgroundColor: sc.bg }]}>
                  <Ionicons name={getCategoryIcon(c.category)} size={20} color={sc.text} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.cardTitle}>{c.title}</Text>
                  <Text style={styles.cardMeta}>
                    {c.flat_number} • {c.category} • By {c.created_by_name}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <View style={[styles.priorityDot, { backgroundColor: getPriorityColor(c.priority) }]} />
                  <Text style={[styles.priorityText, { color: getPriorityColor(c.priority) }]}>{c.priority}</Text>
                </View>
              </View>

              {c.description ? <Text style={styles.cardDesc} numberOfLines={2}>{c.description}</Text> : null}

              <View style={styles.cardBottom}>
                <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
                  <Text style={[styles.statusText, { color: sc.text }]}>{c.status.replace('_', ' ')}</Text>
                </View>
                {c.assigned_to_name && (
                  <Text style={styles.assignedText}>Assigned: {c.assigned_to_name}</Text>
                )}
                {isAdmin && nextStatus && nextStatus !== 'closed' && (
                  <TouchableOpacity
                    testID={`advance-complaint-${c.id}`}
                    style={styles.advanceBtn}
                    onPress={() => handleStatusChange(c.id, nextStatus)}
                  >
                    <Text style={styles.advanceBtnText}>
                      {nextStatus === 'assigned' ? 'Assign' : nextStatus === 'in_progress' ? 'Start' : 'Resolve'}
                    </Text>
                    <Ionicons name="chevron-forward" size={14} color={Colors.brand.primary} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}

        {filtered.length === 0 && (
          <View style={styles.emptyState}>
            <Ionicons name="chatbox-ellipses-outline" size={48} color={Colors.text.tertiary} />
            <Text style={styles.emptyText}>No complaints found</Text>
          </View>
        )}
      </ScrollView>

      {/* Add Complaint Modal */}
      <Modal visible={showAdd} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>New Complaint</Text>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>CATEGORY</Text>
              <View style={styles.chipRow}>
                {['plumbing', 'electrical', 'cleanliness', 'noise', 'parking', 'security', 'other'].map((c) => (
                  <TouchableOpacity key={c} style={[styles.chip, form.category === c && styles.chipActive]} onPress={() => setForm({ ...form, category: c })}>
                    <Text style={[styles.chipText, form.category === c && styles.chipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>PRIORITY</Text>
              <View style={styles.chipRow}>
                {['low', 'medium', 'high', 'urgent'].map((p) => (
                  <TouchableOpacity key={p} style={[styles.chip, form.priority === p && styles.chipActive]} onPress={() => setForm({ ...form, priority: p })}>
                    <Text style={[styles.chipText, form.priority === p && styles.chipTextActive]}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>TITLE *</Text>
              <TextInput testID="complaint-title-input" style={styles.textInput} value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} placeholder="Brief description" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>DETAILS</Text>
              <TextInput testID="complaint-desc-input" style={[styles.textInput, { height: 80, textAlignVertical: 'top' }]} value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} placeholder="Detailed description" placeholderTextColor={Colors.text.tertiary} multiline />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAdd(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="submit-complaint" style={styles.confirmBtn} onPress={handleCreate}>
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
  filterRow: { paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.bg.elevated },
  filterChipActive: { backgroundColor: Colors.brand.primary },
  filterChipText: { fontSize: 13, fontWeight: '600', color: Colors.text.secondary, textTransform: 'capitalize' },
  filterChipTextActive: { color: '#fff' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  card: { backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: Colors.border.default },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  catIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  cardMeta: { fontSize: 12, color: Colors.text.secondary, marginTop: 2 },
  priorityDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  priorityText: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  cardDesc: { fontSize: 13, color: Colors.text.secondary, marginTop: 8, lineHeight: 18 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border.default, gap: 8, flexWrap: 'wrap' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  assignedText: { fontSize: 12, color: Colors.text.secondary },
  advanceBtn: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto', gap: 2 },
  advanceBtnText: { fontSize: 13, fontWeight: '600', color: Colors.brand.primary },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: Colors.text.tertiary, marginTop: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: Colors.bg.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, maxHeight: '85%' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: Colors.text.primary, marginBottom: 16 },
  inputGroup: { marginBottom: 14 },
  inputLabel: { fontSize: 11, fontWeight: '700', color: Colors.text.secondary, letterSpacing: 1, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.bg.elevated, borderWidth: 1, borderColor: Colors.border.default },
  chipActive: { backgroundColor: Colors.brand.primary, borderColor: Colors.brand.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.text.secondary, textTransform: 'capitalize' },
  chipTextActive: { color: '#fff' },
  textInput: { backgroundColor: Colors.bg.default, borderWidth: 1, borderColor: Colors.border.default, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.text.primary },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 50, backgroundColor: Colors.bg.elevated, alignItems: 'center' },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: Colors.text.secondary },
  confirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 50, backgroundColor: Colors.brand.primary, alignItems: 'center' },
  confirmBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
