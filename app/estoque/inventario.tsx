import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAppStore } from '@/store/app-store';
import type { StockItemCategory } from '@/types/business';
import { normalizeText } from '@/utils/stock';

const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

type CategoryFilter = 'todos' | StockItemCategory;

const CATEGORY_LABEL: Record<CategoryFilter, string> = {
  todos: 'Todos',
  material: 'Materiais',
  ferragem: 'Ferragens',
  insumo: 'Insumos',
  ferramenta: 'Ferramentas',
  equipamento: 'Equipamentos',
};

export default function EstoqueInventarioScreen() {
  const router = useRouter();
  const { stockItems, inventorySessions, createInventorySession, upsertInventoryCount, finishInventorySession } =
    useAppStore();

  const [sessionName, setSessionName] = useState('');
  const [sessionCategory, setSessionCategory] = useState<CategoryFilter>('todos');
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    inventorySessions.find((item) => item.status === 'em_andamento')?.id ?? ''
  );
  const [search, setSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState(stockItems[0]?.id ?? '');
  const [countedQty, setCountedQty] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selectedSession = useMemo(
    () => inventorySessions.find((item) => item.id === selectedSessionId),
    [inventorySessions, selectedSessionId]
  );

  const filteredItems = useMemo(() => {
    const query = normalizeText(search);
    const category = selectedSession?.category ?? sessionCategory;
    const base = stockItems.filter((item) => (category === 'todos' ? true : item.category === category));
    if (!query) return base;
    return base.filter((item) => normalizeText(`${item.name} ${item.sku ?? ''}`).includes(query));
  }, [search, selectedSession?.category, sessionCategory, stockItems]);

  const selectedItem = useMemo(
    () =>
      stockItems.find((item) => item.id === selectedItemId) ??
      filteredItems[0] ??
      stockItems[0],
    [filteredItems, selectedItemId, stockItems]
  );

  const selectedItemCount = useMemo(() => {
    if (!selectedSession || !selectedItem) return undefined;
    return selectedSession.counts.find((item) => item.itemId === selectedItem.id);
  }, [selectedItem, selectedSession]);

  const divergenceSummary = useMemo(() => {
    if (!selectedSession) return { total: 0, divergent: 0 };
    const total = selectedSession.counts.length;
    const divergent = selectedSession.counts.filter((item) => item.difference !== 0).length;
    return { total, divergent };
  }, [selectedSession]);

  const openSessions = useMemo(
    () => inventorySessions.filter((item) => item.status === 'em_andamento'),
    [inventorySessions]
  );
  const finishedSessions = useMemo(
    () => inventorySessions.filter((item) => item.status === 'finalizado').slice(0, 3),
    [inventorySessions]
  );

  const createSession = () => {
    const id = createInventorySession({
      name: sessionName.trim() || `Inventario ${new Date().toLocaleDateString('pt-BR')}`,
      category: sessionCategory,
    });
    setSelectedSessionId(id);
    setSessionName('');
    setError('');
    setSuccess('Sessao criada.');
  };

  const confirmCount = () => {
    if (!selectedSession || selectedSession.status !== 'em_andamento') {
      setError('Selecione uma sessao em andamento.');
      return;
    }
    if (!selectedItem) {
      setError('Selecione um item.');
      return;
    }
    if (!Number.isFinite(countedQty) || countedQty < 0) {
      setError('Quantidade contada invalida.');
      return;
    }
    upsertInventoryCount({
      sessionId: selectedSession.id,
      itemId: selectedItem.id,
      countedQuantity: countedQty,
    });
    setError('');
    setSuccess('Contagem registrada.');
  };

  const finalizeSession = (applyAdjustments: boolean) => {
    if (!selectedSession || selectedSession.status !== 'em_andamento') {
      setError('Selecione uma sessao em andamento.');
      return;
    }
    finishInventorySession({ sessionId: selectedSession.id, applyAdjustments });
    setError('');
    setSuccess(applyAdjustments ? 'Inventario finalizado com ajustes.' : 'Inventario finalizado sem ajustes.');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ThemedView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.headerSection}>
            <View style={styles.topBar}>
              <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
                <IconSymbol size={26} name="chevron.left" color={TEXT} />
              </Pressable>
              <Pressable onPress={() => router.replace('/')}>
                <IconSymbol size={24} name="house.fill" color={TEXT} />
              </Pressable>
            </View>

            <View style={styles.brandRow}>
              <View style={styles.logoBox}>
                <Image
                  source={require('../../assets/images/logo-marcenaria.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
              <Pressable style={styles.topActionButton} onPress={() => router.push('/(tabs)/estoque')}>
                <ThemedText style={styles.topActionButtonText}>Ver estoque</ThemedText>
              </Pressable>
            </View>
          </View>

          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>INVENTARIO</ThemedText>
          <ThemedText style={styles.subtitle}>Sessoes com contagem e divergencia</ThemedText>

          <ThemedView style={styles.formCard}>
            <ThemedText style={styles.formTitle}>Nova sessao</ThemedText>
            <TextInput
              value={sessionName}
              onChangeText={setSessionName}
              placeholder="Nome da sessao"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <View style={styles.selectWrap}>
              {(Object.keys(CATEGORY_LABEL) as CategoryFilter[]).map((category) => (
                <Pressable
                  key={category}
                  style={[styles.selectButton, sessionCategory === category && styles.selectButtonActive]}
                  onPress={() => setSessionCategory(category)}>
                  <ThemedText style={styles.selectText}>{CATEGORY_LABEL[category]}</ThemedText>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.actionButton} onPress={createSession}>
              <ThemedText style={styles.actionButtonText}>Criar sessao</ThemedText>
            </Pressable>
          </ThemedView>

          <ThemedView style={styles.formCard}>
            <ThemedText style={styles.formTitle}>Sessoes em andamento</ThemedText>
            <View style={styles.selectWrap}>
              {openSessions.length === 0 ? (
                <ThemedText style={styles.itemText}>Nenhuma sessao aberta.</ThemedText>
              ) : (
                openSessions.map((session) => (
                  <Pressable
                    key={session.id}
                    style={[styles.selectButton, selectedSessionId === session.id && styles.selectButtonActive]}
                    onPress={() => setSelectedSessionId(session.id)}>
                    <ThemedText style={styles.selectText}>
                      {session.name} ({CATEGORY_LABEL[session.category]})
                    </ThemedText>
                  </Pressable>
                ))
              )}
            </View>
            {selectedSession ? (
              <View style={styles.summaryRow}>
                <View style={styles.summaryCard}>
                  <ThemedText style={styles.summaryValue}>{divergenceSummary.total}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Contados</ThemedText>
                </View>
                <View style={styles.summaryCard}>
                  <ThemedText style={styles.summaryValue}>{divergenceSummary.divergent}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Divergentes</ThemedText>
                </View>
              </View>
            ) : null}
          </ThemedView>

          {selectedSession ? (
            <ThemedView style={styles.formCard}>
              <ThemedText style={styles.formTitle}>Contagem</ThemedText>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Scanner/codigo ou nome do item"
                placeholderTextColor={MUTED}
                style={styles.input}
              />
              <View style={styles.selectWrap}>
                {filteredItems.slice(0, 10).map((item) => (
                  <Pressable
                    key={item.id}
                    style={[styles.selectButton, selectedItem?.id === item.id && styles.selectButtonActive]}
                    onPress={() => {
                      setSelectedItemId(item.id);
                      const existing = selectedSession.counts.find((count) => count.itemId === item.id);
                      setCountedQty(existing?.countedQuantity ?? item.currentQuantity);
                    }}>
                    <ThemedText style={styles.selectText}>
                      {item.name} (sist: {item.currentQuantity})
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
              <View style={styles.qtyRow}>
                <Pressable style={styles.qtyButton} onPress={() => setCountedQty((current) => Math.max(0, current - 1))}>
                  <ThemedText style={styles.qtyButtonText}>-</ThemedText>
                </Pressable>
                <ThemedText style={styles.qtyValue}>{countedQty}</ThemedText>
                <Pressable style={styles.qtyButton} onPress={() => setCountedQty((current) => current + 1)}>
                  <ThemedText style={styles.qtyButtonText}>+</ThemedText>
                </Pressable>
              </View>
              {selectedItem ? (
                <ThemedText style={styles.itemText}>Sistema: {selectedItem.currentQuantity}</ThemedText>
              ) : null}
              {selectedItemCount ? (
                <ThemedText style={selectedItemCount.difference === 0 ? styles.okText : styles.warningText}>
                  Divergencia: {selectedItemCount.difference > 0 ? '+' : ''}
                  {selectedItemCount.difference}
                </ThemedText>
              ) : null}
              <Pressable style={styles.actionButton} onPress={confirmCount}>
                <ThemedText style={styles.actionButtonText}>Confirmar contagem</ThemedText>
              </Pressable>
              <View style={styles.inlineActionRow}>
                <Pressable style={styles.actionButton} onPress={() => finalizeSession(false)}>
                  <ThemedText style={styles.actionButtonText}>Finalizar sem ajuste</ThemedText>
                </Pressable>
                <Pressable style={styles.actionButton} onPress={() => finalizeSession(true)}>
                  <ThemedText style={styles.actionButtonText}>Finalizar e aplicar ajuste</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          ) : null}

          {finishedSessions.length > 0 ? (
            <ThemedView style={styles.formCard}>
              <ThemedText style={styles.formTitle}>Ultimas sessoes finalizadas</ThemedText>
              {finishedSessions.map((session) => (
                <View key={session.id} style={styles.historyRow}>
                  <ThemedText style={styles.itemTitle}>{session.name}</ThemedText>
                  <ThemedText style={styles.itemText}>
                    {session.counts.length} itens contados - {CATEGORY_LABEL[session.category]}
                  </ThemedText>
                </View>
              ))}
            </ThemedView>
          ) : null}

          {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
          {success ? <ThemedText style={styles.successText}>{success}</ThemedText> : null}
        </ScrollView>
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  content: { padding: 16, gap: 12, paddingBottom: 30 },
  headerSection: {
    borderRadius: 16,
    padding: 10,
    backgroundColor: HEADER_SURFACE,
    borderWidth: 1,
    borderColor: '#D3DAE2',
    shadowColor: SHADOW_DARK,
    shadowOpacity: 0.95,
    shadowRadius: 9,
    shadowOffset: { width: 6, height: 6 },
    elevation: 4,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  brandRow: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoBox: {
    width: 96,
    height: 96,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7F9FC',
    borderWidth: 1,
    borderColor: '#D3DAE2',
  },
  logoImage: { width: '92%', height: '92%' },
  topActionButton: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#5B636E' },
  topActionButtonText: { color: '#F8FAFC', fontWeight: '700' },
  sectionDivider: { borderTopWidth: 1.5, borderTopColor: '#BDC5CF', marginTop: 2 },
  sectionTitle: { textAlign: 'center', color: TEXT, fontWeight: '800', letterSpacing: 0.8, fontSize: 24 },
  subtitle: { textAlign: 'center', color: MUTED },
  formCard: {
    borderRadius: 14,
    padding: 12,
    gap: 8,
    backgroundColor: BG,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  formTitle: { color: TEXT, fontWeight: '800', fontSize: 18 },
  input: {
    borderWidth: 1,
    borderColor: '#BFC5CC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: '#EDF0F4',
    color: TEXT,
  },
  selectWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectButton: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
  },
  selectButtonActive: { backgroundColor: '#C9D3E0' },
  selectText: { color: TEXT },
  actionButton: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#DDE2E8',
  },
  actionButtonText: { color: TEXT, fontWeight: '700' },
  summaryRow: { flexDirection: 'row', gap: 8 },
  summaryCard: {
    flex: 1,
    minWidth: 70,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#DDE2E8',
    alignItems: 'center',
  },
  summaryValue: { color: TEXT, fontWeight: '800', fontSize: 16 },
  summaryLabel: { color: MUTED, fontSize: 11, fontWeight: '700' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  qtyButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    backgroundColor: '#DDE2E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyButtonText: { color: TEXT, fontWeight: '800', fontSize: 18 },
  qtyValue: { color: TEXT, fontWeight: '800', fontSize: 20, minWidth: 40, textAlign: 'center' },
  inlineActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  historyRow: {
    borderWidth: 1,
    borderColor: '#D3DAE2',
    borderRadius: 10,
    padding: 8,
    backgroundColor: '#EDF0F4',
    gap: 2,
  },
  itemTitle: { color: TEXT, fontWeight: '700' },
  itemText: { color: MUTED },
  warningText: { color: '#C0392B', fontWeight: '700' },
  okText: { color: '#166534', fontWeight: '700' },
  errorText: { color: '#C0392B' },
  successText: { color: '#166534', fontWeight: '700' },
});
