import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { apiCall } from '../../src/utils/api';
import { Colors } from '../../src/utils/colors';

type Stats = {
  finance: {
    total_billed: number; total_collected: number; total_pending: number;
    total_bills: number; pending_bills: number; overdue_bills: number; paid_bills: number;
    funds: Record<string, number>; total_expenses: number; pending_expenses: number;
  };
  visitors: { today: number; active: number };
  complaints: { open: number; resolved: number };
  events: { upcoming: number; pending_approvals: number };
  defaulters: Array<{ flat_number: string; count: number; total_due: number }>;
  unread_notifications: number;
};

type Insight = {
  type: string; icon: string; title: string; message: string;
  action: string; priority: string;
};

export default function DashboardScreen() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [statsData, insightsData] = await Promise.all([
        apiCall('/dashboard/stats'),
        apiCall('/dashboard/insights'),
      ]);
      setStats(statsData);
      setInsights(insightsData || []);
    } catch (e) {
      console.error('Dashboard fetch error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const onRefresh = () => { setRefreshing(true); fetchData(); };

  const handleInsightAction = (action: string) => {
    switch (action) {
      case 'view_defaulters': case 'view_expenses': case 'view_expense_breakdown':
        router.push('/(tabs)/finance'); break;
      case 'view_complaints':
        router.push('/(tabs)/complaints'); break;
      case 'view_events':
        router.push('/(tabs)/more'); break;
    }
  };

  const getInsightIcon = (icon: string): keyof typeof Ionicons.glyphMap => {
    const map: Record<string, keyof typeof Ionicons.glyphMap> = {
      'alert-circle': 'alert-circle', 'cash': 'cash-outline',
      'clipboard-list': 'clipboard-outline', 'calendar': 'calendar-outline',
      'trending-up': 'trending-up', 'percent': 'analytics-outline',
    };
    return map[icon] || 'information-circle-outline';
  };

  const getInsightColor = (type: string) => {
    switch (type) {
      case 'alert': return { bg: Colors.state.errorBg, color: Colors.state.error };
      case 'warning': return { bg: Colors.state.warningBg, color: Colors.state.warning };
      case 'action': return { bg: Colors.state.infoBg, color: Colors.state.info };
      default: return { bg: Colors.brand.secondary, color: Colors.brand.primary };
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={Colors.brand.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const role = user?.role || 'resident';
  const greeting = `Hi, ${user?.name?.split(' ')[0] || 'User'}`;

  return (
    <SafeAreaView style={styles.container} testID="dashboard-screen">
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.brand.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.roleTag}>{role.toUpperCase()} • Green Valley Residency</Text>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity testID="notifications-btn" style={styles.notifBtn} onPress={() => router.push('/(tabs)/more')}>
              <Ionicons name="notifications-outline" size={22} color={Colors.text.primary} />
              {(stats?.unread_notifications || 0) > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{stats?.unread_notifications}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Actionable Insights */}
        {insights.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Action Required</Text>
            {insights.map((insight, i) => {
              const ic = getInsightColor(insight.type);
              return (
                <TouchableOpacity
                  key={i}
                  testID={`insight-${insight.action}`}
                  style={[styles.insightCard, { borderLeftColor: ic.color }]}
                  onPress={() => handleInsightAction(insight.action)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.insightIcon, { backgroundColor: ic.bg }]}>
                    <Ionicons name={getInsightIcon(insight.icon)} size={20} color={ic.color} />
                  </View>
                  <View style={styles.insightContent}>
                    <Text style={styles.insightTitle}>{insight.title}</Text>
                    <Text style={styles.insightMessage}>{insight.message}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.text.tertiary} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Finance Overview */}
        {stats && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Finance Overview</Text>
            <View style={styles.statsGrid}>
              <TouchableOpacity testID="stat-collected" style={[styles.statCard, styles.statCardWide]} onPress={() => router.push('/(tabs)/finance')}>
                <View style={[styles.statIconWrap, { backgroundColor: Colors.state.successBg }]}>
                  <Ionicons name="trending-up" size={20} color={Colors.state.success} />
                </View>
                <Text style={styles.statValue}>₹{(stats.finance.total_collected || 0).toLocaleString('en-IN')}</Text>
                <Text style={styles.statLabel}>Collected</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="stat-pending" style={[styles.statCard, styles.statCardWide]} onPress={() => router.push('/(tabs)/finance')}>
                <View style={[styles.statIconWrap, { backgroundColor: Colors.state.warningBg }]}>
                  <Ionicons name="time-outline" size={20} color={Colors.state.warning} />
                </View>
                <Text style={styles.statValue}>₹{(stats.finance.total_pending || 0).toLocaleString('en-IN')}</Text>
                <Text style={styles.statLabel}>Pending</Text>
              </TouchableOpacity>
            </View>

            {/* Fund Balances */}
            {Object.keys(stats.finance.funds || {}).length > 0 && (
              <View style={styles.fundsRow}>
                {Object.entries(stats.finance.funds).map(([type, balance]) => (
                  <View key={type} style={styles.fundChip}>
                    <Text style={styles.fundType}>{type}</Text>
                    <Text style={styles.fundBalance}>₹{(balance || 0).toLocaleString('en-IN')}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Quick Stats */}
        {stats && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Quick Overview</Text>
            <View style={styles.quickStatsGrid}>
              <TouchableOpacity testID="stat-visitors" style={styles.quickStatCard} onPress={() => router.push('/(tabs)/visitors')}>
                <Ionicons name="people" size={24} color={Colors.brand.primary} />
                <Text style={styles.quickStatValue}>{stats.visitors.active}</Text>
                <Text style={styles.quickStatLabel}>Active Visitors</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="stat-complaints" style={styles.quickStatCard} onPress={() => router.push('/(tabs)/complaints')}>
                <Ionicons name="chatbox-ellipses" size={24} color={Colors.state.warning} />
                <Text style={styles.quickStatValue}>{stats.complaints.open}</Text>
                <Text style={styles.quickStatLabel}>Open Issues</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="stat-events" style={styles.quickStatCard} onPress={() => router.push('/(tabs)/more')}>
                <Ionicons name="calendar" size={24} color={Colors.state.info} />
                <Text style={styles.quickStatValue}>{stats.events.upcoming}</Text>
                <Text style={styles.quickStatLabel}>Events</Text>
              </TouchableOpacity>
              <TouchableOpacity testID="stat-overdue" style={styles.quickStatCard} onPress={() => router.push('/(tabs)/finance')}>
                <Ionicons name="alert-circle" size={24} color={Colors.state.error} />
                <Text style={styles.quickStatValue}>{stats.finance.overdue_bills}</Text>
                <Text style={styles.quickStatLabel}>Overdue Bills</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Defaulters */}
        {stats && stats.defaulters && stats.defaulters.length > 0 && (role === 'admin' || role === 'committee') && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Top Defaulters</Text>
            {stats.defaulters.slice(0, 5).map((d, i) => (
              <View key={i} style={styles.defaulterRow}>
                <View style={styles.defaulterLeft}>
                  <Text style={styles.defaulterFlat}>{d.flat_number}</Text>
                  <Text style={styles.defaulterCount}>{d.count} overdue bill{d.count > 1 ? 's' : ''}</Text>
                </View>
                <Text style={styles.defaulterAmount}>₹{d.total_due.toLocaleString('en-IN')}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg.default },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingHorizontal: 20, paddingTop: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingTop: 8 },
  greeting: { fontSize: 26, fontWeight: '800', color: Colors.text.primary, letterSpacing: -0.5 },
  roleTag: { fontSize: 12, fontWeight: '600', color: Colors.text.tertiary, letterSpacing: 0.5, marginTop: 4 },
  headerRight: { flexDirection: 'row', gap: 8 },
  notifBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.bg.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: Colors.border.default },
  notifBadge: { position: 'absolute', top: -2, right: -2, backgroundColor: Colors.state.error, borderRadius: 10, minWidth: 18, height: 18, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  notifBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.text.primary, marginBottom: 12, letterSpacing: -0.3 },
  insightCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, marginBottom: 8, borderLeftWidth: 4, borderWidth: 1, borderColor: Colors.border.default },
  insightIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  insightContent: { flex: 1 },
  insightTitle: { fontSize: 15, fontWeight: '700', color: Colors.text.primary, marginBottom: 2 },
  insightMessage: { fontSize: 13, color: Colors.text.secondary },
  statsGrid: { flexDirection: 'row', gap: 12 },
  statCard: { backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.border.default },
  statCardWide: { flex: 1 },
  statIconWrap: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  statValue: { fontSize: 22, fontWeight: '800', color: Colors.text.primary, letterSpacing: -0.5 },
  statLabel: { fontSize: 12, fontWeight: '600', color: Colors.text.tertiary, marginTop: 2 },
  fundsRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  fundChip: { backgroundColor: Colors.brand.secondary, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minWidth: 100 },
  fundType: { fontSize: 11, fontWeight: '700', color: Colors.brand.primary, textTransform: 'capitalize', letterSpacing: 0.5 },
  fundBalance: { fontSize: 16, fontWeight: '700', color: Colors.text.primary, marginTop: 2 },
  quickStatsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  quickStatCard: { width: '47%' as any, backgroundColor: Colors.bg.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: Colors.border.default, alignItems: 'center' },
  quickStatValue: { fontSize: 28, fontWeight: '800', color: Colors.text.primary, marginTop: 8 },
  quickStatLabel: { fontSize: 12, color: Colors.text.secondary, fontWeight: '600', marginTop: 2, textAlign: 'center' },
  defaulterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: Colors.bg.surface, borderRadius: 12, padding: 14, marginBottom: 6, borderWidth: 1, borderColor: Colors.border.default },
  defaulterLeft: {},
  defaulterFlat: { fontSize: 15, fontWeight: '700', color: Colors.text.primary },
  defaulterCount: { fontSize: 12, color: Colors.text.secondary, marginTop: 2 },
  defaulterAmount: { fontSize: 16, fontWeight: '800', color: Colors.state.error },
});
