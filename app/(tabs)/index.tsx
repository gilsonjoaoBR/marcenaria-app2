import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { isProjectNearDue, isProjectOverdue } from '@/constants/project-rules';
import { useAppStore } from '@/store/app-store';
import { getStockSummary } from '@/utils/stock';

type HomeCard = {
  id: string;
  title: string;
  subtitle: string;
  icon:
    | 'calendar'
    | 'person.2.fill'
    | 'folder.fill'
    | 'shippingbox.fill'
    | 'house.fill'
    | 'paperplane.fill'
    | 'building.2.fill';
  route:
    | '/(tabs)/agenda'
    | '/(tabs)/clientes'
    | '/(tabs)/projetos'
    | '/(tabs)/estoque'
    | '/meu-negocio'
    | '/suporte';
  projectsSummary?: {
    active: number;
    inProduction: number;
    nearDue: number;
    overdue: number;
  };
  stockSummary?: {
    totalItems: number;
    lowStock: number;
    outOfStock: number;
    maintenance: number;
  };
};

type OperationItem = {
  id: string;
  label: string;
  value: number;
  route: '/(tabs)/agenda' | '/(tabs)/projetos' | '/(tabs)/estoque' | '/(tabs)/clientes';
};

type QuickAction = {
  id: string;
  label: string;
  route: '/(tabs)/clientes' | '/(tabs)/agenda' | '/(tabs)/projetos';
};

const SOFT_BG = '#E7EAEE';
const SOFT_TEXT = '#2C333A';
const SOFT_MUTED = '#6E7984';
const SOFT_SHADOW_DARK = '#C5CBD3';
const SOFT_SHADOW_LIGHT = '#FAFCFF';
const HOME_INSIGHTS_VISIBILITY_KEY = '@marcenaria_app:home_insights_visible';

export default function HomeScreen() {
  const router = useRouter();
  const [isInsightsVisible, setIsInsightsVisible] = useState(false);
  const { appointments, projects, stockItems, stockMovements, clients, inventorySessions } = useAppStore();

  useEffect(() => {
    const loadVisibilityPreference = async () => {
      try {
        const raw = await AsyncStorage.getItem(HOME_INSIGHTS_VISIBILITY_KEY);
        if (raw == null) return;
        setIsInsightsVisible(raw === 'true');
      } catch {
        // Mantem o default fechado se falhar leitura local.
      }
    };

    loadVisibilityPreference();
  }, []);

  const toggleInsightsVisibility = async () => {
    const nextValue = !isInsightsVisible;
    setIsInsightsVisible(nextValue);
    try {
      await AsyncStorage.setItem(HOME_INSIGHTS_VISIBILITY_KEY, String(nextValue));
    } catch {
      // Nao interrompe a UI se a persistencia falhar.
    }
  };

  const pendingBudgets = projects.filter((project) =>
    ['enviado', 'visualizado', 'negociacao'].includes(project.budgetStatus)
  ).length;
  const approvedBudgets = projects.filter((project) => project.budgetStatus === 'aprovado').length;
  const rejectedBudgets = projects.filter((project) =>
    ['reprovado', 'expirado'].includes(project.budgetStatus)
  ).length;
  const budgetsInPipeline = pendingBudgets + approvedBudgets + rejectedBudgets;
  const approvalRate =
    budgetsInPipeline > 0 ? Math.round((approvedBudgets / budgetsInPipeline) * 100) : 0;
  const averageTicketCents = approvedBudgets
    ? Math.round(
        projects
          .filter((project) => project.budgetStatus === 'aprovado' && project.budgetAmountCents)
          .reduce((sum, project) => sum + (project.budgetAmountCents ?? 0), 0) / approvedBudgets
      )
    : 0;
  const todayVisits = appointments.filter((appointment) => {
    const now = new Date();
    const date = new Date(appointment.scheduledAt);
    return (
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear()
    );
  }).length;
  const stockSummary = useMemo(() => getStockSummary(stockItems, stockMovements), [stockItems, stockMovements]);
  const lowStockItems = stockSummary.lowStock;
  const outOfStockItems = stockSummary.outOfStock;
  const openInventorySessions = inventorySessions.filter((item) => item.status === 'em_andamento').length;
  const activeProjects = projects.filter(
    (project) => project.status !== 'entregue' && project.status !== 'cancelado'
  );
  const deliveredProjects = projects.filter(
    (project) => project.status === 'entregue' && project.actualDeliveryDate
  );
  const avgDeliveryDays = deliveredProjects.length
    ? Math.round(
        deliveredProjects.reduce((acc, project) => {
          const start = new Date(project.createdAt).getTime();
          const end = new Date(project.actualDeliveryDate as string).getTime();
          if (Number.isNaN(start) || Number.isNaN(end) || end < start) return acc;
          return acc + Math.ceil((end - start) / (1000 * 60 * 60 * 24));
        }, 0) / deliveredProjects.length
      )
    : 0;
  const delayedDeliveries = deliveredProjects.filter((project) => {
    if (!project.estimatedDeliveryDate || !project.actualDeliveryDate) return false;
    return new Date(project.actualDeliveryDate).getTime() > new Date(project.estimatedDeliveryDate).getTime();
  }).length;
  const delayRate = deliveredProjects.length
    ? Math.round((delayedDeliveries / deliveredProjects.length) * 100)
    : 0;
  const inProduction = activeProjects.filter((project) => project.status === 'em_producao').length;
  const nearDue = activeProjects.filter((project) => isProjectNearDue(project.estimatedDeliveryDate)).length;
  const overdue = activeProjects.filter((project) => isProjectOverdue(project.estimatedDeliveryDate)).length;
  const overdueAppointments = appointments.filter(
    (appointment) =>
      appointment.status === 'agendado' && new Date(appointment.scheduledAt).getTime() < Date.now()
  ).length;
  const afterSalesOpen = projects.reduce((acc, project) => {
    const openCases = (project.afterSalesCases ?? []).filter((item) => item.status !== 'resolvido').length;
    return acc + openCases;
  }, 0);
  const followUpsOverdue = clients.filter((client) => {
    if (!client.nextActionAt) return false;
    const dueAt = new Date(client.nextActionAt).getTime();
    return !Number.isNaN(dueAt) && dueAt < Date.now();
  }).length;
  const followUpsToday = clients.filter((client) => {
    if (!client.nextActionAt) return false;
    const due = new Date(client.nextActionAt);
    if (Number.isNaN(due.getTime())) return false;
    const now = new Date();
    return (
      due.getDate() === now.getDate() &&
      due.getMonth() === now.getMonth() &&
      due.getFullYear() === now.getFullYear()
    );
  }).length;

  const operationItems: OperationItem[] = useMemo(
    () => [
      { id: 'hoje', label: 'Hoje', value: todayVisits, route: '/(tabs)/agenda' },
      { id: 'atrasos', label: 'Atrasos', value: overdueAppointments + overdue, route: '/(tabs)/agenda' },
      { id: 'followup-hoje', label: 'Follow-up hoje', value: followUpsToday, route: '/(tabs)/clientes' },
      { id: 'followup-atrasado', label: 'Follow-up atrasado', value: followUpsOverdue, route: '/(tabs)/clientes' },
      { id: 'garantia', label: 'Garantias abertas', value: afterSalesOpen, route: '/(tabs)/projetos' },
      { id: 'estoque', label: 'Estoque critico', value: lowStockItems, route: '/(tabs)/estoque' },
    ],
    [afterSalesOpen, followUpsOverdue, followUpsToday, lowStockItems, overdue, overdueAppointments, todayVisits]
  );
  const quickActions: QuickAction[] = useMemo(
    () => [
      { id: 'new-client', label: 'Novo cliente', route: '/(tabs)/clientes' },
      { id: 'new-visit', label: 'Nova visita', route: '/(tabs)/agenda' },
      { id: 'new-project', label: 'Novo projeto', route: '/(tabs)/projetos' },
    ],
    []
  );

  const cards: HomeCard[] = useMemo(
    () => [
      {
        id: 'agenda',
        title: 'Agenda',
        subtitle: `${todayVisits} visita(s) hoje`,
        icon: 'calendar',
        route: '/(tabs)/agenda',
      },
      {
        id: 'clientes',
        title: 'Clientes',
        subtitle: `${clients.length} cadastrado(s)`,
        icon: 'person.2.fill',
        route: '/(tabs)/clientes',
      },
      {
        id: 'projetos',
        title: 'Projetos',
        subtitle: 'Resumo operacional',
        icon: 'folder.fill',
        route: '/(tabs)/projetos',
        projectsSummary: {
          active: activeProjects.length,
          inProduction,
          nearDue,
          overdue,
        },
      },
      {
        id: 'estoque',
        title: 'Estoque',
        subtitle: 'Resumo operacional',
        icon: 'shippingbox.fill',
        route: '/(tabs)/estoque',
        stockSummary: {
          totalItems: stockSummary.totalItems,
          lowStock: lowStockItems,
          outOfStock: outOfStockItems,
          maintenance: openInventorySessions,
        },
      },
      {
        id: 'orcamentos',
        title: 'Orcamentos',
        subtitle: `${pendingBudgets} pendente(s)`,
        icon: 'paperplane.fill',
        route: '/(tabs)/projetos',
      },
      {
        id: 'visao',
        title: 'Painel',
        subtitle: 'Visao geral do negocio',
        icon: 'house.fill',
        route: '/(tabs)/agenda',
      },
      {
        id: 'meu-negocio',
        title: 'Meu negocio',
        subtitle: 'Cadastre sua empresa',
        icon: 'building.2.fill',
        route: '/meu-negocio',
      },
      {
        id: 'suporte',
        title: 'Suporte',
        subtitle: 'Fale com o responsavel',
        icon: 'paperplane.fill',
        route: '/suporte',
      },
    ],
    [
      activeProjects.length,
      clients.length,
      inProduction,
      lowStockItems,
      nearDue,
      outOfStockItems,
      pendingBudgets,
      stockSummary.totalItems,
      openInventorySessions,
      todayVisits,
      overdue,
    ]
  );

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <View style={styles.headerTextWrap}>
              <ThemedText style={styles.headerTitle}>Marcenaria Pro</ThemedText>
              <ThemedText style={styles.headerSubtitle}>Painel rapido e operacional</ThemedText>
            </View>
            <Pressable
              style={styles.eyeButton}
              onPress={toggleInsightsVisibility}>
              <IconSymbol name={isInsightsVisible ? 'eye.fill' : 'eye.slash.fill'} size={18} color={SOFT_TEXT} />
            </Pressable>
          </View>
        </View>
        {isInsightsVisible ? (
          <View style={styles.kpiWrap}>
            <ThemedText style={styles.kpiTitle}>Comercial</ThemedText>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiItem}>
                <ThemedText style={styles.kpiValue}>{pendingBudgets}</ThemedText>
                <ThemedText style={styles.kpiLabel}>Orc. pendentes</ThemedText>
              </View>
              <View style={styles.kpiItem}>
                <ThemedText style={styles.kpiValue}>{approvalRate}%</ThemedText>
                <ThemedText style={styles.kpiLabel}>Taxa aprovacao</ThemedText>
              </View>
              <View style={styles.kpiItem}>
                <ThemedText style={styles.kpiValue}>
                  {(averageTicketCents / 100).toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL',
                    maximumFractionDigits: 0,
                  })}
                </ThemedText>
                <ThemedText style={styles.kpiLabel}>Ticket medio</ThemedText>
              </View>
            </View>
            <View style={styles.quickActionsRow}>
              {quickActions.map((action) => (
                <Pressable key={action.id} style={styles.quickActionButton} onPress={() => router.push(action.route)}>
                  <ThemedText style={styles.quickActionText}>{action.label}</ThemedText>
                </Pressable>
              ))}
            </View>
            <ThemedText style={styles.kpiHint}>
              Prazo medio entrega: {avgDeliveryDays || 0}d • Atraso: {delayRate}%
            </ThemedText>
          </View>
        ) : null}
        {isInsightsVisible ? (
          <View style={styles.operationWrap}>
            <ThemedText style={styles.operationTitle}>Operacao do Dia</ThemedText>
            <View style={styles.operationGrid}>
              {operationItems.map((item) => (
                <Pressable key={item.id} style={styles.operationItem} onPress={() => router.push(item.route)}>
                  <ThemedText style={styles.operationValue}>{item.value}</ThemedText>
                  <ThemedText style={styles.operationLabel}>{item.label}</ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.grid}>
          {cards.map((card) => (
            <Pressable key={card.id} style={styles.cardOuter} onPress={() => router.push(card.route)}>
              <View style={styles.cardHighlight} />
              <View
                style={[
                  styles.card,
                  isInsightsVisible && (card.id === 'projetos' || card.id === 'estoque') && styles.projectsCard,
                ]}>
                <IconSymbol name={card.icon} size={28} color={SOFT_TEXT} />
                <ThemedText style={styles.cardTitle}>{card.title}</ThemedText>
                {isInsightsVisible ? <ThemedText style={styles.cardSubtitle}>{card.subtitle}</ThemedText> : null}
                {isInsightsVisible && card.projectsSummary ? (
                  <>
                    <View style={styles.projectsSummaryWrap}>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Ativos</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.projectsSummary.active}</ThemedText>
                      </View>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Em producao</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.projectsSummary.inProduction}</ThemedText>
                      </View>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Prazo proximo</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.projectsSummary.nearDue}</ThemedText>
                      </View>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Atrasados</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.projectsSummary.overdue}</ThemedText>
                      </View>
                    </View>
                  </>
                ) : null}
                {isInsightsVisible && card.stockSummary ? (
                  <>
                    <View style={styles.projectsSummaryWrap}>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Total itens</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.stockSummary.totalItems}</ThemedText>
                      </View>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Estoque baixo</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.stockSummary.lowStock}</ThemedText>
                      </View>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Em falta</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.stockSummary.outOfStock}</ThemedText>
                      </View>
                      <View style={styles.projectsSummaryRow}>
                        <ThemedText style={styles.projectsSummaryLabel}>Inventario aberto</ThemedText>
                        <ThemedText style={styles.projectsSummaryValue}>{card.stockSummary.maintenance}</ThemedText>
                      </View>
                    </View>
                    <View style={styles.stockActionsRow}>
                      <Pressable
                        style={styles.stockActionButton}
                        onPress={() => router.push('/estoque/entrada')}>
                        <ThemedText style={styles.stockActionText}>Entrada</ThemedText>
                      </Pressable>
                      <Pressable
                        style={styles.stockActionButton}
                        onPress={() => router.push('/estoque/saida')}>
                        <ThemedText style={styles.stockActionText}>Saida</ThemedText>
                      </Pressable>
                    </View>
                    <View style={styles.stockActionsRow}>
                      <Pressable
                        style={styles.stockActionButton}
                        onPress={() => router.push('/estoque/inventario')}>
                        <ThemedText style={styles.stockActionText}>Inventario</ThemedText>
                      </Pressable>
                      <Pressable
                        style={styles.stockActionButton}
                        onPress={() => router.push('/(tabs)/estoque')}>
                        <ThemedText style={styles.stockActionText}>Ver estoque</ThemedText>
                      </Pressable>
                    </View>
                  </>
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SOFT_BG,
  },
  content: {
    padding: 18,
    gap: 16,
    paddingBottom: 36,
  },
  header: {
    paddingVertical: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTextWrap: {
    flex: 1,
    alignItems: 'center',
    paddingLeft: 32,
  },
  eyeButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    backgroundColor: '#DDE2E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '800',
    color: SOFT_TEXT,
    letterSpacing: 0.4,
  },
  headerSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: SOFT_MUTED,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  kpiWrap: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: SOFT_BG,
    shadowColor: SOFT_SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
    gap: 10,
  },
  kpiTitle: {
    color: SOFT_TEXT,
    fontWeight: '800',
    fontSize: 16,
  },
  kpiGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  kpiItem: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    backgroundColor: '#DDE2E8',
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  kpiValue: {
    color: SOFT_TEXT,
    fontWeight: '800',
    fontSize: 16,
  },
  kpiLabel: {
    color: SOFT_MUTED,
    fontSize: 11,
    textAlign: 'center',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionButton: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    backgroundColor: '#DDE2E8',
    paddingVertical: 8,
    alignItems: 'center',
  },
  quickActionText: {
    color: SOFT_TEXT,
    fontWeight: '700',
    fontSize: 12,
  },
  kpiHint: {
    color: SOFT_MUTED,
    fontSize: 11,
    textAlign: 'center',
  },
  operationWrap: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: SOFT_BG,
    shadowColor: SOFT_SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
    gap: 10,
  },
  operationTitle: {
    color: SOFT_TEXT,
    fontWeight: '800',
    fontSize: 16,
  },
  operationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  operationItem: {
    width: '48%',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: '#DDE2E8',
    alignItems: 'center',
    gap: 2,
  },
  operationValue: {
    color: SOFT_TEXT,
    fontWeight: '800',
    fontSize: 18,
  },
  operationLabel: {
    color: SOFT_MUTED,
    fontSize: 12,
    textAlign: 'center',
  },
  cardOuter: {
    width: '48%',
    borderRadius: 18,
    shadowColor: SOFT_SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 7, height: 7 },
    elevation: 4,
    backgroundColor: SOFT_BG,
  },
  cardHighlight: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 18,
    shadowColor: SOFT_SHADOW_LIGHT,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: -6, height: -6 },
  },
  card: {
    borderRadius: 18,
    minHeight: 150,
    paddingVertical: 22,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SOFT_BG,
    gap: 8,
  },
  projectsCard: {
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  cardTitle: {
    color: SOFT_TEXT,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  cardSubtitle: {
    color: SOFT_MUTED,
    fontSize: 12,
    textAlign: 'center',
  },
  projectsSummaryWrap: {
    width: '100%',
    marginTop: 2,
    gap: 2,
  },
  projectsSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  projectsSummaryLabel: {
    color: SOFT_MUTED,
    fontSize: 11,
  },
  projectsSummaryValue: {
    color: SOFT_TEXT,
    fontSize: 11,
    fontWeight: '700',
  },
  stockActionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  stockActionButton: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    backgroundColor: '#DDE2E8',
    paddingVertical: 5,
    alignItems: 'center',
  },
  stockActionText: {
    color: SOFT_TEXT,
    fontSize: 10,
    fontWeight: '700',
  },
});
