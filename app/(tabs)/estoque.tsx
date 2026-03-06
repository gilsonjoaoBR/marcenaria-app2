import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import type { StockAssetStatus, StockItemCategory, StockMovementType } from '@/types/business';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  getReservedByItemId,
  getStockSummary,
  isAssetCategory,
  isMaintenanceDue,
  normalizeText,
} from '@/utils/stock';

const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

type StockQuickFilter = 'todos' | 'alerta' | 'manutencao' | 'falta';
type StockCategoryFilter = 'todos' | StockItemCategory;
type NewItemKind = StockItemCategory;

type NewItemForm = {
  kind: NewItemKind;
  name: string;
  subcategory: string;
  unit: 'un' | 'm' | 'm2' | 'kit' | 'par';
  currentQuantity: string;
  minimumQuantity: string;
  location: string;
  supplier: string;
  averageCost: string;
  notes: string;
  brand: string;
  model: string;
  assetCode: string;
  assetStatus: StockAssetStatus;
  purchaseDate: string;
  lastMaintenanceAt: string;
  nextMaintenanceAt: string;
  responsible: string;
};

const EMPTY_NEW_ITEM_FORM: NewItemForm = {
  kind: 'material',
  name: '',
  subcategory: '',
  unit: 'un',
  currentQuantity: '',
  minimumQuantity: '',
  location: '',
  supplier: '',
  averageCost: '',
  notes: '',
  brand: '',
  model: '',
  assetCode: '',
  assetStatus: 'disponivel',
  purchaseDate: '',
  lastMaintenanceAt: '',
  nextMaintenanceAt: '',
  responsible: '',
};

const CATEGORY_LABEL: Record<StockItemCategory, string> = {
  material: 'Materiais',
  ferragem: 'Ferragens',
  insumo: 'Insumos',
  ferramenta: 'Ferramentas',
  equipamento: 'Equipamentos',
};

const ASSET_STATUS_LABEL: Record<StockAssetStatus, string> = {
  disponivel: 'Disponivel',
  em_uso: 'Em uso',
  em_manutencao: 'Em manutencao',
  danificado: 'Danificado',
  inativo: 'Inativo',
};

function formatDateInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parsePtBrDateToIso(value: string) {
  const [day, month, year] = value.split('/').map(Number);
  if (!day || !month || !year) return undefined;
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return undefined;
  if (date.getDate() !== day || date.getMonth() !== month - 1 || date.getFullYear() !== year) return undefined;
  return date.toISOString();
}

export default function EstoqueScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ action?: string }>();
  const { projects, stockItems, stockMovements, applyStockMovement, addStockItem } = useAppStore();

  const [movementType, setMovementType] = useState<StockMovementType>('entrada');
  const [selectedItemId, setSelectedItemId] = useState<string>(stockItems[0]?.id ?? '');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [quantity, setQuantity] = useState<string>('');
  const [stockSearch, setStockSearch] = useState('');
  const [stockQuickFilter, setStockQuickFilter] = useState<StockQuickFilter>('todos');
  const [stockCategoryFilter, setStockCategoryFilter] = useState<StockCategoryFilter>('todos');
  const [isCreatingItem, setIsCreatingItem] = useState(params.action === 'new-item');
  const [newItemForm, setNewItemForm] = useState<NewItemForm>(EMPTY_NEW_ITEM_FORM);
  const [movementError, setMovementError] = useState('');
  const [newItemError, setNewItemError] = useState('');

  useEffect(() => {
    if (params.action === 'new-item') {
      setIsCreatingItem(true);
    }
  }, [params.action]);

  useEffect(() => {
    if (stockItems.length === 0) {
      setSelectedItemId('');
      return;
    }
    if (!selectedItemId || !stockItems.some((item) => item.id === selectedItemId)) {
      setSelectedItemId(stockItems[0].id);
    }
  }, [selectedItemId, stockItems]);

  const selectedItem = stockItems.find((item) => item.id === selectedItemId);
  const suggestedPurchaseByItem = useMemo(
    () =>
      stockItems.reduce<Record<string, number>>((acc, item) => {
        if (item.currentQuantity > item.minimumQuantity) {
          acc[item.id] = 0;
          return acc;
        }
        const targetStock = item.minimumQuantity * 2;
        acc[item.id] = Math.max(0, targetStock - item.currentQuantity);
        return acc;
      }, {}),
    [stockItems]
  );
  const purchaseAlerts = useMemo(
    () =>
      stockItems
        .filter((item) => item.currentQuantity <= item.minimumQuantity)
        .map((item) => ({
          id: item.id,
          name: item.name,
          unit: item.unit,
          suggestedQuantity: suggestedPurchaseByItem[item.id] ?? 0,
        })),
    [stockItems, suggestedPurchaseByItem]
  );
  const reservedByProject = useMemo(() => {
    if (!selectedItemId) return [] as { projectId: string; projectName: string; quantity: number }[];
    const totals = stockMovements
      .filter((movement) => movement.itemId === selectedItemId && movement.type === 'reserva' && movement.projectId)
      .reduce<Record<string, number>>((acc, movement) => {
        const projectId = movement.projectId as string;
        acc[projectId] = (acc[projectId] ?? 0) + movement.quantity;
        return acc;
      }, {});

    return Object.entries(totals)
      .map(([projectId, quantity]) => ({
        projectId,
        projectName: projects.find((project) => project.id === projectId)?.title ?? 'Projeto removido',
        quantity,
      }))
      .sort((a, b) => b.quantity - a.quantity);
  }, [projects, selectedItemId, stockMovements]);
  const normalizedStockSearch = useMemo(
    () => normalizeText(stockSearch),
    [stockSearch]
  );

  const reservedByItemId = useMemo(() => getReservedByItemId(stockMovements), [stockMovements]);
  const stockSummary = useMemo(() => getStockSummary(stockItems, stockMovements), [stockItems, stockMovements]);

  const filteredStockItems = useMemo(() => {
    const base = stockItems.filter((item) => {
      const isAsset = isAssetCategory(item.category);
      const isLow = !isAsset && item.currentQuantity > 0 && item.currentQuantity <= item.minimumQuantity;
      const isOutOfStock = !isAsset && item.currentQuantity <= 0;
      const isMaintenance =
        isAsset &&
        (item.assetStatus === 'em_manutencao' ||
          (!!item.nextMaintenanceAt &&
            !Number.isNaN(new Date(item.nextMaintenanceAt).getTime()) &&
            new Date(item.nextMaintenanceAt).getTime() <= Date.now()));

      if (stockCategoryFilter !== 'todos' && item.category !== stockCategoryFilter) return false;
      if (stockQuickFilter === 'alerta' && !(isLow || isOutOfStock || isMaintenance)) return false;
      if (stockQuickFilter === 'manutencao' && !isMaintenance) return false;
      if (stockQuickFilter === 'falta' && !isOutOfStock) return false;
      if (!normalizedStockSearch) return true;

      const searchable = normalizeText(
        [
          item.name,
          item.subcategory ?? '',
          item.category ? CATEGORY_LABEL[item.category] : '',
          item.assetStatus ? ASSET_STATUS_LABEL[item.assetStatus] : '',
          item.location ?? '',
        ].join(' ')
      );
      return searchable.includes(normalizedStockSearch);
    });

    return [...base].sort((a, b) => {
      const aPriority = a.currentQuantity <= 0 ? 0 : a.currentQuantity <= a.minimumQuantity ? 1 : 2;
      const bPriority = b.currentQuantity <= 0 ? 0 : b.currentQuantity <= b.minimumQuantity ? 1 : 2;
      if (aPriority !== bPriority) return aPriority - bPriority;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }, [normalizedStockSearch, stockCategoryFilter, stockItems, stockQuickFilter]);

  const recentMovements = useMemo(() => {
    const stockItemNameById = stockItems.reduce<Record<string, string>>((acc, item) => {
      acc[item.id] = item.name;
      return acc;
    }, {});

    const filtered = stockMovements.filter((movement) => {
      if (!normalizedStockSearch) return true;
      const itemName = stockItemNameById[movement.itemId] ?? '';
      return itemName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(normalizedStockSearch);
    });

    return [...filtered].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 6);
  }, [normalizedStockSearch, stockItems, stockMovements]);

  const applyMovement = () => {
    if (!selectedItem) {
      setMovementError('Selecione um item.');
      return;
    }

    const parsedQuantity = Number(quantity.replace(',', '.'));
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setMovementError('Informe uma quantidade valida.');
      return;
    }

    if ((movementType === 'saida' || movementType === 'reserva') && parsedQuantity > selectedItem.currentQuantity) {
      setMovementError(`${movementType === 'reserva' ? 'Reserva' : 'Saida'} maior que o saldo atual.`);
      return;
    }
    if (movementType === 'reserva' && !selectedProjectId) {
      setMovementError('Selecione o projeto para reservar material.');
      return;
    }

    applyStockMovement({
      itemId: selectedItem.id,
      type: movementType,
      quantity: parsedQuantity,
      projectId: movementType === 'saida' || movementType === 'reserva' ? selectedProjectId || undefined : undefined,
    });

    setQuantity('');
    setMovementError('');
  };

  const updateNewItemField = <K extends keyof NewItemForm>(key: K, value: NewItemForm[K]) => {
    if (key === 'purchaseDate' || key === 'lastMaintenanceAt' || key === 'nextMaintenanceAt') {
      setNewItemForm((current) => ({ ...current, [key]: formatDateInput(String(value)) }));
      return;
    }
    setNewItemForm((current) => ({ ...current, [key]: value }));
  };

  const saveNewItem = () => {
    const name = newItemForm.name.trim();
    if (!name) {
      setNewItemError('Informe o nome do item.');
      return;
    }

    const isAsset = isAssetCategory(newItemForm.kind);
    const currentQuantity = isAsset ? 1 : Number(newItemForm.currentQuantity.replace(',', '.'));
    const minimumQuantity = isAsset ? 0 : Number(newItemForm.minimumQuantity.replace(',', '.'));
    const averageCostCents = newItemForm.averageCost
      ? Math.round(Number(newItemForm.averageCost.replace(',', '.')) * 100)
      : undefined;

    if (!isAsset && (!Number.isFinite(currentQuantity) || currentQuantity < 0)) {
      setNewItemError('Quantidade atual invalida.');
      return;
    }
    if (!isAsset && (!Number.isFinite(minimumQuantity) || minimumQuantity < 0)) {
      setNewItemError('Quantidade minima invalida.');
      return;
    }
    if (!isAsset && minimumQuantity > currentQuantity) {
      setNewItemError('Quantidade minima nao pode ser maior que a atual.');
      return;
    }

    addStockItem({
      name,
      category: newItemForm.kind,
      subcategory: newItemForm.subcategory.trim() || undefined,
      unit: isAsset ? 'un' : newItemForm.unit,
      currentQuantity: isAsset ? 1 : currentQuantity,
      minimumQuantity: isAsset ? 0 : minimumQuantity,
      averageCostCents: averageCostCents && Number.isFinite(averageCostCents) ? averageCostCents : undefined,
      location: newItemForm.location.trim() || undefined,
      supplier: newItemForm.supplier.trim() || undefined,
      notes: newItemForm.notes.trim() || undefined,
      brand: isAsset ? newItemForm.brand.trim() || undefined : undefined,
      model: isAsset ? newItemForm.model.trim() || undefined : undefined,
      assetCode: isAsset ? newItemForm.assetCode.trim() || undefined : undefined,
      assetStatus: isAsset ? newItemForm.assetStatus : undefined,
      purchaseDate: isAsset ? parsePtBrDateToIso(newItemForm.purchaseDate.trim()) : undefined,
      lastMaintenanceAt: isAsset ? parsePtBrDateToIso(newItemForm.lastMaintenanceAt.trim()) : undefined,
      nextMaintenanceAt: isAsset ? parsePtBrDateToIso(newItemForm.nextMaintenanceAt.trim()) : undefined,
      responsible: isAsset ? newItemForm.responsible.trim() || undefined : undefined,
    });

    setNewItemForm(EMPTY_NEW_ITEM_FORM);
    setIsCreatingItem(false);
    setNewItemError('');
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
              <View style={styles.headerActions}>
                <Pressable
                  style={styles.topActionButton}
                  onPress={() => {
                    setIsCreatingItem((current) => !current);
                    setNewItemError('');
                    setMovementError('');
                  }}>
                  <ThemedText style={styles.topActionButtonText}>
                    {isCreatingItem ? 'Fechar item' : 'Cadastrar item'}
                  </ThemedText>
                </Pressable>
                <Pressable style={styles.topActionButton} onPress={applyMovement}>
                  <ThemedText style={styles.topActionButtonText}>Entrada/Saida</ThemedText>
                </Pressable>
              </View>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>ESTOQUE</ThemedText>
          <ThemedText style={styles.subtitle}>Resumo operacional para marcenaria</ThemedText>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <ThemedText style={styles.summaryValue}>{stockSummary.totalItems}</ThemedText>
              <ThemedText style={styles.summaryLabel}>Total itens</ThemedText>
            </View>
            <View style={styles.summaryCard}>
              <ThemedText style={styles.summaryValue}>{stockSummary.lowStock}</ThemedText>
              <ThemedText style={styles.summaryLabel}>Baixo</ThemedText>
            </View>
            <View style={styles.summaryCard}>
              <ThemedText style={styles.summaryValue}>{stockSummary.outOfStock}</ThemedText>
              <ThemedText style={styles.summaryLabel}>Em falta</ThemedText>
            </View>
            <View style={styles.summaryCard}>
              <ThemedText style={styles.summaryValue}>{stockSummary.maintenance}</ThemedText>
              <ThemedText style={styles.summaryLabel}>Manutencao</ThemedText>
            </View>
          </View>
          <TextInput
            value={stockSearch}
            onChangeText={setStockSearch}
            placeholder="Buscar por nome do item"
            placeholderTextColor={MUTED}
            style={styles.input}
          />
          <View style={styles.quickFilterRow}>
            <Pressable
              style={[styles.quickFilterButton, stockCategoryFilter === 'todos' && styles.quickFilterButtonActive]}
              onPress={() => setStockCategoryFilter('todos')}>
              <ThemedText style={styles.actionButtonText}>Todos</ThemedText>
            </Pressable>
            {(['material', 'ferragem', 'insumo', 'ferramenta', 'equipamento'] as StockItemCategory[]).map((category) => (
              <Pressable
                key={category}
                style={[styles.quickFilterButton, stockCategoryFilter === category && styles.quickFilterButtonActive]}
                onPress={() => setStockCategoryFilter(category)}>
                <ThemedText style={styles.actionButtonText}>{CATEGORY_LABEL[category]}</ThemedText>
              </Pressable>
            ))}
          </View>
          <View style={styles.quickFilterRow}>
            <Pressable
              style={[styles.quickFilterButton, stockQuickFilter === 'todos' && styles.quickFilterButtonActive]}
              onPress={() => setStockQuickFilter('todos')}>
                <ThemedText style={styles.actionButtonText}>Todos</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.quickFilterButton, stockQuickFilter === 'alerta' && styles.quickFilterButtonActive]}
              onPress={() => setStockQuickFilter('alerta')}>
              <ThemedText style={styles.actionButtonText}>Alertas</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.quickFilterButton, stockQuickFilter === 'falta' && styles.quickFilterButtonActive]}
              onPress={() => setStockQuickFilter('falta')}>
              <ThemedText style={styles.actionButtonText}>Em falta</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.quickFilterButton, stockQuickFilter === 'manutencao' && styles.quickFilterButtonActive]}
              onPress={() => setStockQuickFilter('manutencao')}>
              <ThemedText style={styles.actionButtonText}>Manutencao</ThemedText>
            </Pressable>
          </View>

          {isCreatingItem ? (
            <ThemedView style={styles.formCard}>
              <ThemedText style={styles.formTitle}>Novo item</ThemedText>
              <View style={styles.selectWrap}>
                {(['material', 'ferragem', 'insumo', 'ferramenta', 'equipamento'] as StockItemCategory[]).map((category) => (
                  <Pressable
                    key={category}
                    style={[styles.selectButton, newItemForm.kind === category && styles.selectButtonActive]}
                    onPress={() => updateNewItemField('kind', category)}>
                    <ThemedText style={styles.selectText}>{CATEGORY_LABEL[category]}</ThemedText>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={newItemForm.name}
                onChangeText={(value) => updateNewItemField('name', value)}
                placeholder="Nome do item"
                placeholderTextColor={MUTED}
                style={styles.input}
              />
              <TextInput
                value={newItemForm.subcategory}
                onChangeText={(value) => updateNewItemField('subcategory', value)}
                placeholder="Subcategoria"
                placeholderTextColor={MUTED}
                style={styles.input}
              />
              <TextInput
                value={newItemForm.location}
                onChangeText={(value) => updateNewItemField('location', value)}
                placeholder="Localizacao"
                placeholderTextColor={MUTED}
                style={styles.input}
              />
              <TextInput
                value={newItemForm.notes}
                onChangeText={(value) => updateNewItemField('notes', value)}
                placeholder="Observacoes"
                placeholderTextColor={MUTED}
                multiline
                style={[styles.input, styles.notesInput]}
              />
              {isAssetCategory(newItemForm.kind) ? (
                <>
                  <TextInput
                    value={newItemForm.brand}
                    onChangeText={(value) => updateNewItemField('brand', value)}
                    placeholder="Marca"
                    placeholderTextColor={MUTED}
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.model}
                    onChangeText={(value) => updateNewItemField('model', value)}
                    placeholder="Modelo"
                    placeholderTextColor={MUTED}
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.assetCode}
                    onChangeText={(value) => updateNewItemField('assetCode', value)}
                    placeholder="Codigo interno / patrimonio"
                    placeholderTextColor={MUTED}
                    style={styles.input}
                  />
                  <ThemedText style={styles.formLabel}>Estado</ThemedText>
                  <View style={styles.selectWrap}>
                    {(['disponivel', 'em_uso', 'em_manutencao', 'danificado', 'inativo'] as StockAssetStatus[]).map((status) => (
                      <Pressable
                        key={status}
                        style={[styles.selectButton, newItemForm.assetStatus === status && styles.selectButtonActive]}
                        onPress={() => updateNewItemField('assetStatus', status)}>
                        <ThemedText style={styles.selectText}>{ASSET_STATUS_LABEL[status]}</ThemedText>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={newItemForm.purchaseDate}
                    onChangeText={(value) => updateNewItemField('purchaseDate', value)}
                    placeholder="Data compra (DD/MM/AAAA)"
                    placeholderTextColor={MUTED}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.lastMaintenanceAt}
                    onChangeText={(value) => updateNewItemField('lastMaintenanceAt', value)}
                    placeholder="Ultima manutencao (DD/MM/AAAA)"
                    placeholderTextColor={MUTED}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.nextMaintenanceAt}
                    onChangeText={(value) => updateNewItemField('nextMaintenanceAt', value)}
                    placeholder="Proxima manutencao (DD/MM/AAAA)"
                    placeholderTextColor={MUTED}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.responsible}
                    onChangeText={(value) => updateNewItemField('responsible', value)}
                    placeholder="Responsavel"
                    placeholderTextColor={MUTED}
                    style={styles.input}
                  />
                </>
              ) : (
                <>
                  <TextInput
                    value={newItemForm.supplier}
                    onChangeText={(value) => updateNewItemField('supplier', value)}
                    placeholder="Fornecedor"
                    placeholderTextColor={MUTED}
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.currentQuantity}
                    onChangeText={(value) => updateNewItemField('currentQuantity', value)}
                    placeholder="Quantidade atual"
                    placeholderTextColor={MUTED}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.minimumQuantity}
                    onChangeText={(value) => updateNewItemField('minimumQuantity', value)}
                    placeholder="Quantidade minima"
                    placeholderTextColor={MUTED}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />
                  <TextInput
                    value={newItemForm.averageCost}
                    onChangeText={(value) => updateNewItemField('averageCost', value)}
                    placeholder="Custo unitario (R$)"
                    placeholderTextColor={MUTED}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />
                </>
              )}
              <View style={styles.inlineActionRow}>
                <Pressable style={styles.actionButton} onPress={saveNewItem}>
                  <ThemedText style={styles.actionButtonText}>Salvar item</ThemedText>
                </Pressable>
                <Pressable
                  style={styles.actionButton}
                  onPress={() => {
                    setIsCreatingItem(false);
                    setNewItemForm(EMPTY_NEW_ITEM_FORM);
                  }}>
                  <ThemedText style={styles.actionButtonText}>Cancelar</ThemedText>
                </Pressable>
              </View>
              {newItemError ? <ThemedText style={styles.errorText}>{newItemError}</ThemedText> : null}
            </ThemedView>
          ) : null}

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
              <Pressable
                style={[styles.toggleButton, movementType === 'reserva' && styles.toggleButtonActive]}
                onPress={() => setMovementType('reserva')}>
                <ThemedText style={styles.toggleText}>Reserva</ThemedText>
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

            {movementType === 'saida' || movementType === 'reserva' ? (
              <>
                <ThemedText style={styles.formLabel}>
                  Projeto {movementType === 'reserva' ? '(obrigatorio)' : '(opcional)'}
                </ThemedText>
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

            {movementType === 'reserva' && reservedByProject.length > 0 ? (
              <View style={styles.reserveBlock}>
                <ThemedText style={styles.formLabel}>Reservas do item por projeto</ThemedText>
                {reservedByProject.map((item) => (
                  <ThemedText key={item.projectId} style={styles.itemText}>
                    {item.projectName}: {item.quantity}
                  </ThemedText>
                ))}
              </View>
            ) : null}

            {movementError ? <ThemedText style={styles.errorText}>{movementError}</ThemedText> : null}

            <Pressable style={styles.actionButton} onPress={applyMovement}>
              <ThemedText style={styles.actionButtonText}>Lancar movimentacao</ThemedText>
            </Pressable>
          </ThemedView>

          <ThemedText style={styles.blockTitle}>Itens em estoque</ThemedText>
          <ThemedText style={styles.resultCount}>{filteredStockItems.length} item(ns) listado(s)</ThemedText>
          {purchaseAlerts.length > 0 ? (
            <ThemedView style={styles.purchaseAlertCard}>
              <ThemedText style={styles.purchaseAlertTitle}>Alertas de compra sugerida</ThemedText>
              {purchaseAlerts.map((alert) => (
                <View key={alert.id} style={styles.purchaseAlertRow}>
                  <View style={styles.purchaseAlertTextWrap}>
                    <ThemedText style={styles.itemTitle}>{alert.name}</ThemedText>
                    <ThemedText style={styles.itemText}>
                      Sugerido: {alert.suggestedQuantity} {alert.unit}
                    </ThemedText>
                  </View>
                  <Pressable
                    style={styles.purchaseAlertButton}
                    onPress={() => {
                      setSelectedItemId(alert.id);
                      setMovementType('entrada');
                      setQuantity(String(alert.suggestedQuantity));
                    }}>
                    <ThemedText style={styles.purchaseAlertButtonText}>Usar</ThemedText>
                  </Pressable>
                </View>
              ))}
            </ThemedView>
          ) : null}
          {filteredStockItems.length === 0 ? (
            <ThemedView style={styles.emptyState}>
              <ThemedText style={styles.emptyStateTitle}>Nenhum item encontrado</ThemedText>
              <ThemedText style={styles.emptyStateText}>
                Ajuste os filtros ou a busca para localizar itens.
              </ThemedText>
              <Pressable
                style={styles.emptyCtaButton}
                onPress={() => {
                  setStockQuickFilter('todos');
                  setStockSearch('');
                }}>
                <ThemedText style={styles.emptyCtaText}>Limpar filtros</ThemedText>
              </Pressable>
            </ThemedView>
          ) : null}
          {filteredStockItems.map((item) => {
            const isAsset = isAssetCategory(item.category);
            const isLow = !isAsset && item.currentQuantity > 0 && item.currentQuantity <= item.minimumQuantity;
            const isOutOfStock = !isAsset && item.currentQuantity <= 0;
            const reservedQuantity = reservedByItemId[item.id] ?? 0;
            const isReserved = !isAsset && reservedQuantity > 0;
            const maintenanceDue = isAsset && isMaintenanceDue(item);
            return (
              <ThemedView key={item.id} style={styles.card}>
                <ThemedText style={styles.itemTitle}>{item.name}</ThemedText>
                <ThemedText style={styles.itemText}>
                  Categoria: {item.category ? CATEGORY_LABEL[item.category] : 'Nao definida'}
                </ThemedText>
                {item.subcategory ? <ThemedText style={styles.itemText}>Subcategoria: {item.subcategory}</ThemedText> : null}
                {item.location ? <ThemedText style={styles.itemText}>Localizacao: {item.location}</ThemedText> : null}
                <ThemedText style={styles.itemText}>
                  Saldo: {item.currentQuantity} {item.unit}
                </ThemedText>
                <ThemedText style={styles.itemText}>
                  Minimo: {item.minimumQuantity} {item.unit}
                </ThemedText>
                {isOutOfStock ? <ThemedText style={styles.warningText}>Status: Em falta</ThemedText> : null}
                {isLow ? <ThemedText style={styles.warningText}>Status: Estoque baixo</ThemedText> : null}
                {isReserved ? (
                  <ThemedText style={styles.itemText}>
                    Status: Reservado ({reservedQuantity} {item.unit})
                  </ThemedText>
                ) : null}
                {!isAsset && !isLow && !isOutOfStock && !isReserved ? (
                  <ThemedText style={styles.okText}>Status: OK</ThemedText>
                ) : null}
                {isAsset ? (
                  <>
                    <ThemedText style={styles.itemText}>
                      Estado: {ASSET_STATUS_LABEL[item.assetStatus ?? 'disponivel']}
                    </ThemedText>
                    {item.assetCode ? <ThemedText style={styles.itemText}>Codigo: {item.assetCode}</ThemedText> : null}
                    {item.responsible ? <ThemedText style={styles.itemText}>Responsavel: {item.responsible}</ThemedText> : null}
                    {maintenanceDue ? <ThemedText style={styles.warningText}>Manutencao vencida</ThemedText> : null}
                  </>
                ) : null}
                {!isAsset && (isLow || isOutOfStock) ? (
                  <ThemedText style={styles.itemText}>
                    Compra sugerida: {suggestedPurchaseByItem[item.id]} {item.unit}
                  </ThemedText>
                ) : null}
              </ThemedView>
            );
          })}

          <ThemedText style={styles.blockTitle}>Ultimas movimentacoes</ThemedText>
          {recentMovements.length === 0 ? (
            <ThemedView style={styles.emptyState}>
              <ThemedText style={styles.emptyStateTitle}>Sem movimentacoes recentes</ThemedText>
              <ThemedText style={styles.emptyStateText}>
                Nenhuma movimentacao encontrada para os filtros atuais.
              </ThemedText>
              <Pressable
                style={styles.emptyCtaButton}
                onPress={() => {
                  setStockSearch('');
                }}>
                <ThemedText style={styles.emptyCtaText}>Limpar busca</ThemedText>
              </Pressable>
            </ThemedView>
          ) : null}
          {recentMovements.map((movement) => {
            const itemName = stockItems.find((item) => item.id === movement.itemId)?.name ?? 'Item removido';
            return (
              <ThemedView key={movement.id} style={styles.card}>
                <ThemedText style={styles.itemTitle}>{itemName}</ThemedText>
                <ThemedText style={styles.itemText}>
                  {movement.type === 'entrada'
                    ? 'Entrada'
                    : movement.type === 'reserva'
                      ? 'Reserva'
                      : 'Saida'}
                  : {movement.quantity}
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
  headerActions: {
    gap: 8,
    alignItems: 'flex-end',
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
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryCard: {
    flexGrow: 1,
    minWidth: 70,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: '#DDE2E8',
    alignItems: 'center',
  },
  summaryValue: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 16,
  },
  summaryLabel: {
    color: MUTED,
    fontSize: 11,
    fontWeight: '700',
  },
  quickFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  quickFilterButton: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#DDE2E8',
  },
  quickFilterButtonActive: {
    backgroundColor: '#CBD5E1',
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
  reserveBlock: {
    gap: 4,
  },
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
  notesInput: {
    minHeight: 70,
    textAlignVertical: 'top',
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
  inlineActionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  blockTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 20,
    marginTop: 2,
  },
  resultCount: {
    color: TEXT,
    fontWeight: '700',
  },
  purchaseAlertCard: {
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#D3DAE2',
    backgroundColor: '#EDF0F4',
  },
  purchaseAlertTitle: {
    color: TEXT,
    fontWeight: '800',
  },
  purchaseAlertRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  purchaseAlertTextWrap: {
    flex: 1,
    gap: 2,
  },
  purchaseAlertButton: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#DDE2E8',
  },
  purchaseAlertButtonText: {
    color: TEXT,
    fontWeight: '700',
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
  okText: {
    color: '#166534',
    fontWeight: '700',
  },
  emptyState: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#D3DAE2',
    backgroundColor: BG,
  },
  emptyStateTitle: {
    color: TEXT,
    fontWeight: '800',
  },
  emptyStateText: {
    color: MUTED,
  },
  emptyCtaButton: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  emptyCtaText: {
    color: TEXT,
    fontWeight: '700',
  },
});

