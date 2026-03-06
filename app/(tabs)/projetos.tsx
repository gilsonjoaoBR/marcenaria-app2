import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import type { AfterSalesStatus, BudgetStatus, Project, ProjectStatus } from '@/types/business';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { isProjectNearDue, isProjectOverdue, NEAR_DUE_DAYS } from '@/constants/project-rules';

const projectStatusLabel: Record<ProjectStatus, string> = {
  agendado: 'Agendado',
  visitado: 'Visitado',
  orcamento_enviado: 'Orcamento enviado',
  aguardando_aprovacao: 'Aguardando aprovacao',
  aprovado: 'Aprovado',
  em_producao: 'Em producao',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const budgetStatusLabel: Record<BudgetStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  expirado: 'Expirado',
};

const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

type ProjectQuickFilter = 'todos' | 'producao' | 'prazo' | 'atrasado';
type AfterSalesQuickFilter = 'todos' | AfterSalesStatus;

function formatCurrency(cents?: number) {
  if (cents == null) return 'Nao informado';
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDate(value?: string) {
  if (!value) return 'Nao definida';
  return new Date(value).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getDaysUntil(dateIso?: string) {
  if (!dateIso) return null;
  const now = new Date();
  const target = new Date(dateIso);
  const diff = target.getTime() - now.getTime();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function getProjectSla(project: Project) {
  const days = getDaysUntil(project.estimatedDeliveryDate);
  if (days == null) {
    return { label: 'SLA: sem prazo', tone: 'neutral' as const };
  }
  if (days < 0) {
    return { label: `SLA: atrasado (${Math.abs(days)}d)`, tone: 'danger' as const };
  }
  if (days <= NEAR_DUE_DAYS) {
    return { label: `SLA: prazo proximo (${days}d)`, tone: 'warning' as const };
  }
  return { label: `SLA: dentro do prazo (${days}d)`, tone: 'ok' as const };
}

function getNextActionHint(project: Project) {
  const nextActionByStatus: Record<ProjectStatus, string> = {
    agendado: 'Confirmar visita tecnica',
    visitado: 'Enviar orcamento',
    orcamento_enviado: 'Fazer follow-up comercial',
    aguardando_aprovacao: 'Negociar e validar condicoes',
    aprovado: 'Planejar producao',
    em_producao: 'Acompanhar execucao e acabamento',
    entregue: 'Validar pos-venda',
    cancelado: 'Registrar motivo do cancelamento',
  };
  return nextActionByStatus[project.status];
}

const productionChecklist = [
  { id: 'levantamento', label: 'Levantamento tecnico' },
  { id: 'orcamento', label: 'Orcamento aprovado' },
  { id: 'producao', label: 'Producao' },
  { id: 'instalacao', label: 'Instalacao' },
  { id: 'entrega', label: 'Entrega' },
];

const installationChecklistItems: { key: keyof NonNullable<Project['installationChecklist']>; label: string }[] = [
  { key: 'onsiteAssembly', label: 'Montagem no local' },
  { key: 'alignment', label: 'Alinhamento e regulagem' },
  { key: 'finishing', label: 'Acabamento final' },
  { key: 'cleaning', label: 'Limpeza e organizacao' },
];

const afterSalesStatusLabel: Record<AfterSalesStatus, string> = {
  aberto: 'Aberto',
  em_atendimento: 'Em atendimento',
  resolvido: 'Resolvido',
};

function getCurrentStage(status: ProjectStatus) {
  const stageMap: Record<ProjectStatus, string> = {
    agendado: 'Levantamento',
    visitado: 'Levantamento concluido',
    orcamento_enviado: 'Orcamento enviado',
    aguardando_aprovacao: 'Aguardando aprovacao',
    aprovado: 'Planejamento de producao',
    em_producao: 'Producao',
    entregue: 'Entrega concluida',
    cancelado: 'Projeto cancelado',
  };
  return stageMap[status];
}

function getProgressPercent(status: ProjectStatus) {
  const progressMap: Record<ProjectStatus, number> = {
    agendado: 10,
    visitado: 20,
    orcamento_enviado: 35,
    aguardando_aprovacao: 45,
    aprovado: 60,
    em_producao: 80,
    entregue: 100,
    cancelado: 0,
  };
  return progressMap[status];
}

function getChecklistDoneCount(project: Project) {
  let done = 0;
  if (project.status !== 'agendado') done += 1;
  if (project.budgetStatus === 'aprovado') done += 1;
  if (project.status === 'em_producao' || project.status === 'entregue') done += 1;
  if (project.status === 'entregue') done += 2;
  return Math.min(done, productionChecklist.length);
}

function getInstallationChecklist(project: Project) {
  return (
    project.installationChecklist ?? {
      onsiteAssembly: false,
      alignment: false,
      finishing: false,
      cleaning: false,
    }
  );
}

export default function ProjetosScreen() {
  const router = useRouter();
  const { projects, clients, updateProject, stockMovements, stockItems } = useAppStore();
  const [quickFilter, setQuickFilter] = useState<ProjectQuickFilter>('todos');
  const [afterSalesFilter, setAfterSalesFilter] = useState<AfterSalesQuickFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editEnvironment, setEditEnvironment] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [afterSalesDraftByProject, setAfterSalesDraftByProject] = useState<Record<string, string>>({});

  const materialMissingItemsByProject = useMemo(() => {
    const lowStockItemIds = new Set(stockItems.filter((item) => item.currentQuantity <= item.minimumQuantity).map((item) => item.id));

    const stockItemNamesById = stockItems.reduce<Record<string, string>>((acc, item) => {
      acc[item.id] = item.name;
      return acc;
    }, {});

    return projects.reduce<Record<string, string[]>>((acc, project) => {
      const missingNames = stockMovements
        .filter((movement) => movement.projectId === project.id && lowStockItemIds.has(movement.itemId))
        .map((movement) => stockItemNamesById[movement.itemId] ?? 'Item')
        .filter((value, index, arr) => arr.indexOf(value) === index);

      acc[project.id] = missingNames;
      return acc;
    }, {});
  }, [projects, stockItems, stockMovements]);

  const pipelineSummary = useMemo(() => {
    const comercial = projects.filter((project) =>
      ['agendado', 'visitado', 'orcamento_enviado', 'aguardando_aprovacao'].includes(project.status)
    ).length;
    const producao = projects.filter((project) =>
      ['aprovado', 'em_producao'].includes(project.status)
    ).length;
    const entrega = projects.filter((project) => project.status === 'entregue').length;
    const cancelados = projects.filter((project) => project.status === 'cancelado').length;

    const followUpBudget = projects.filter((project) => {
      if (!['orcamento_enviado', 'aguardando_aprovacao'].includes(project.status)) return false;
      const referenceDate = project.budgetSentAt ?? project.updatedAt ?? project.createdAt;
      const days = getDaysUntil(referenceDate);
      return days != null ? days <= -3 : false;
    }).length;

    return { comercial, producao, entrega, cancelados, followUpBudget };
  }, [projects]);

  const visibleProjects = useMemo(() => {
    const normalizeText = (value: string) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const filteredByQuickFilter = (() => {
      if (quickFilter === 'todos') return projects;
      if (quickFilter === 'producao') {
        return projects.filter((project) => project.status === 'em_producao');
      }
      if (quickFilter === 'prazo') {
        return projects.filter((project) => isProjectNearDue(project.estimatedDeliveryDate));
      }
      return projects.filter((project) => isProjectOverdue(project.estimatedDeliveryDate));
    })();

    const filteredByAfterSales =
      afterSalesFilter === 'todos'
        ? filteredByQuickFilter
        : filteredByQuickFilter.filter((project) =>
            (project.afterSalesCases ?? []).some((item) => item.status === afterSalesFilter)
          );

    const normalizedSearch = normalizeText(searchTerm);
    const filteredBySearch =
      normalizedSearch.length === 0
        ? filteredByAfterSales
        : filteredByAfterSales.filter((project) => {
            const client = clients.find((item) => item.id === project.clientId);
            const searchable = [
              project.title,
              client?.fullName ?? '',
              project.environment ?? '',
              project.notes ?? '',
            ]
              .map(normalizeText)
              .join(' ');
            return searchable.includes(normalizedSearch);
          });

    const getPriority = (project: Project) => {
      if (isProjectOverdue(project.estimatedDeliveryDate)) return 0;
      if (isProjectNearDue(project.estimatedDeliveryDate)) return 1;
      if (project.status === 'em_producao') return 2;
      return 3;
    };

    return [...filteredBySearch].sort((a, b) => {
      const byPriority = getPriority(a) - getPriority(b);
      if (byPriority !== 0) return byPriority;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [afterSalesFilter, clients, projects, quickFilter, searchTerm]);

  const startEditingLocalData = (project: Project) => {
    setEditingProjectId(project.id);
    setEditEnvironment(project.environment ?? '');
    setEditNotes(project.notes ?? '');
  };

  const cancelEditingLocalData = () => {
    setEditingProjectId(null);
    setEditEnvironment('');
    setEditNotes('');
  };

  const saveLocalData = (projectId: string) => {
    updateProject(projectId, {
      environment: editEnvironment.trim() || undefined,
      notes: editNotes.trim() || undefined,
    });
    cancelEditingLocalData();
  };

  const toggleInstallationItem = (
    project: Project,
    key: keyof NonNullable<Project['installationChecklist']>
  ) => {
    const currentChecklist = getInstallationChecklist(project);
    updateProject(project.id, {
      installationChecklist: {
        ...currentChecklist,
        [key]: !currentChecklist[key],
      },
    });
  };

  const markDeliveryTerm = (project: Project) => {
    const now = new Date().toISOString();
    updateProject(project.id, {
      deliveryTermSignedAt: now,
      status: project.status === 'em_producao' ? 'entregue' : project.status,
      actualDeliveryDate: project.actualDeliveryDate ?? now,
    });
  };

  const updateCompletionPhotos = (project: Project, delta: number) => {
    const next = Math.max(0, (project.completionPhotoCount ?? 0) + delta);
    updateProject(project.id, {
      completionPhotoCount: next,
    });
  };

  const addAfterSalesCase = (project: Project) => {
    const draft = afterSalesDraftByProject[project.id]?.trim();
    if (!draft) return;

    const currentCases = project.afterSalesCases ?? [];
    updateProject(project.id, {
      afterSalesCases: [
        {
          id: `afs-${Date.now()}`,
          openedAt: new Date().toISOString(),
          status: 'aberto',
          description: draft,
        },
        ...currentCases,
      ],
    });
    setAfterSalesDraftByProject((current) => ({ ...current, [project.id]: '' }));
  };

  const updateAfterSalesStatus = (project: Project, caseId: string, status: AfterSalesStatus) => {
    updateProject(project.id, {
      afterSalesCases: (project.afterSalesCases ?? []).map((item) =>
        item.id === caseId ? { ...item, status } : item
      ),
    });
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
              <Pressable style={styles.topActionButton} onPress={() => router.push('/(tabs)/agenda')}>
                <ThemedText style={styles.topActionButtonText}>Novo projeto</ThemedText>
              </Pressable>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>PROJETOS E ORCAMENTOS</ThemedText>
          <ThemedText style={styles.subtitle}>Fluxo operacional da marcenaria</ThemedText>
          <View style={styles.pipelineRow}>
            <View style={styles.pipelineCard}>
              <ThemedText style={styles.pipelineValue}>{pipelineSummary.comercial}</ThemedText>
              <ThemedText style={styles.pipelineLabel}>Comercial</ThemedText>
            </View>
            <View style={styles.pipelineCard}>
              <ThemedText style={styles.pipelineValue}>{pipelineSummary.producao}</ThemedText>
              <ThemedText style={styles.pipelineLabel}>Producao</ThemedText>
            </View>
            <View style={styles.pipelineCard}>
              <ThemedText style={styles.pipelineValue}>{pipelineSummary.entrega}</ThemedText>
              <ThemedText style={styles.pipelineLabel}>Entregues</ThemedText>
            </View>
            <View style={styles.pipelineCard}>
              <ThemedText style={styles.pipelineValue}>{pipelineSummary.cancelados}</ThemedText>
              <ThemedText style={styles.pipelineLabel}>Cancelados</ThemedText>
            </View>
          </View>
          {pipelineSummary.followUpBudget > 0 ? (
            <View style={styles.followUpAlert}>
              <ThemedText style={styles.followUpAlertText}>
                {pipelineSummary.followUpBudget} orcamento(s) aguardando follow-up ha mais de 3 dias.
              </ThemedText>
            </View>
          ) : null}
          <TextInput
            value={searchTerm}
            onChangeText={setSearchTerm}
            placeholder="Buscar por projeto, cliente, ambiente ou observacao"
            placeholderTextColor={MUTED}
            style={styles.input}
          />

          <View style={styles.quickFilterRow}>
            <Pressable
              style={[styles.filterButton, quickFilter === 'todos' && styles.filterButtonActive]}
              onPress={() => setQuickFilter('todos')}>
              <ThemedText style={styles.filterButtonText}>Todos</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.filterButton, quickFilter === 'producao' && styles.filterButtonActive]}
              onPress={() => setQuickFilter('producao')}>
              <ThemedText style={styles.filterButtonText}>Em producao</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.filterButton, quickFilter === 'prazo' && styles.filterButtonActive]}
              onPress={() => setQuickFilter('prazo')}>
              <ThemedText style={styles.filterButtonText}>Prazo {NEAR_DUE_DAYS}d</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.filterButton, quickFilter === 'atrasado' && styles.filterButtonActive]}
              onPress={() => setQuickFilter('atrasado')}>
              <ThemedText style={styles.filterButtonText}>Atrasados</ThemedText>
            </Pressable>
          </View>
          <View style={styles.quickFilterRow}>
            <Pressable
              style={[styles.filterButton, afterSalesFilter === 'todos' && styles.filterButtonActive]}
              onPress={() => setAfterSalesFilter('todos')}>
              <ThemedText style={styles.filterButtonText}>Garantia: Todos</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.filterButton, afterSalesFilter === 'aberto' && styles.filterButtonActive]}
              onPress={() => setAfterSalesFilter('aberto')}>
              <ThemedText style={styles.filterButtonText}>Abertos</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.filterButton, afterSalesFilter === 'em_atendimento' && styles.filterButtonActive]}
              onPress={() => setAfterSalesFilter('em_atendimento')}>
              <ThemedText style={styles.filterButtonText}>Em atendimento</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.filterButton, afterSalesFilter === 'resolvido' && styles.filterButtonActive]}
              onPress={() => setAfterSalesFilter('resolvido')}>
              <ThemedText style={styles.filterButtonText}>Resolvidos</ThemedText>
            </Pressable>
          </View>
          <ThemedText style={styles.resultCount}>
            {visibleProjects.length} projeto(s) listado(s)
          </ThemedText>

          {visibleProjects.map((project) => {
            const client = clients.find((item) => item.id === project.clientId);
            const isExpanded = expandedProjectId === project.id;
            const isEditingLocal = editingProjectId === project.id;
            const missingItems = materialMissingItemsByProject[project.id] ?? [];

            return (
              <ThemedView key={project.id} style={styles.card}>
                <View style={styles.row}>
                  <ThemedText style={styles.projectTitle}>{project.title}</ThemedText>
                  <View style={styles.badge}>
                    <ThemedText style={styles.badgeText}>{projectStatusLabel[project.status]}</ThemedText>
                  </View>
                </View>
                <ThemedText style={styles.itemText}>Cliente: {client?.fullName ?? 'Nao encontrado'}</ThemedText>
                <ThemedText style={styles.itemText}>Ambiente: {project.environment ?? 'Nao definido'}</ThemedText>
                <ThemedText style={styles.itemText}>Status: {projectStatusLabel[project.status]}</ThemedText>
                <ThemedText style={styles.itemText}>Etapa atual: {getCurrentStage(project.status)}</ThemedText>
                <ThemedText style={styles.itemText}>Prazo de entrega: {formatDate(project.estimatedDeliveryDate)}</ThemedText>
                <ThemedText style={styles.itemText}>Progresso: {getProgressPercent(project.status)}%</ThemedText>
                <ThemedText style={styles.itemText}>Valor: {formatCurrency(project.budgetAmountCents)}</ThemedText>
                {(() => {
                  const sla = getProjectSla(project);
                  return (
                    <ThemedText
                      style={[
                        styles.itemText,
                        sla.tone === 'danger'
                          ? styles.dangerText
                          : sla.tone === 'warning'
                            ? styles.warningText
                            : sla.tone === 'ok'
                              ? styles.okText
                              : styles.neutralStrongText,
                      ]}>
                      {sla.label}
                    </ThemedText>
                  );
                })()}
                <ThemedText style={styles.itemText}>Proxima acao: {getNextActionHint(project)}</ThemedText>
                <ThemedText style={[styles.itemText, missingItems.length > 0 ? styles.warningText : styles.okText]}>
                  Material faltando: {missingItems.length > 0 ? missingItems.slice(0, 2).join(', ') : 'Nao'}
                </ThemedText>

                <Pressable
                  style={styles.expandButton}
                  onPress={() => setExpandedProjectId((current) => (current === project.id ? null : project.id))}>
                  <ThemedText style={styles.expandButtonText}>
                    {isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
                  </ThemedText>
                </Pressable>

                {isExpanded ? (
                  <>
                    <ThemedText style={styles.itemText}>Orcamento: {budgetStatusLabel[project.budgetStatus]}</ThemedText>
                    <View style={styles.checklistWrap}>
                      <ThemedText style={styles.blockTitle}>Checklist</ThemedText>
                      {productionChecklist.map((step, index) => {
                        const doneCount = getChecklistDoneCount(project);
                        const done = index < doneCount;
                        return (
                          <ThemedText key={`${project.id}-${step.id}`} style={styles.itemText}>
                            {done ? '[x]' : '[ ]'} {step.label}
                          </ThemedText>
                        );
                      })}
                    </View>

                    <View style={styles.installationWrap}>
                      <ThemedText style={styles.blockTitle}>Instalacao e entrega</ThemedText>
                      {installationChecklistItems.map((item) => {
                        const checklist = getInstallationChecklist(project);
                        const done = checklist[item.key];
                        return (
                          <Pressable
                            key={`${project.id}-${item.key}`}
                            style={styles.inlineToggleButton}
                            onPress={() => toggleInstallationItem(project, item.key)}>
                            <ThemedText style={styles.itemText}>
                              {done ? '[x]' : '[ ]'} {item.label}
                            </ThemedText>
                          </Pressable>
                        );
                      })}

                      <ThemedText style={styles.itemText}>
                        Termo de entrega:{' '}
                        {project.deliveryTermSignedAt ? formatDate(project.deliveryTermSignedAt) : 'Nao assinado'}
                      </ThemedText>
                      <Pressable style={styles.expandButton} onPress={() => markDeliveryTerm(project)}>
                        <ThemedText style={styles.expandButtonText}>Registrar termo assinado</ThemedText>
                      </Pressable>

                      <View style={styles.photoRow}>
                        <ThemedText style={styles.itemText}>
                          Fotos de conclusao: {project.completionPhotoCount ?? 0}
                        </ThemedText>
                        <View style={styles.photoActions}>
                          <Pressable
                            style={styles.miniActionButton}
                            onPress={() => updateCompletionPhotos(project, -1)}>
                            <ThemedText style={styles.miniActionButtonText}>-</ThemedText>
                          </Pressable>
                          <Pressable
                            style={styles.miniActionButton}
                            onPress={() => updateCompletionPhotos(project, 1)}>
                            <ThemedText style={styles.miniActionButtonText}>+</ThemedText>
                          </Pressable>
                        </View>
                      </View>
                    </View>

                    <View style={styles.afterSalesWrap}>
                      <ThemedText style={styles.blockTitle}>Pos-venda e garantia</ThemedText>
                      <TextInput
                        value={afterSalesDraftByProject[project.id] ?? ''}
                        onChangeText={(value) =>
                          setAfterSalesDraftByProject((current) => ({ ...current, [project.id]: value }))
                        }
                        placeholder="Descreva a assistencia/garantia"
                        placeholderTextColor={MUTED}
                        style={styles.input}
                      />
                      <Pressable style={styles.expandButton} onPress={() => addAfterSalesCase(project)}>
                        <ThemedText style={styles.expandButtonText}>Registrar assistencia</ThemedText>
                      </Pressable>

                      {(project.afterSalesCases ?? []).map((item) => (
                        <View key={item.id} style={styles.afterSalesCaseCard}>
                          <ThemedText style={styles.itemText}>{formatDate(item.openedAt)} - {afterSalesStatusLabel[item.status]}</ThemedText>
                          <ThemedText style={styles.itemText}>{item.description}</ThemedText>
                          <View style={styles.inlineActionRow}>
                            <Pressable
                              style={styles.actionButton}
                              onPress={() => updateAfterSalesStatus(project, item.id, 'em_atendimento')}>
                              <ThemedText style={styles.actionButtonText}>Atender</ThemedText>
                            </Pressable>
                            <Pressable
                              style={styles.actionButton}
                              onPress={() => updateAfterSalesStatus(project, item.id, 'resolvido')}>
                              <ThemedText style={styles.actionButtonText}>Resolver</ThemedText>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                      {(project.afterSalesCases ?? []).length === 0 ? (
                        <ThemedText style={styles.itemText}>Sem registros de garantia.</ThemedText>
                      ) : null}
                    </View>

                    <View style={styles.notesWrap}>
                      <ThemedText style={styles.blockTitle}>Observacoes</ThemedText>
                      {isEditingLocal ? (
                        <>
                          <TextInput
                            value={editEnvironment}
                            onChangeText={setEditEnvironment}
                            placeholder="Ambiente"
                            placeholderTextColor={MUTED}
                            style={styles.input}
                          />
                          <TextInput
                            value={editNotes}
                            onChangeText={setEditNotes}
                            placeholder="Observacoes"
                            placeholderTextColor={MUTED}
                            style={[styles.input, styles.notesInput]}
                            multiline
                          />
                          <View style={styles.inlineActionRow}>
                            <Pressable style={styles.actionButton} onPress={() => saveLocalData(project.id)}>
                              <ThemedText style={styles.actionButtonText}>Salvar dados</ThemedText>
                            </Pressable>
                            <Pressable style={styles.actionButton} onPress={cancelEditingLocalData}>
                              <ThemedText style={styles.actionButtonText}>Cancelar</ThemedText>
                            </Pressable>
                          </View>
                        </>
                      ) : (
                        <>
                          <ThemedText style={styles.itemText}>{project.notes?.trim() || 'Sem observacoes.'}</ThemedText>
                          <Pressable style={styles.expandButton} onPress={() => startEditingLocalData(project)}>
                            <ThemedText style={styles.expandButtonText}>Editar ambiente/observacoes</ThemedText>
                          </Pressable>
                        </>
                      )}
                    </View>
                  </>
                ) : null}

                <View style={styles.actionsRow}>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        budgetStatus: 'aprovado',
                        status: 'aprovado',
                        budgetApprovedAt: new Date().toISOString(),
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Aprovar</ThemedText>
                  </Pressable>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        status: 'em_producao',
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Produzir</ThemedText>
                  </Pressable>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        status: 'entregue',
                        actualDeliveryDate: new Date().toISOString(),
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Entregar</ThemedText>
                  </Pressable>
                </View>
              </ThemedView>
            );
          })}
          {visibleProjects.length === 0 ? (
            <ThemedView style={styles.emptyState}>
              <ThemedText style={styles.emptyStateTitle}>Nenhum projeto encontrado</ThemedText>
              <ThemedText style={styles.emptyStateText}>
                Ajuste os filtros ou a busca para localizar os projetos.
              </ThemedText>
              <View style={styles.emptyActionsRow}>
                <Pressable
                  style={styles.emptyCtaButton}
                  onPress={() => {
                    setQuickFilter('todos');
                    setAfterSalesFilter('todos');
                    setSearchTerm('');
                  }}>
                  <ThemedText style={styles.emptyCtaText}>Limpar filtros</ThemedText>
                </Pressable>
                <Pressable style={styles.emptyCtaButton} onPress={() => router.push('/(tabs)/agenda')}>
                  <ThemedText style={styles.emptyCtaText}>Novo projeto</ThemedText>
                </Pressable>
              </View>
            </ThemedView>
          ) : null}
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
  resultCount: {
    color: TEXT,
    fontWeight: '700',
  },
  quickFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  filterButtonActive: {
    backgroundColor: '#CBD5E1',
  },
  filterButtonText: {
    color: TEXT,
    fontWeight: '700',
    fontSize: 12,
  },
  card: {
    borderRadius: 14,
    padding: 12,
    gap: 6,
    backgroundColor: BG,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  projectTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 17,
    flex: 1,
  },
  badge: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
    backgroundColor: '#DDE2E8',
  },
  badgeText: {
    color: TEXT,
    fontSize: 12,
    fontWeight: '700',
  },
  itemText: {
    color: MUTED,
  },
  warningText: {
    color: '#B45309',
    fontWeight: '700',
  },
  okText: {
    color: '#166534',
    fontWeight: '700',
  },
  dangerText: {
    color: '#B91C1C',
    fontWeight: '700',
  },
  neutralStrongText: {
    color: TEXT,
    fontWeight: '700',
  },
  pipelineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pipelineCard: {
    flexGrow: 1,
    minWidth: 74,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    backgroundColor: '#DDE2E8',
    alignItems: 'center',
  },
  pipelineValue: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 16,
  },
  pipelineLabel: {
    color: MUTED,
    fontSize: 11,
    fontWeight: '700',
  },
  followUpAlert: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F2C8A6',
    backgroundColor: '#FDF2E8',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  followUpAlertText: {
    color: '#B45309',
    fontWeight: '700',
    fontSize: 12,
  },
  blockTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 13,
  },
  checklistWrap: {
    marginTop: 4,
    gap: 2,
  },
  installationWrap: {
    marginTop: 6,
    gap: 4,
  },
  inlineToggleButton: {
    alignSelf: 'flex-start',
  },
  photoRow: {
    marginTop: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  photoActions: {
    flexDirection: 'row',
    gap: 8,
  },
  miniActionButton: {
    minWidth: 28,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CDD3DA',
    paddingVertical: 3,
    alignItems: 'center',
    backgroundColor: '#DDE2E8',
  },
  miniActionButtonText: {
    color: TEXT,
    fontWeight: '800',
  },
  afterSalesWrap: {
    marginTop: 6,
    gap: 6,
  },
  afterSalesCaseCard: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 10,
    padding: 8,
    gap: 4,
    backgroundColor: '#EDF0F4',
  },
  notesWrap: {
    marginTop: 4,
    gap: 2,
  },
  expandButton: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
    marginTop: 2,
  },
  expandButtonText: {
    color: TEXT,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: '#EDF0F4',
    color: TEXT,
  },
  notesInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  inlineActionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  actionButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  actionButtonText: {
    color: TEXT,
    fontWeight: '700',
  },
  emptyState: {
    borderRadius: 14,
    padding: 14,
    backgroundColor: BG,
    borderWidth: 1,
    borderColor: '#D3DAE2',
    gap: 4,
  },
  emptyStateTitle: {
    color: TEXT,
    fontWeight: '800',
  },
  emptyStateText: {
    color: MUTED,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  emptyCtaButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  emptyCtaText: {
    color: TEXT,
    fontWeight: '700',
  },
});
