import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import type { StockMovementType } from '@/types/business';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

export default function EstoqueScreen() {
  const router = useRouter();
  const { projects, stockItems, stockMovements, applyStockMovement } = useAppStore();

  const [movementType, setMovementType] = useState<StockMovementType>('entrada');
  const [selectedItemId, setSelectedItemId] = useState<string>(stockItems[0]?.id ?? '');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('');
  const [error, setError] = useState('');

  const selectedItem = stockItems.find((item) => item.id === selectedItemId);
  const recentMovements = useMemo(
    () => [...stockMovements].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 6),
    [stockMovements]
  );

  const applyMovement = () => {
    if (!selectedItem) {
      setError('Selecione um item.');
      return;
    }

    const parsedQuantity = Number(quantity.replace(',', '.'));
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setError('Informe uma quantidade valida.');
      return;
    }

    if (movementType === 'saida' && parsedQuantity > selectedItem.currentQuantity) {
      setError('Saida maior que o saldo atual.');
      return;
    }

    applyStockMovement({
      itemId: selectedItem.id,
      type: movementType,
      quantity: parsedQuantity,
      projectId: movementType === 'saida' ? selectedProjectId || undefined : undefined,
    });

    setQuantity('');
    setError('');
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
              <Pressable style={styles.topActionButton} onPress={applyMovement}>
                <ThemedText style={styles.topActionButtonText}>Lancar</ThemedText>
              </Pressable>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>ESTOQUE</ThemedText>
          <ThemedText style={styles.subtitle}>Entrada, saida e baixa por projeto</ThemedText>

          <ThemedView style={styles.formCard}>
            <ThemedText style={styles.formTitle}>Nova movimentacao</ThemedText>

            <View style={styles.toggleRow}>
              <Pressable
                style={[styles.toggleButton, movementType === 'entrada' && styles.toggleButtonActive]}
                onPress={() => setMovementType('entrada')}>
                <ThemedText style={styles.toggleText}>Entrada</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.toggleButton, movementType === 'saida' && styles.toggleButtonActive]}
                onPress={() => setMovementType('saida')}>
                <ThemedText style={styles.toggleText}>Saida</ThemedText>
              </Pressable>
            </View>

            <ThemedText style={styles.formLabel}>Item</ThemedText>
            <View style={styles.selectWrap}>
              {stockItems.map((item) => (
                <Pressable
                  key={item.id}
                  style={[styles.selectButton, item.id === selectedItemId && styles.selectButtonActive]}
                  onPress={() => setSelectedItemId(item.id)}>
                  <ThemedText style={styles.selectText}>{item.name}</ThemedText>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={quantity}
              onChangeText={setQuantity}
              placeholder="Quantidade"
              placeholderTextColor={MUTED}
              keyboardType="decimal-pad"
              style={styles.input}
            />

            {movementType === 'saida' ? (
              <>
                <ThemedText style={styles.formLabel}>Projeto (opcional)</ThemedText>
                <View style={styles.selectWrap}>
                  <Pressable
                    style={[styles.selectButton, !selectedProjectId && styles.selectButtonActive]}
                    onPress={() => setSelectedProjectId('')}>
                    <ThemedText style={styles.selectText}>Sem projeto</ThemedText>
                  </Pressable>
                  {projects.map((project) => (
                    <Pressable
                      key={project.id}
                      style={[
                        styles.selectButton,
                        selectedProjectId === project.id && styles.selectButtonActive,
                      ]}
                      onPress={() => setSelectedProjectId(project.id)}>
                      <ThemedText style={styles.selectText}>{project.title}</ThemedText>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}

            <Pressable style={styles.actionButton} onPress={applyMovement}>
              <ThemedText style={styles.actionButtonText}>Lancar movimentacao</ThemedText>
            </Pressable>
          </ThemedView>

          <ThemedText style={styles.blockTitle}>Itens em estoque</ThemedText>
          {stockItems.map((item) => {
            const isLow = item.currentQuantity <= item.minimumQuantity;
            return (
              <ThemedView key={item.id} style={styles.card}>
                <ThemedText style={styles.itemTitle}>{item.name}</ThemedText>
                <ThemedText style={styles.itemText}>
                  Saldo: {item.currentQuantity} {item.unit}
                </ThemedText>
                <ThemedText style={styles.itemText}>
                  Minimo: {item.minimumQuantity} {item.unit}
                </ThemedText>
                {isLow ? <ThemedText style={styles.warningText}>Estoque baixo</ThemedText> : null}
              </ThemedView>
            );
          })}

          <ThemedText style={styles.blockTitle}>Ultimas movimentacoes</ThemedText>
          {recentMovements.map((movement) => {
            const itemName = stockItems.find((item) => item.id === movement.itemId)?.name ?? 'Item removido';
            return (
              <ThemedView key={movement.id} style={styles.card}>
                <ThemedText style={styles.itemTitle}>{itemName}</ThemedText>
                <ThemedText style={styles.itemText}>
                  {movement.type === 'entrada' ? 'Entrada' : 'Saida'}: {movement.quantity}
                </ThemedText>
                <ThemedText style={styles.itemText}>
                  Data: {new Date(movement.occurredAt).toLocaleDateString('pt-BR')}
                </ThemedText>
              </ThemedView>
            );
          })}
        </ScrollView>
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BG,
  },
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 30,
  },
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
  brandRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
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
  logoImage: {
    width: '92%',
    height: '92%',
  },
  topActionButton: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#5B636E',
  },
  topActionButtonText: {
    color: '#F8FAFC',
    fontWeight: '700',
  },
  sectionDivider: {
    borderTopWidth: 1.5,
    borderTopColor: '#BDC5CF',
    marginTop: 2,
  },
  sectionTitle: {
    textAlign: 'center',
    color: TEXT,
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 24,
  },
  subtitle: {
    textAlign: 'center',
    color: MUTED,
  },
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
  formTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 18,
  },
  formLabel: {
    color: MUTED,
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toggleButton: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
  },
  toggleButtonActive: {
    backgroundColor: '#C9D3E0',
  },
  toggleText: {
    color: TEXT,
    fontWeight: '700',
  },
  selectWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  selectButton: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
  },
  selectButtonActive: {
    backgroundColor: '#C9D3E0',
  },
  selectText: {
    color: TEXT,
  },
  input: {
    borderWidth: 1,
    borderColor: '#BFC5CC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#EDF0F4',
    color: TEXT,
  },
  errorText: {
    color: '#C0392B',
  },
  actionButton: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#DDE2E8',
  },
  actionButtonText: {
    color: TEXT,
    fontWeight: '700',
  },
  blockTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 20,
    marginTop: 2,
  },
  card: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
    backgroundColor: BG,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  itemTitle: {
    color: TEXT,
    fontWeight: '800',
  },
  itemText: {
    color: MUTED,
  },
  warningText: {
    color: '#C0392B',
    fontWeight: '700',
  },
});

