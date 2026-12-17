import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../App';
import { visitRepository } from '../database/visitRepository';
import { mockSendVisit, syncVisits } from '../services/syncService';
import type { Visit } from '../types/visit';

const colors = { ink: '#172B3A', muted: '#71808A', navy: '#173F50', canvas: '#F4F7F6', border: '#E5ECEA', green: '#14805E', amber: '#B36A16', red: '#BD4B45' };
type Navigation = NativeStackNavigationProp<RootStackParamList, 'Today'>;

export default function TodayVisitsScreen() {
  const navigation = useNavigation<Navigation>();
  const insets = useSafeAreaInsets();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [online, setOnline] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      setVisits(await visitRepository.listToday());
    } catch {
      setError('Your visits could not be loaded. Please try again.');
    } finally { setLoading(false); }
  }, []);

  const synchronize = useCallback(async () => {
    if (!online || syncing) return;
    setSyncing(true);
    try {
      await syncVisits(visitRepository, mockSendVisit);
      await refresh();
    } catch {
      setError('Sync could not complete. Your visits remain saved on this device.');
    } finally {
      setSyncing(false);
    }
  }, [online, refresh, syncing]);

  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  useEffect(() => {
    const handleNetwork = (state: NetInfoState) => {
      const connected = Boolean(state.isConnected && state.isInternetReachable !== false);
      setOnline(connected);
      if (connected) {
        void syncVisits(visitRepository, mockSendVisit)
          .then(refresh)
          .catch(() => setError('Sync could not complete. Your visits remain saved on this device.'));
      }
    };
    const unsubscribe = NetInfo.addEventListener(handleNetwork);
    void NetInfo.fetch().then(handleNetwork);
    return unsubscribe;
  }, [refresh]);

  const pendingCount = visits.filter((item) => item.syncStatus !== 'synced').length;
  const renderVisit = ({ item }: { item: Visit }) => {
    const status = item.syncStatus;
    const label = status === 'synced' ? 'Synced' : status === 'failed' ? 'Failed' : 'Pending';
    const tone = status === 'synced' ? colors.green : status === 'failed' ? colors.red : colors.amber;
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.shopIcon}><Text style={styles.shopInitial}>{item.shopName.trim().charAt(0).toUpperCase()}</Text></View>
          <View style={styles.shopBlock}>
            <Text style={styles.shopName} numberOfLines={1}>{item.shopName}</Text>
            <Text style={styles.outcome}>{item.outcome}</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: `${tone}14` }]}><View style={[styles.statusDot, { backgroundColor: tone }]} /><Text style={[styles.statusText, { color: tone }]}>{label}</Text></View>
        </View>
        {item.photoUri ? <Image source={{ uri: item.photoUri }} style={styles.photoThumb} resizeMode="cover" accessibilityLabel="Shop front photo" /> : null}
        {item.note ? <Text style={styles.note} numberOfLines={2}>{item.note}</Text> : null}
        <View style={styles.cardFooter}><Text style={styles.timestamp}>{formatTime(item.createdAt)}</Text><Text style={styles.savedLabel}>Saved on this device</Text></View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <FlatList
        data={visits} keyExtractor={(item) => item.id} renderItem={renderVisit}
        contentContainerStyle={[styles.listContent, { paddingTop: insets.top + 18 }]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => { setLoading(true); void refresh(); }} tintColor={colors.navy} />}
        ListHeaderComponent={<>
          <View style={styles.headerRow}><View><Text style={styles.eyebrow}>FIELD JOURNAL</Text><Text style={styles.title}>Today’s visits</Text></View><View style={[styles.networkBadge, online ? styles.onlineBadge : styles.offlineBadge]}><View style={[styles.networkDot, { backgroundColor: online ? colors.green : colors.amber }]} /><Text style={styles.networkText}>{online ? 'Online' : online === false ? 'Offline' : 'Checking'}</Text></View></View>
          <View style={styles.summary}><View><Text style={styles.summaryNumber}>{visits.length}</Text><Text style={styles.summaryCaption}>{visits.length === 1 ? 'visit logged today' : 'visits logged today'}</Text></View><View style={styles.summaryDivider} /><View><Text style={styles.summaryNumber}>{pendingCount}</Text><Text style={styles.summaryCaption}>to sync</Text></View><Text style={styles.summaryMark}>✳</Text></View>
          <View style={styles.sectionRow}><Text style={styles.sectionTitle}>Visit log</Text><Pressable onPress={() => void synchronize()} disabled={!online || syncing || pendingCount === 0} accessibilityRole="button" style={({ pressed }) => [styles.retry, (!online || pendingCount === 0) && styles.disabled, pressed && styles.pressed]}><Text style={styles.retryText}>{syncing ? 'Syncing…' : '↻  Sync now'}</Text></Pressable></View>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </>}
        ListEmptyComponent={loading ? <View style={styles.empty}><ActivityIndicator color={colors.navy} /><Text style={styles.emptyTitle}>Loading visits</Text></View> : error ? <View style={styles.empty}><Text style={styles.emptyTitle}>Couldn’t load visits</Text><Text style={styles.emptyCopy}>{error}</Text><Pressable onPress={() => { setLoading(true); void refresh(); }} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : <View style={styles.empty}><View style={styles.emptyIcon}><Text style={styles.emptyGlyph}>⌖</Text></View><Text style={styles.emptyTitle}>A fresh start</Text><Text style={styles.emptyCopy}>Your visits will appear here. Log your first shop visit to get started.</Text></View>}
        ListFooterComponent={<View style={{ height: 104 }} />}
      />
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}><Pressable accessibilityRole="button" onPress={() => navigation.navigate('AddVisit')} style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}><Text style={styles.addIcon}>＋</Text><Text style={styles.addText}>Log a visit</Text></Pressable></View>
    </View>
  );
}

function formatTime(iso: string) { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas }, listContent: { paddingHorizontal: 22, flexGrow: 1 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }, eyebrow: { color: colors.green, fontSize: 10, letterSpacing: 2, fontWeight: '800', marginBottom: 8 }, title: { color: colors.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.7 },
  networkBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 20 }, onlineBadge: { backgroundColor: '#E4F3EB' }, offlineBadge: { backgroundColor: '#FFF1DE' }, networkDot: { height: 7, width: 7, borderRadius: 4, marginRight: 7 }, networkText: { color: colors.ink, fontWeight: '700', fontSize: 11 },
  summary: { backgroundColor: colors.navy, borderRadius: 20, padding: 21, flexDirection: 'row', alignItems: 'center', marginBottom: 28, overflow: 'hidden' }, summaryNumber: { color: '#FFFFFF', fontSize: 27, fontWeight: '800' }, summaryCaption: { color: '#C6D8DC', fontSize: 11, marginTop: 3 }, summaryDivider: { width: 1, height: 39, backgroundColor: '#52717B', marginHorizontal: 25 }, summaryMark: { color: '#95C4A9', fontSize: 48, position: 'absolute', right: 18, top: -2 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 }, sectionTitle: { fontWeight: '800', color: colors.ink, fontSize: 16 }, retry: { paddingHorizontal: 13, paddingVertical: 9, backgroundColor: '#E7F0EC', borderRadius: 10 }, retryText: { color: colors.green, fontSize: 11, fontWeight: '800' }, disabled: { opacity: 0.45 }, pressed: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  card: { backgroundColor: '#FFFFFF', borderRadius: 17, padding: 16, marginBottom: 11, borderWidth: 1, borderColor: colors.border }, cardTop: { flexDirection: 'row', alignItems: 'center' }, shopIcon: { width: 41, height: 41, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF2EF', marginRight: 11 }, shopInitial: { color: colors.green, fontWeight: '800', fontSize: 17 }, shopBlock: { flex: 1 }, shopName: { color: colors.ink, fontWeight: '800', fontSize: 14 }, outcome: { color: colors.muted, fontSize: 11, marginTop: 4 }, statusPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12 }, statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 }, statusText: { fontWeight: '800', fontSize: 10 }, photoThumb: { height: 92, width: 116, borderRadius: 10, marginTop: 12, backgroundColor: '#EAF2EF' }, note: { color: '#596B75', fontSize: 12, lineHeight: 18, marginTop: 12, marginLeft: 52 }, cardFooter: { borderTopWidth: 1, borderColor: '#F0F3F2', marginTop: 13, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between' }, timestamp: { color: colors.muted, fontSize: 10, fontWeight: '600' }, savedLabel: { color: '#87958F', fontSize: 10 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, paddingTop: 52 }, emptyIcon: { height: 60, width: 60, borderRadius: 20, backgroundColor: '#E5EFEB', alignItems: 'center', justifyContent: 'center', marginBottom: 15 }, emptyGlyph: { color: colors.green, fontSize: 30 }, emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' }, emptyCopy: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 19, marginTop: 7 }, errorText: { color: colors.red, fontSize: 12, marginBottom: 10 }, bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 22, paddingTop: 14, backgroundColor: '#F4F7F6EE' }, addButton: { height: 54, borderRadius: 15, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', elevation: 3 }, addIcon: { color: 'white', fontSize: 20, marginRight: 8, fontWeight: '600' }, addText: { color: 'white', fontSize: 14, fontWeight: '800' },
});
