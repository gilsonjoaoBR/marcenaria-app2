import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAppStore } from '@/store/app-store';
import { normalizeText } from '@/utils/stock';

const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

export default function EstoqueSaidaScreen() {
  const router = useRouter();
  const { stockItems, applyStockMovement } = useAppStore();
  const [search, setSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState(stockItems[0]?.id ?? '');
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const filteredItems = useMemo(() => {
    const query = normalizeText(search);
    if (!query) return stockItems;
    return stockItems.filter((item) =>
      normalizeText(`${item.name} ${item.sku ?? ''}`).includes(query)
    );
  }, [search, stockItems]);

  const selectedItem =
    stockItems.find((item) => item.id === selectedItemId) ??
    filteredItems[0] ??
    stockItems[0];

  const confirmOut = () => {
    if (!selectedItem) {
      setError('Selecione um item.');
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError('Quantidade invalida.');
      return;
    }
    if (quantity > selectedItem.currentQuantity) {
      setError('Saida maior que saldo atual.');
      return;
    }
    applyStockMovement({
      itemId: selectedItem.id,
      type: 'saida',
      quantity,
    });
    setError('');
    setSuccess('Saida registrada com sucesso.');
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
          <ThemedText style={styles.sectionTitle}>SAIDA RAPIDA</ThemedText>
          <ThemedText style={styles.subtitle}>Scanner + quantidade + confirmar</ThemedText>

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Scanner/codigo ou nome do item"
            placeholderTextColor={MUTED}
            style={styles.input}
          />

          <View style={styles.selectWrap}>
            {filteredItems.slice(0, 8).map((item) => (
              <Pressable
                key={item.id}
                style={[styles.selectButton, selectedItem?.id === item.id && styles.selectButtonActive]}
                onPress={() => setSelectedItemId(item.id)}>
                <ThemedText style={styles.selectText}>
                  {item.name} ({item.currentQuantity} {item.unit})
                </ThemedText>
              </Pressable>
            ))}
          </View>

          <ThemedView style={styles.formCard}>
            <ThemedText style={styles.formTitle}>Quantidade</ThemedText>
            <View style={styles.qtyRow}>
              <Pressable style={styles.qtyButton} onPress={() => setQuantity((current) => Math.max(1, current - 1))}>
                <ThemedText style={styles.qtyButtonText}>-</ThemedText>
              </Pressable>
              <ThemedText style={styles.qtyValue}>{quantity}</ThemedText>
              <Pressable style={styles.qtyButton} onPress={() => setQuantity((current) => current + 1)}>
                <ThemedText style={styles.qtyButtonText}>+</ThemedText>
              </Pressable>
            </View>
            <Pressable style={styles.actionButton} onPress={confirmOut}>
              <ThemedText style={styles.actionButtonText}>Confirmar saida</ThemedText>
            </Pressable>
            {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
            {success ? <ThemedText style={styles.successText}>{success}</ThemedText> : null}
          </ThemedView>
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
  errorText: { color: '#C0392B' },
  successText: { color: '#166534', fontWeight: '700' },
});
