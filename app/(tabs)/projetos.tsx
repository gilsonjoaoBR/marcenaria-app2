import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import type {
  AfterSalesPriority,
  AfterSalesStatus,
  BudgetApprovalChannel,
  BudgetStatus,
  Project,
  ProjectStageEntry,
  ProjectStageId,
  ProjectStatus,
} from '@/types/business';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  buildProjectTimeline,
  getDefaultProjectStageEntries,
  isProjectNearDue,
  isProjectOverdue,
  NEAR_DUE_DAYS,
  PROJECT_STAGE_PLAN,
} from '@/constants/project-rules';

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
  visualizado: 'Visualizado',
  negociacao: 'Em negociacao',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  expirado: 'Expirado',
};

const budgetApprovalChannelLabel: Record<BudgetApprovalChannel, string> = {
  whatsapp: 'WhatsApp',
  telefone: 'Telefone',
  presencial: 'Presencial',
  email: 'E-mail',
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

function getBudgetStatusTone(status: BudgetStatus) {
  if (status === 'aprovado') return 'ok' as const;
  if (status === 'reprovado' || status === 'expirado') return 'danger' as const;
  if (status === 'visualizado' || status === 'negociacao') return 'warning' as const;
  return 'neutral' as const;
}

function clientNameById(clientId: string, clients: { id: string; fullName: string }[]) {
  return clients.find((item) => item.id === clientId)?.fullName ?? '';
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

const afterSalesPriorityLabel: Record<AfterSalesPriority, string> = {
  baixa: 'Baixa',
  media: 'Media',
  alta: 'Alta',
};

const PRODUCTIVITY_TEMPLATE: Record<NonNullable<Project['projectType']>, string[]> = {
  cozinha: ['Medicao de parede e ponto hidraulico', 'Definir ferragens e cor', 'Checklist de instalacao'],
  quarto: ['Levantamento de medidas internas', 'Definir portas/gavetas', 'Planejar montagem no local'],
  banheiro: ['Conferir areas umidas', 'Escolher materiais resistentes', 'Validar acabamento e vedacao'],
  home_office: ['Mapear tomadas e cabos', 'Ergonomia da bancada', 'Planejar passagens tecnicas'],
  outro: ['Levantamento tecnico', 'Definir materiais', 'Validar instalacao final'],
};

const stageStatusById: Record<ProjectStageId, ProjectStatus> = {
  levantamento: 'agendado',
  orcamento: 'visitado',
  aprovacao: 'aguardando_aprovacao',
  producao: 'em_producao',
  instalacao: 'em_producao',
  entrega: 'entregue',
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

function inferProjectType(project: Project): NonNullable<Project['projectType']> {
  if (project.projectType) return project.projectType;
  const env = (project.environment ?? '').toLowerCase();
  if (env.includes('cozinha')) return 'cozinha';
  if (env.includes('quarto')) return 'quarto';
  if (env.includes('banheiro')) return 'banheiro';
  if (env.includes('office') || env.includes('escritorio')) return 'home_office';
  return 'outro';
}

function getAfterSalesSlaTone(caseItem: NonNullable<Project['afterSalesCases']>[number]) {
  if (!caseItem.dueAt || caseItem.status === 'resolvido') return 'ok' as const;
  const due = new Date(caseItem.dueAt).getTime();
  if (Number.isNaN(due)) return 'ok' as const;
  const now = Date.now();
  if (due < now) return 'danger' as const;
  const todayLimit = new Date();
  todayLimit.setHours(23, 59, 59, 999);
  if (due <= todayLimit.getTime()) return 'warning' as const;
  return 'ok' as const;
}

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

function getProjectCurrentStage(project: Project) {
  return project.currentStage?.trim() || getCurrentStage(project.status);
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

function getProjectStageEntries(project: Project) {
  return getDefaultProjectStageEntries({
    status: project.status,
    currentStage: project.currentStage,
    currentStageId: project.currentStageId,
    existingStages: project.stageEntries,
    referenceDate: project.referenceDate ?? project.createdAt,
  });
}

function getProjectStageIndex(project: Project) {
  const stages = getProjectStageEntries(project);
  if (project.currentStageId) {
    const byId = stages.findIndex((item) => item.id === project.currentStageId);
    if (byId >= 0) return byId;
  }
  const currentStageText = project.currentStage?.trim().toLowerCase();
  if (currentStageText) {
    const byLabel = stages.findIndex((item) => item.label.toLowerCase() === currentStageText);
    if (byLabel >= 0) return byLabel;
  }
  if (project.status === 'entregue') return stages.length - 1;
  return Math.max(0, PROJECT_STAGE_PLAN.findIndex((item) => stageStatusById[item.id] === project.status));
}

export default function ProjetosScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ projectId?: string }>();
  const { projects, clients, updateProject, acceptProjectBudget, stockMovements, stockItems } =
    useAppStore();
  const [quickFilter, setQuickFilter] = useState<ProjectQuickFilter>('todos');
  const [afterSalesFilter, setAfterSalesFilter] = useState<AfterSalesQuickFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editEnvironment, setEditEnvironment] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [afterSalesDraftByProject, setAfterSalesDraftByProject] = useState<Record<string, string>>({});
  const [afterSalesDueDateByProject, setAfterSalesDueDateByProject] = useState<Record<string, string>>(
    {}
  );
  const [afterSalesPriorityByProject, setAfterSalesPriorityByProject] = useState<
    Record<string, AfterSalesPriority>
  >({});
  const [approvalNameByProject, setApprovalNameByProject] = useState<Record<string, string>>({});
  const [approvalNotesByProject, setApprovalNotesByProject] = useState<Record<string, string>>({});
  const [approvalChannelByProject, setApprovalChannelByProject] = useState<
    Record<string, BudgetApprovalChannel>
  >({});
  const [stageEditingKey, setStageEditingKey] = useState<string | null>(null);
  const [stageResponsibleDraft, setStageResponsibleDraft] = useState('');
  const [stageNotesDraft, setStageNotesDraft] = useState('');

  useEffect(() => {
    const projectIdParam = Array.isArray(params.projectId) ? params.projectId[0] : params.projectId;
    if (!projectIdParam) return;
    const foundProject = projects.find((item) => item.id === projectIdParam);
    if (!foundProject) return;
    setExpandedProjectId(projectIdParam);
    setQuickFilter('todos');
    setAfterSalesFilter('todos');
    setSearchTerm('');
  }, [params.projectId, projects]);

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

    const delivered = projects.filter((project) => project.status === 'entregue' && project.actualDeliveryDate);
    const avgDeliveryDays = delivered.length
      ? Math.round(
          delivered.reduce((acc, project) => {
            const start = new Date(project.createdAt).getTime();
            const end = new Date(project.actualDeliveryDate as string).getTime();
            if (Number.isNaN(start) || Number.isNaN(end) || end < start) return acc;
            return acc + Math.ceil((end - start) / (1000 * 60 * 60 * 24));
          }, 0) / delivered.length
        )
      : 0;
    const delayedDeliveries = delivered.filter((project) => {
      if (!project.estimatedDeliveryDate || !project.actualDeliveryDate) return false;
      return new Date(project.actualDeliveryDate).getTime() > new Date(project.estimatedDeliveryDate).getTime();
    }).length;
    const delayRate = delivered.length ? Math.round((delayedDeliveries / delivered.length) * 100) : 0;

    return { comercial, producao, entrega, cancelados, followUpBudget, avgDeliveryDays, delayRate };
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

  const orderedProjects = useMemo(() => {
    if (!expandedProjectId) return visibleProjects;
    const expandedProject = visibleProjects.find((item) => item.id === expandedProjectId);
    if (!expandedProject) return visibleProjects;
    return [expandedProject, ...visibleProjects.filter((item) => item.id !== expandedProjectId)];
  }, [expandedProjectId, visibleProjects]);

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

  const startEditingStage = (projectId: string, stage: ProjectStageEntry) => {
    setStageEditingKey(`${projectId}:${stage.id}`);
    setStageResponsibleDraft(stage.responsible ?? '');
    setStageNotesDraft(stage.notes ?? '');
  };

  const cancelEditingStage = () => {
    setStageEditingKey(null);
    setStageResponsibleDraft('');
    setStageNotesDraft('');
  };

  const saveStageDetails = (project: Project, stageId: ProjectStageId) => {
    const nextStages = getProjectStageEntries(project).map((stage) =>
      stage.id === stageId
        ? {
            ...stage,
            responsible: stageResponsibleDraft.trim() || undefined,
            notes: stageNotesDraft.trim() || undefined,
          }
        : stage
    );
    updateProject(project.id, { stageEntries: nextStages });
    cancelEditingStage();
  };

  const moveProjectToStage = (project: Project, direction: 'back' | 'forward') => {
    const now = new Date().toISOString();
    const stages = getProjectStageEntries(project);
    const currentIndex = getProjectStageIndex(project);
    const nextIndex =
      direction === 'forward'
        ? Math.min(stages.length - 1, currentIndex + 1)
        : Math.max(0, currentIndex - 1);

    if (nextIndex === currentIndex) return;

    const nextStages = stages.map((stage, index) => {
      if (index < nextIndex) {
        return {
          ...stage,
          startedAt: stage.startedAt ?? now,
          completedAt: stage.completedAt ?? now,
        };
      }

      if (index === nextIndex) {
        return {
          ...stage,
          startedAt: stage.startedAt ?? now,
          completedAt: direction === 'back' ? undefined : stage.completedAt,
        };
      }

      return direction === 'back'
        ? {
            ...stage,
            startedAt: undefined,
            completedAt: undefined,
          }
        : stage;
    });

    const nextStage = nextStages[nextIndex];
    updateProject(project.id, {
      stageEntries: nextStages,
      currentStageId: nextStage.id,
      currentStage: nextStage.label,
      status: stageStatusById[nextStage.id],
      actualDeliveryDate: nextStage.id === 'entrega' ? project.actualDeliveryDate ?? now : project.actualDeliveryDate,
    });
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
    const dueAt = parsePtBrDateToIso(afterSalesDueDateByProject[project.id] ?? '');
    const priority = afterSalesPriorityByProject[project.id] ?? 'media';

    const currentCases = project.afterSalesCases ?? [];
    updateProject(project.id, {
      afterSalesCases: [
        {
          id: `afs-${Date.now()}`,
          openedAt: new Date().toISOString(),
          status: 'aberto',
          priority,
          dueAt,
          description: draft,
        },
        ...currentCases,
      ],
    });
    setAfterSalesDraftByProject((current) => ({ ...current, [project.id]: '' }));
    setAfterSalesDueDateByProject((current) => ({ ...current, [project.id]: '' }));
    setAfterSalesPriorityByProject((current) => ({ ...current, [project.id]: 'media' }));
  };

  const updateAfterSalesStatus = (project: Project, caseId: string, status: AfterSalesStatus) => {
    updateProject(project.id, {
      afterSalesCases: (project.afterSalesCases ?? []).map((item) =>
        item.id === caseId ? { ...item, status } : item
      ),
    });
  };

  const startProductionWithStockCheck = (project: Project) => {
    const now = new Date().toISOString();
    const stages = getProjectStageEntries(project).map((stage) => {
      if (stage.id === 'levantamento' || stage.id === 'orcamento' || stage.id === 'aprovacao') {
        return {
          ...stage,
          startedAt: stage.startedAt ?? now,
          completedAt: stage.completedAt ?? now,
        };
      }
      if (stage.id === 'producao') {
        return {
          ...stage,
          startedAt: stage.startedAt ?? now,
        };
      }
      return stage;
    });

    const missingItems = materialMissingItemsByProject[project.id] ?? [];
    if (missingItems.length === 0) {
      updateProject(project.id, {
        status: 'em_producao',
        currentStageId: 'producao',
        currentStage: 'Producao',
        stageEntries: stages,
      });
      return;
    }

    Alert.alert(
      'Alerta de estoque',
      `Itens com risco de falta: ${missingItems.slice(0, 3).join(', ')}.`,
      [
        { text: 'Reservar no estoque', onPress: () => router.push('/(tabs)/estoque') },
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Produzir mesmo assim',
          onPress: () =>
            updateProject(project.id, {
              status: 'em_producao',
              currentStageId: 'producao',
              currentStage: 'Producao',
              stageEntries: stages,
            }),
        },
      ]
    );
  };

  const registerBudgetApproval = (project: Project) => {
    const approvedByName = approvalNameByProject[project.id]?.trim() || clientNameById(project.clientId, clients);
    acceptProjectBudget({
      projectId: project.id,
      approvedByName,
      approvedChannel: approvalChannelByProject[project.id] ?? 'whatsapp',
      approvalNotes: approvalNotesByProject[project.id]?.trim(),
    });
    setApprovalNameByProject((current) => ({ ...current, [project.id]: '' }));
    setApprovalNotesByProject((current) => ({ ...current, [project.id]: '' }));
    setApprovalChannelByProject((current) => ({ ...current, [project.id]: 'whatsapp' }));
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
          <ThemedText style={styles.subtitle}>
            Prazo medio entrega: {pipelineSummary.avgDeliveryDays || 0}d • Taxa de atraso: {pipelineSummary.delayRate}%
          </ThemedText>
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

          {orderedProjects.map((project) => {
            const client = clients.find((item) => item.id === project.clientId);
            const isExpanded = expandedProjectId === project.id;
            const isEditingLocal = editingProjectId === project.id;
            const missingItems = materialMissingItemsByProject[project.id] ?? [];

            return (
              <ThemedView key={project.id} style={[styles.card, isExpanded && styles.cardExpanded]}>
                <View style={styles.cardHeaderStrip}>
                  <ThemedText style={styles.cardHeaderStripText}>
                    {client?.fullName ?? 'Cliente nao encontrado'}
                  </ThemedText>
                </View>
                <View style={styles.row}>
                  <Pressable
                    style={styles.projectTitleArea}
                    onPress={() => setExpandedProjectId((current) => (current === project.id ? null : project.id))}>
                    <ThemedText style={styles.projectTitle}>{project.title}</ThemedText>
                    <ThemedText style={styles.projectMetaText}>
                      {project.environment ?? 'Ambiente nao definido'} • {formatDate(project.estimatedDeliveryDate)}
                    </ThemedText>
                  </Pressable>
                  <View style={styles.badge}>
                    <ThemedText style={styles.badgeText}>{projectStatusLabel[project.status]}</ThemedText>
                  </View>
                </View>
                <View style={styles.cardSummaryBox}>
                  <ThemedText style={styles.itemText}>Etapa atual: {getProjectCurrentStage(project)}</ThemedText>
                  <ThemedText style={styles.itemText}>Valor: {formatCurrency(project.budgetAmountCents)}</ThemedText>
                </View>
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
                <ThemedText style={[styles.itemText, missingItems.length > 0 ? styles.warningText : styles.okText]}>
                  Material faltando: {missingItems.length > 0 ? missingItems.slice(0, 2).join(', ') : 'Nao'}
                </ThemedText>
                <View style={styles.cardDivider} />

                {isExpanded ? (
                  <>
                    <Pressable style={styles.expandButton} onPress={() => setExpandedProjectId(null)}>
                      <ThemedText style={styles.expandButtonText}>Ocultar detalhes</ThemedText>
                    </Pressable>
                    <ThemedText style={styles.itemText}>Cliente: {client?.fullName ?? 'Nao encontrado'}</ThemedText>
                    <ThemedText style={styles.itemText}>Status: {projectStatusLabel[project.status]}</ThemedText>
                    <ThemedText style={styles.itemText}>Obra: {project.siteAddress ?? 'Nao informada'}</ThemedText>
                    <ThemedText style={styles.itemText}>Prazo de entrega: {formatDate(project.estimatedDeliveryDate)}</ThemedText>
                    <ThemedText style={styles.itemText}>Progresso: {getProgressPercent(project.status)}%</ThemedText>
                    <ThemedText style={styles.itemText}>Proposta: {project.budgetTitle ?? project.title}</ThemedText>
                    <ThemedText style={styles.itemText}>
                      Valor base: {formatCurrency(project.budgetSubtotalCents)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Itens da proposta: {project.budgetItems?.length ?? 0}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>Proxima acao: {getNextActionHint(project)}</ThemedText>
                    <ThemedText style={styles.itemText}>Orcamento: {budgetStatusLabel[project.budgetStatus]}</ThemedText>
                    <ThemedText
                      style={[
                        styles.itemText,
                        getBudgetStatusTone(project.budgetStatus) === 'danger'
                          ? styles.dangerText
                          : getBudgetStatusTone(project.budgetStatus) === 'warning'
                            ? styles.warningText
                            : getBudgetStatusTone(project.budgetStatus) === 'ok'
                              ? styles.okText
                              : styles.neutralStrongText,
                      ]}>
                      Funil comercial: {budgetStatusLabel[project.budgetStatus]}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Enviado em: {formatDate(project.budgetSentAt)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Visualizado em: {formatDate(project.budgetViewedAt)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Valido ate: {formatDate(project.budgetExpiresAt)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Aceite registrado: {formatDate(project.budgetApprovedAt)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Aprovado por: {project.budgetApprovedByName?.trim() || 'Nao registrado'}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Canal: {project.budgetApprovedChannel ? budgetApprovalChannelLabel[project.budgetApprovedChannel] : 'Nao registrado'}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Validade da proposta: {project.budgetValidityDays ? `${project.budgetValidityDays} dias` : 'Nao definida'}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Condicoes: {project.budgetPaymentTerms?.trim() || 'Nao informadas'}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Desconto: {formatCurrency(project.budgetDiscountCents)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Sinal: {formatCurrency(project.budgetDepositCents)}
                    </ThemedText>
                    <ThemedText style={styles.itemText}>
                      Parcelamento:{' '}
                      {project.budgetInstallmentCount && project.budgetInstallmentCount > 1
                        ? `${project.budgetInstallmentCount}x`
                        : 'Pagamento unico'}
                    </ThemedText>
                    <View style={styles.timelineWrap}>
                      <ThemedText style={styles.blockTitle}>Etapas operacionais</ThemedText>
                      <ThemedText style={styles.itemText}>
                        Etapa atual: {getProjectStageEntries(project)[getProjectStageIndex(project)]?.label ?? 'Levantamento'}
                      </ThemedText>
                      <View style={styles.inlineActionRow}>
                        <Pressable
                          style={styles.actionButton}
                          onPress={() => moveProjectToStage(project, 'back')}>
                          <ThemedText style={styles.actionButtonText}>Voltar etapa</ThemedText>
                        </Pressable>
                        <Pressable
                          style={styles.actionButton}
                          onPress={() => moveProjectToStage(project, 'forward')}>
                          <ThemedText style={styles.actionButtonText}>Avancar etapa</ThemedText>
                        </Pressable>
                      </View>
                      {getProjectStageEntries(project).map((stage, index) => {
                        const stageKey = `${project.id}:${stage.id}`;
                        const isEditingStage = stageEditingKey === stageKey;
                        const currentIndex = getProjectStageIndex(project);
                        const isDone = index < currentIndex || !!stage.completedAt;
                        const isCurrent = index === currentIndex;
                        return (
                          <View key={stageKey} style={styles.stageCard}>
                            <ThemedText
                              style={[
                                styles.itemText,
                                isDone
                                  ? styles.okText
                                  : isCurrent
                                    ? styles.warningText
                                    : styles.neutralStrongText,
                              ]}>
                              {isDone ? '[x]' : isCurrent ? '[>]' : '[ ]'} {stage.label}
                            </ThemedText>
                            <ThemedText style={styles.itemText}>
                              Inicio: {formatDate(stage.startedAt)} | Fim: {formatDate(stage.completedAt)}
                            </ThemedText>
                            <ThemedText style={styles.itemText}>
                              Responsavel: {stage.responsible?.trim() || 'Nao definido'}
                            </ThemedText>
                            <ThemedText style={styles.itemText}>
                              Observacao: {stage.notes?.trim() || 'Sem observacoes'}
                            </ThemedText>
                            {isEditingStage ? (
                              <>
                                <TextInput
                                  value={stageResponsibleDraft}
                                  onChangeText={setStageResponsibleDraft}
                                  placeholder="Responsavel da etapa"
                                  placeholderTextColor={MUTED}
                                  style={styles.input}
                                />
                                <TextInput
                                  value={stageNotesDraft}
                                  onChangeText={setStageNotesDraft}
                                  placeholder="Observacoes da etapa"
                                  placeholderTextColor={MUTED}
                                  style={[styles.input, styles.notesInput]}
                                  multiline
                                />
                                <View style={styles.inlineActionRow}>
                                  <Pressable
                                    style={styles.actionButton}
                                    onPress={() => saveStageDetails(project, stage.id)}>
                                    <ThemedText style={styles.actionButtonText}>Salvar etapa</ThemedText>
                                  </Pressable>
                                  <Pressable style={styles.actionButton} onPress={cancelEditingStage}>
                                    <ThemedText style={styles.actionButtonText}>Cancelar</ThemedText>
                                  </Pressable>
                                </View>
                              </>
                            ) : (
                              <Pressable
                                style={styles.expandButton}
                                onPress={() => startEditingStage(project.id, stage)}>
                                <ThemedText style={styles.expandButtonText}>Editar etapa</ThemedText>
                              </Pressable>
                            )}
                          </View>
                        );
                      })}
                    </View>
                    {project.budgetItems?.length ? (
                      <View style={styles.checklistWrap}>
                        <ThemedText style={styles.blockTitle}>Composicao da proposta</ThemedText>
                        {project.budgetItems.map((item) => (
                          <ThemedText key={item.id} style={styles.itemText}>
                            {item.description}: {formatCurrency(item.amountCents)}
                          </ThemedText>
                        ))}
                      </View>
                    ) : null}
                    <View style={styles.inlineActionRow}>
                      <Pressable
                        style={styles.actionButton}
                        onPress={() =>
                          updateProject(project.id, {
                            budgetStatus: 'visualizado',
                            budgetViewedAt: new Date().toISOString(),
                            status:
                              project.status === 'orcamento_enviado' ? 'aguardando_aprovacao' : project.status,
                          })
                        }>
                        <ThemedText style={styles.actionButtonText}>Marcar visualizado</ThemedText>
                      </Pressable>
                      <Pressable
                        style={styles.actionButton}
                        onPress={() =>
                          updateProject(project.id, {
                            budgetStatus: 'negociacao',
                            budgetNegotiationAt: new Date().toISOString(),
                            status: 'aguardando_aprovacao',
                          })
                        }>
                        <ThemedText style={styles.actionButtonText}>Negociacao</ThemedText>
                      </Pressable>
                      <Pressable
                        style={styles.actionButton}
                        onPress={() =>
                          updateProject(project.id, {
                            budgetStatus: 'reprovado',
                            budgetRejectedAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString(),
                          })
                        }>
                        <ThemedText style={styles.actionButtonText}>Recusar</ThemedText>
                      </Pressable>
                      <Pressable
                        style={styles.actionButton}
                        onPress={() =>
                          updateProject(project.id, {
                            budgetStatus: 'expirado',
                          })
                        }>
                        <ThemedText style={styles.actionButtonText}>Expirar</ThemedText>
                      </Pressable>
                    </View>
                    <View style={styles.afterSalesWrap}>
                      <ThemedText style={styles.blockTitle}>Aceite do cliente</ThemedText>
                      <TextInput
                        value={approvalNameByProject[project.id] ?? project.budgetApprovedByName ?? client?.fullName ?? ''}
                        onChangeText={(value) =>
                          setApprovalNameByProject((current) => ({ ...current, [project.id]: value }))
                        }
                        placeholder="Nome de quem aprovou"
                        placeholderTextColor={MUTED}
                        style={styles.input}
                      />
                      <View style={styles.inlineActionRow}>
                        {(['whatsapp', 'telefone', 'presencial', 'email'] as BudgetApprovalChannel[]).map((channel) => (
                          <Pressable
                            key={`${project.id}-${channel}`}
                            style={[
                              styles.actionButton,
                              (approvalChannelByProject[project.id] ?? project.budgetApprovedChannel ?? 'whatsapp') ===
                                channel && styles.filterButtonActive,
                            ]}
                            onPress={() =>
                              setApprovalChannelByProject((current) => ({
                                ...current,
                                [project.id]: channel,
                              }))
                            }>
                            <ThemedText style={styles.actionButtonText}>
                              {budgetApprovalChannelLabel[channel]}
                            </ThemedText>
                          </Pressable>
                        ))}
                      </View>
                      <TextInput
                        value={approvalNotesByProject[project.id] ?? project.budgetApprovalNotes ?? ''}
                        onChangeText={(value) =>
                          setApprovalNotesByProject((current) => ({ ...current, [project.id]: value }))
                        }
                        placeholder="Observacao comercial do aceite"
                        placeholderTextColor={MUTED}
                        style={[styles.input, styles.notesInput]}
                        multiline
                      />
                      <Pressable style={styles.expandButton} onPress={() => registerBudgetApproval(project)}>
                        <ThemedText style={styles.expandButtonText}>Registrar aceite</ThemedText>
                      </Pressable>
                    </View>
                    <View style={styles.timelineWrap}>
                      <ThemedText style={styles.blockTitle}>Linha do tempo</ThemedText>
                      {buildProjectTimeline({
                        status: project.status,
                        referenceDate: project.referenceDate ?? project.createdAt,
                        estimatedDeliveryDate: project.estimatedDeliveryDate,
                      }).map((stage) => (
                        <View key={`${project.id}-${stage.id}`} style={styles.timelineRow}>
                          <ThemedText
                            style={[
                              styles.timelineDot,
                              stage.done
                                ? styles.okText
                                : stage.isOverdue
                                  ? styles.dangerText
                                  : stage.isCurrent
                                    ? styles.warningText
                                    : styles.neutralStrongText,
                            ]}>
                            {stage.done ? '[x]' : stage.isCurrent ? '[>]' : '[ ]'}
                          </ThemedText>
                          <ThemedText style={styles.itemText}>
                            {stage.label}: {formatDate(stage.plannedAt)}
                          </ThemedText>
                        </View>
                      ))}
                    </View>
                    <View style={styles.checklistWrap}>
                      <ThemedText style={styles.blockTitle}>Template produtivo</ThemedText>
                      {PRODUCTIVITY_TEMPLATE[inferProjectType(project)].map((item) => (
                        <ThemedText key={`${project.id}-${item}`} style={styles.itemText}>
                          [ ] {item}
                        </ThemedText>
                      ))}
                    </View>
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
                      <View style={styles.inlineActionRow}>
                        {(['baixa', 'media', 'alta'] as AfterSalesPriority[]).map((priority) => (
                          <Pressable
                            key={`${project.id}-${priority}`}
                            style={[
                              styles.actionButton,
                              (afterSalesPriorityByProject[project.id] ?? 'media') === priority &&
                                styles.filterButtonActive,
                            ]}
                            onPress={() =>
                              setAfterSalesPriorityByProject((current) => ({
                                ...current,
                                [project.id]: priority,
                              }))
                            }>
                            <ThemedText style={styles.actionButtonText}>
                              Prioridade {afterSalesPriorityLabel[priority]}
                            </ThemedText>
                          </Pressable>
                        ))}
                      </View>
                      <TextInput
                        value={afterSalesDueDateByProject[project.id] ?? ''}
                        onChangeText={(value) =>
                          setAfterSalesDueDateByProject((current) => ({
                            ...current,
                            [project.id]: formatDateInput(value),
                          }))
                        }
                        placeholder="Prazo SLA (DD/MM/AAAA)"
                        placeholderTextColor={MUTED}
                        keyboardType="number-pad"
                        style={styles.input}
                      />
                      <Pressable style={styles.expandButton} onPress={() => addAfterSalesCase(project)}>
                        <ThemedText style={styles.expandButtonText}>Registrar assistencia</ThemedText>
                      </Pressable>

                      {(project.afterSalesCases ?? []).map((item) => (
                        <View key={item.id} style={styles.afterSalesCaseCard}>
                          <ThemedText style={styles.itemText}>{formatDate(item.openedAt)} - {afterSalesStatusLabel[item.status]}</ThemedText>
                          <ThemedText style={styles.itemText}>
                            Prioridade: {afterSalesPriorityLabel[item.priority ?? 'media']} • SLA:{' '}
                            {item.dueAt ? formatDate(item.dueAt) : 'Nao definido'}
                          </ThemedText>
                          <ThemedText
                            style={[
                              styles.itemText,
                              getAfterSalesSlaTone(item) === 'danger'
                                ? styles.dangerText
                                : getAfterSalesSlaTone(item) === 'warning'
                                  ? styles.warningText
                                  : styles.okText,
                            ]}>
                            {getAfterSalesSlaTone(item) === 'danger'
                              ? 'SLA atrasado'
                              : getAfterSalesSlaTone(item) === 'warning'
                                ? 'SLA vence hoje'
                                : 'SLA em dia'}
                          </ThemedText>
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
                      {project.budgetNotes?.trim() ? (
                        <ThemedText style={styles.itemText}>Proposta: {project.budgetNotes}</ThemedText>
                      ) : null}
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
                    onPress={() => registerBudgetApproval(project)}>
                    <ThemedText style={styles.actionButtonText}>Registrar aceite</ThemedText>
                  </Pressable>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() => startProductionWithStockCheck(project)}>
                    <ThemedText style={styles.actionButtonText}>Produzir</ThemedText>
                  </Pressable>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        status: 'entregue',
                        currentStageId: 'entrega',
                        currentStage: 'Entrega',
                        actualDeliveryDate: new Date().toISOString(),
                        stageEntries: getProjectStageEntries(project).map((stage) => ({
                          ...stage,
                          startedAt: stage.startedAt ?? new Date().toISOString(),
                          completedAt: stage.completedAt ?? new Date().toISOString(),
                        })),
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Entregar</ThemedText>
                  </Pressable>
                </View>
                <ThemedText style={styles.projectFooterHint}>
                  {isExpanded ? 'Fim deste projeto' : 'Toque no nome para abrir somente este projeto'}
                </ThemedText>
              </ThemedView>
            );
          })}
          {orderedProjects.length === 0 ? (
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
    marginBottom: 12,
    backgroundColor: '#EEF1F5',
    borderWidth: 1,
    borderColor: '#D3DAE2',
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  cardExpanded: {
    borderColor: '#BCC6D2',
    shadowRadius: 9,
    shadowOffset: { width: 6, height: 6 },
    elevation: 5,
  },
  cardHeaderStrip: {
    marginBottom: 4,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  cardHeaderStripText: {
    color: TEXT,
    fontSize: 12,
    fontWeight: '800',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  cardSummaryBox: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#EDF0F4',
    borderWidth: 1,
    borderColor: '#D8DEE6',
    gap: 2,
  },
  projectTitleArea: {
    flex: 1,
    gap: 2,
  },
  projectTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 17,
  },
  projectMetaText: {
    color: MUTED,
    fontSize: 12,
    fontWeight: '600',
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
  cardDivider: {
    marginTop: 4,
    marginBottom: 2,
    borderTopWidth: 1,
    borderTopColor: '#D3DAE2',
  },
  projectFooterHint: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#D8DEE6',
    color: MUTED,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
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
  timelineWrap: {
    marginTop: 4,
    gap: 3,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stageCard: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 10,
    padding: 8,
    gap: 4,
    backgroundColor: '#EDF0F4',
  },
  timelineDot: {
    minWidth: 24,
    fontWeight: '800',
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

