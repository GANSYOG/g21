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

type Bill = { id: string; flat_number: string; bill_type: string; amount: number; paid_amount: number; due_date: string; status: string; description: string };
type Payment = { id: string; flat_number: string; amount: number; method: string; status: string; paid_by_name: string; created_at: string };
type Expense = { id: string; category: string; amount: number; vendor: string; description: string; status: string; created_by_name: string };

const TABS = ['Bills', 'Payments', 'Expenses'];

export default function FinanceScreen() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(0);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payModal, setPayModal] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [paying, setPaying] = useState(false);
  const [expenseModal, setExpenseModal] = useState(false);
  const [expForm, setExpForm] = useState({ category: 'maintenance', amount: '', vendor: '', description: '' });

  const fetchData = useCallback(async () => {
    try {
      const [b, p, e] = await Promise.all([
        apiCall('/finance/bills'),
        apiCall('/finance/payments'),
        apiCall('/finance/expenses'),
      ]);
      setBills(b || []);
      setPayments(p || []);
      setExpenses(e || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handlePay = async () => {
    if (!payModal || !payAmount) return;
    setPaying(true);
    try {
      await apiCall('/finance/payments', {
        method: 'POST',
        body: JSON.stringify({ bill_id: payModal.id, amount: parseFloat(payAmount), method: 'online' }),
      });
      setPayModal(null);
      setPayAmount('');
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setPaying(false); }
  };

  const handleCreateExpense = async () => {
    if (!expForm.amount || !expForm.vendor) return;
    try {
      await apiCall('/finance/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...expForm, amount: parseFloat(expForm.amount) }),
      });
      setExpenseModal(false);
      setExpForm({ category: 'maintenance', amount: '', vendor: '', description: '' });
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const handleApproveExpense = async (id: string) => {
    try {
      await apiCall(`/finance/expenses/${id}/approve`, { method: 'PUT' });
      fetchData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid': case 'completed': case 'approved': return { bg: Colors.state.successBg, text: Colors.state.success };
      case 'overdue': case 'rejected': return { bg: Colors.state.errorBg, text: Colors.state.error };
      case 'pending': case 'partial': return { bg: Colors.state.warningBg, text: Colors.state.warning };
      default: return { bg: Colors.bg.elevated, text: Colors.text.secondary };
    }
  };

  if (loading) return <SafeAreaView style={styles.container}><View style={styles.center}><ActivityIndicator size="large" color={Colors.brand.primary} /></View></SafeAreaView>;

  const isAdmin = user?.role === 'admin' || user?.role === 'committee';

  return (
    <SafeAreaView style={styles.container} testID="finance-screen">
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Finance</Text>
        {isAdmin && (
          <TouchableOpacity testID="add-expense-btn" style={styles.addBtn} onPress={() => setExpenseModal(true)}>
            <Ionicons name="add" size={20} color={Colors.text.inverse} />
            <Text style={styles.addBtnText}>Expense</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        {TABS.map((tab, i) => (
          <TouchableOpacity
            key={tab}
            testID={`finance-tab-${tab.toLowerCase()}`}
            style={[styles.tab, activeTab === i && styles.tabActive]}
            onPress={() => setActiveTab(i)}
          >
            <Text style={[styles.tabText, activeTab === i && styles.tabTextActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} tintColor={Colors.brand.primary} />}
      >
        {/* Bills Tab */}
        {activeTab === 0 && bills.map((bill) => {
          const sc = getStatusColor(bill.status);
          return (
            <View key={bill.id} style={styles.card} testID={`bill-card-${bill.id}`}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.cardTitle}>{bill.flat_number}</Text>
                  <Text style={styles.cardSub}>{bill.bill_type} • Due: {bill.due_date}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
                  <Text style={[styles.statusText, { color: sc.text }]}>{bill.status}</Text>
                </View>
              </View>
              <View style={styles.cardBody}>
                <View>
                  <Text style={styles.amountLabel}>Amount</Text>
                  <Text style={styles.amountValue}>₹{bill.amount.toLocaleString('en-IN')}</Text>
                </View>
                {bill.paid_amount > 0 && (
                  <View>
                    <Text style={styles.amountLabel}>Paid</Text>
                    <Text style={[styles.amountValue, { color: Colors.state.success }]}>₹{bill.paid_amount.toLocaleString('en-IN')}</Text>
                  </View>
                )}
                {bill.status !== 'paid' && (
                  <TouchableOpacity testID={`pay-bill-${bill.id}`} style={styles.payBtn} onPress={() => { setPayModal(bill); setPayAmount(String(bill.amount - bill.paid_amount)); }}>
                    <Text style={styles.payBtnText}>Pay Now</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}

        {/* Payments Tab */}
        {activeTab === 1 && payments.map((p) => (
          <View key={p.id} style={styles.card} testID={`payment-card-${p.id}`}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.cardTitle}>{p.flat_number} — ₹{p.amount.toLocaleString('en-IN')}</Text>
                <Text style={styles.cardSub}>{p.method} • {p.paid_by_name || 'N/A'}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: Colors.state.successBg }]}>
                <Text style={[styles.statusText, { color: Colors.state.success }]}>{p.status}</Text>
              </View>
            </View>
          </View>
        ))}

        {/* Expenses Tab */}
        {activeTab === 2 && expenses.map((exp) => {
          const sc = getStatusColor(exp.status);
          return (
            <View key={exp.id} style={styles.card} testID={`expense-card-${exp.id}`}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{exp.vendor}</Text>
                  <Text style={styles.cardSub}>{exp.category} • {exp.description}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
                  <Text style={[styles.statusText, { color: sc.text }]}>{exp.status}</Text>
                </View>
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.amountValue}>₹{exp.amount.toLocaleString('en-IN')}</Text>
                {exp.status === 'pending' && user?.role === 'admin' && (
                  <TouchableOpacity testID={`approve-expense-${exp.id}`} style={styles.approveBtn} onPress={() => handleApproveExpense(exp.id)}>
                    <Text style={styles.approveBtnText}>Approve</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })}

        {((activeTab === 0 && bills.length === 0) || (activeTab === 1 && payments.length === 0) || (activeTab === 2 && expenses.length === 0)) && (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={48} color={Colors.text.tertiary} />
            <Text style={styles.emptyText}>No {TABS[activeTab].toLowerCase()} found</Text>
          </View>
        )}
      </ScrollView>

      {/* Pay Modal */}
      <Modal visible={!!payModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Make Payment</Text>
            <Text style={styles.modalSub}>Bill: {payModal?.flat_number} - {payModal?.bill_type}</Text>
            <View style={styles.modalInput}>
              <Text style={styles.inputLabel}>AMOUNT (₹)</Text>
              <TextInput testID="payment-amount-input" style={styles.textInput} value={payAmount} onChangeText={setPayAmount} keyboardType="numeric" placeholder="Enter amount" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity testID="cancel-payment" style={styles.cancelBtn} onPress={() => setPayModal(null)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="confirm-payment" style={[styles.confirmBtn, paying && { opacity: 0.7 }]} onPress={handlePay} disabled={paying}>
                {paying ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.confirmBtnText}>Pay ₹{payAmount}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Expense Modal */}
      <Modal visible={expenseModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Expense</Text>
            <View style={styles.modalInput}>
              <Text style={styles.inputLabel}>CATEGORY</Text>
              <View style={styles.chipRow}>
                {['maintenance', 'repairs', 'utilities', 'security', 'cleaning'].map((c) => (
                  <TouchableOpacity key={c} style={[styles.chip, expForm.category === c && styles.chipActive]} onPress={() => setExpForm({ ...expForm, category: c })}>
                    <Text style={[styles.chipText, expForm.category === c && styles.chipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.modalInput}>
              <Text style={styles.inputLabel}>AMOUNT (₹)</Text>
              <TextInput testID="expense-amount-input" style={styles.textInput} value={expForm.amount} onChangeText={(v) => setExpForm({ ...expForm, amount: v })} keyboardType="numeric" placeholder="0" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.modalInput}>
              <Text style={styles.inputLabel}>VENDOR</Text>
              <TextInput testID="expense-vendor-input" style={styles.textInput} value={expForm.vendor} onChangeText={(v) => setExpForm({ ...expForm, vendor: v })} placeholder="Vendor name" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.modalInput}>
              <Text style={styles.inputLabel}>DESCRIPTION</Text>
              <TextInput testID="expense-desc-input" style={styles.textInput} value={expForm.description} onChangeText={(v) => setExpForm({ ...expForm, description: v })} placeholder="Optional description" placeholderTextColor={Colors.text.tertiary} />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setExpenseModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="submit-expense" style={styles.confirmBtn} onPress={handleCreateExpense}>
                <Text style={styles.confirmBtnText}>Add Expense</Text>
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
  tabBar: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 8, gap: 8 },
  tab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: Colors.bg.elevated },
  tabActive: { backgroundColor: Colors.brand.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: Colors.text.secondary },
  tabTextActive: { color: '#fff' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  card: { backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, marginBottom: 10, borderWidth: 1, borderColor: Colors.border.default },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  cardSub: { fontSize: 12, color: Colors.text.secondary, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  cardBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 },
  amountLabel: { fontSize: 11, color: Colors.text.tertiary, fontWeight: '600' },
  amountValue: { fontSize: 18, fontWeight: '800', color: Colors.text.primary },
  payBtn: { backgroundColor: Colors.brand.primary, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  payBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  approveBtn: { backgroundColor: Colors.state.success, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  approveBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, color: Colors.text.tertiary, marginTop: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: Colors.bg.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: Colors.text.primary, marginBottom: 4 },
  modalSub: { fontSize: 14, color: Colors.text.secondary, marginBottom: 20 },
  modalInput: { marginBottom: 16 },
  inputLabel: { fontSize: 11, fontWeight: '700', color: Colors.text.secondary, letterSpacing: 1, marginBottom: 8 },
  textInput: { backgroundColor: Colors.bg.default, borderWidth: 1, borderColor: Colors.border.default, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: Colors.text.primary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: Colors.bg.elevated, borderWidth: 1, borderColor: Colors.border.default },
  chipActive: { backgroundColor: Colors.brand.primary, borderColor: Colors.brand.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: Colors.text.secondary, textTransform: 'capitalize' },
  chipTextActive: { color: '#fff' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 50, backgroundColor: Colors.bg.elevated, alignItems: 'center' },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: Colors.text.secondary },
  confirmBtn: { flex: 1, paddingVertical: 14, borderRadius: 50, backgroundColor: Colors.brand.primary, alignItems: 'center' },
  confirmBtnText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
