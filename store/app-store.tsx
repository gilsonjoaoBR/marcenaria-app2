import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import {
  appointmentsMock,
  budgetCatalogItemsMock,
  clientsMock,
  projectsMock,
  stockItemsMock,
  stockMovementsMock,
} from '@/data/mock-data';
import { buildProjectFromVisit } from '@/services/create-project-from-visit';
import type {
  Appointment,
  AppointmentStatus,
  BudgetApprovalChannel,
  BudgetCatalogItem,
  Client,
  InventorySession,
  Project,
  StockItem,
  StockMovement,
  StockMovementType,
} from '@/types/business';

type NewClientInput = Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;
type UpdateClientInput = Partial<Omit<Client, 'id' | 'createdAt' | 'updatedAt'>> & { id: string };
type NewStockItemInput = Omit<StockItem, 'id' | 'createdAt' | 'updatedAt'>;
type UpsertBudgetCatalogItemInput =
  | Omit<BudgetCatalogItem, 'id' | 'createdAt' | 'updatedAt'>
  | (Partial<Omit<BudgetCatalogItem, 'createdAt' | 'updatedAt'>> & { id: string });

type AppStoreValue = {
  clients: Client[];
  projects: Project[];
  appointments: Appointment[];
  budgetCatalogItems: BudgetCatalogItem[];
  stockItems: StockItem[];
  stockMovements: StockMovement[];
  inventorySessions: InventorySession[];
  replaceStoreFromBackup: (input: PersistedState) => void;
  resetDemoData: () => void;
  upsertClient: (input: NewClientInput | UpdateClientInput) => void;
  deleteClient: (clientId: string) => void;
  createAppointment: (input: {
    clientId: string;
    projectId?: string;
    projectBaseName?: string;
    projectQuantity?: number;
    scheduledAt: string;
    durationMinutes: number;
    address: string;
    environment?: string;
    contactName: string;
    contactPhone: string;
    notes?: string;
  }) => void;
  updateAppointment: (input: {
    appointmentId: string;
    clientId: string;
    projectId?: string;
    scheduledAt: string;
    durationMinutes: number;
    address: string;
    environment?: string;
    contactName: string;
    contactPhone: string;
    notes?: string;
  }) => void;
  createBudgetFromAppointment: (input: {
    appointmentId: string;
    budgetSubtotalCents?: number;
    budgetAmountCents: number;
    budgetItems?: Project['budgetItems'];
    budgetDiscountCents?: number;
    budgetDepositCents?: number;
    budgetInstallmentCount?: number;
    budgetTitle?: string;
    budgetValidityDays?: number;
    budgetPaymentTerms?: string;
    budgetNotes?: string;
  }) => void;
  createProjectFromAppointment: (input: {
    appointmentId: string;
    projectName?: string;
    initialStatus?: Project['status'];
    currentStage?: string;
    forceCreate?: boolean;
  }) => { projectId: string; alreadyExisted: boolean } | null;
  acceptProjectBudget: (input: {
    projectId: string;
    approvedByName?: string;
    approvedChannel?: BudgetApprovalChannel;
    approvalNotes?: string;
  }) => void;
  updateProject: (projectId: string, nextData: Partial<Project>) => void;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus) => void;
  deleteAppointment: (appointmentId: string) => void;
  applyStockMovement: (input: {
    itemId: string;
    type: StockMovementType;
    quantity: number;
    projectId?: string;
  }) => void;
  addStockItem: (input: NewStockItemInput) => void;
  upsertBudgetCatalogItem: (input: UpsertBudgetCatalogItemInput) => void;
  createInventorySession: (input: { name: string; category: StockItem['category'] | 'todos' }) => string;
  upsertInventoryCount: (input: { sessionId: string; itemId: string; countedQuantity: number }) => void;
  finishInventorySession: (input: { sessionId: string; applyAdjustments: boolean }) => void;
};

const AppStoreContext = createContext<AppStoreValue | null>(null);
const APP_STORAGE_KEY = '@marcenaria_app:store_v1';

type PersistedState = {
  clients: Client[];
  projects: Project[];
  appointments: Appointment[];
  budgetCatalogItems: BudgetCatalogItem[];
  stockItems: StockItem[];
  stockMovements: StockMovement[];
  inventorySessions: InventorySession[];
};

function addDaysIso(baseIso: string, days: number) {
  const base = new Date(baseIso);
  if (Number.isNaN(base.getTime())) return undefined;
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next.toISOString();
}

function getBudgetExpiresAt(baseIso: string, validityDays?: number) {
  return addDaysIso(baseIso, Math.max(1, validityDays ?? 7));
}

function getAutoStepLabel(step: 'd1' | 'd3' | 'd7', origin: 'visita' | 'orcamento') {
  const originLabel = origin === 'visita' ? 'visita' : 'orcamento';
  if (step === 'd1') return `Follow-up ${originLabel} (D+1)`;
  if (step === 'd3') return `Follow-up ${originLabel} (D+3)`;
  return `Follow-up ${originLabel} (D+7)`;
}

function shouldPreserveManualFollowUp(client: Client) {
  if (!client.nextActionAuto && client.nextActionAt) {
    const timestamp = new Date(client.nextActionAt).getTime();
    return Number.isFinite(timestamp) && timestamp > Date.now();
  }
  return false;
}

function applyAutoFollowUp(
  client: Client,
  input: { origin: 'visita' | 'orcamento'; anchorAt: string }
): Client {
  if (shouldPreserveManualFollowUp(client)) return client;

  const initialStep: 'd1' | 'd3' = input.origin === 'visita' ? 'd1' : 'd3';
  const days = initialStep === 'd1' ? 1 : 3;
  const nextActionAt = addDaysIso(input.anchorAt, days);

  return {
    ...client,
    lastContactAt: input.anchorAt,
    nextActionAuto: true,
    nextActionAutoStep: initialStep,
    nextActionAutoAnchorAt: input.anchorAt,
    nextAction: getAutoStepLabel(initialStep, input.origin),
    nextActionAt,
  };
}

function advanceAutoFollowUp(client: Client, nowIso = new Date().toISOString()): Client {
  if (!client.nextActionAuto || !client.nextActionAutoStep || !client.nextActionAutoAnchorAt || !client.nextActionAt) {
    return client;
  }

  const nowMs = new Date(nowIso).getTime();
  const dueMs = new Date(client.nextActionAt).getTime();
  if (!Number.isFinite(dueMs) || dueMs >= nowMs) return client;

  if (client.nextActionAutoStep === 'd1') {
    return {
      ...client,
      nextActionAutoStep: 'd3',
      nextAction: getAutoStepLabel('d3', 'visita'),
      nextActionAt: addDaysIso(client.nextActionAutoAnchorAt, 3),
    };
  }

  if (client.nextActionAutoStep === 'd3') {
    return {
      ...client,
      nextActionAutoStep: 'd7',
      nextAction: getAutoStepLabel('d7', 'orcamento'),
      nextActionAt: addDaysIso(client.nextActionAutoAnchorAt, 7),
    };
  }

  return client;
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState<Client[]>(clientsMock);
  const [projects, setProjects] = useState<Project[]>(projectsMock);
  const [appointments, setAppointments] = useState<Appointment[]>(appointmentsMock);
  const [budgetCatalogItems, setBudgetCatalogItems] = useState<BudgetCatalogItem[]>(budgetCatalogItemsMock);
  const [stockItems, setStockItems] = useState<StockItem[]>(stockItemsMock);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(stockMovementsMock);
  const [inventorySessions, setInventorySessions] = useState<InventorySession[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);

  const replaceStoreFromBackup = (input: PersistedState) => {
    setClients(input.clients);
    setProjects(input.projects);
    setAppointments(input.appointments);
    setBudgetCatalogItems(input.budgetCatalogItems);
    setStockItems(input.stockItems);
    setStockMovements(input.stockMovements);
    setInventorySessions(input.inventorySessions);
  };

  const resetDemoData = () => {
    setClients(clientsMock);
    setProjects(projectsMock);
    setAppointments(appointmentsMock);
    setBudgetCatalogItems(budgetCatalogItemsMock);
    setStockItems(stockItemsMock);
    setStockMovements(stockMovementsMock);
    setInventorySessions([]);
  };

  useEffect(() => {
    let isMounted = true;

    const hydrateStore = async () => {
      try {
        const raw = await AsyncStorage.getItem(APP_STORAGE_KEY);
        if (!raw) return;

        const parsed = JSON.parse(raw) as Partial<PersistedState>;

        if (parsed.clients) setClients(parsed.clients);
        if (parsed.projects) setProjects(parsed.projects);
        if (parsed.appointments) setAppointments(parsed.appointments);
        if (parsed.budgetCatalogItems) setBudgetCatalogItems(parsed.budgetCatalogItems);
        if (parsed.stockItems) setStockItems(parsed.stockItems);
        if (parsed.stockMovements) setStockMovements(parsed.stockMovements);
        if (parsed.inventorySessions) setInventorySessions(parsed.inventorySessions);
      } catch (error) {
        console.warn('Falha ao carregar dados locais do app.', error);
      } finally {
        if (isMounted) setIsHydrated(true);
      }
    };

    hydrateStore();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;

    const persistStore = async () => {
      try {
        const payload: PersistedState = {
          clients,
          projects,
          appointments,
          budgetCatalogItems,
          stockItems,
          stockMovements,
          inventorySessions,
        };
        await AsyncStorage.setItem(APP_STORAGE_KEY, JSON.stringify(payload));
      } catch (error) {
        console.warn('Falha ao salvar dados locais do app.', error);
      }
    };

    persistStore();
  }, [appointments, budgetCatalogItems, clients, inventorySessions, isHydrated, projects, stockItems, stockMovements]);

  const upsertClient = (input: NewClientInput | UpdateClientInput) => {
    const now = new Date().toISOString();
    if ('id' in input) {
      setClients((current) =>
        current.map((item) => (item.id === input.id ? { ...item, ...input, updatedAt: now } : item))
      );
      return;
    }

    const newClient: Client = {
      id: `cli-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
      ...input,
    };
    setClients((current) => [newClient, ...current]);
  };

  const deleteClient = (clientId: string) => {
    const projectIdsToRemove = projects.filter((item) => item.clientId === clientId).map((item) => item.id);

    setClients((current) => current.filter((item) => item.id !== clientId));
    setProjects((current) => current.filter((item) => item.clientId !== clientId));
    setAppointments((current) => current.filter((item) => item.clientId !== clientId));
    setStockMovements((current) =>
      current.map((item) =>
        item.clientId === clientId || (item.projectId && projectIdsToRemove.includes(item.projectId))
          ? { ...item, clientId: undefined, projectId: undefined }
          : item
      )
    );
  };

  const updateProject = (projectId: string, nextData: Partial<Project>) => {
    setProjects((current) =>
      current.map((item) =>
        item.id === projectId ? { ...item, ...nextData, updatedAt: new Date().toISOString() } : item
      )
    );
  };

  const createAppointment = (input: {
    clientId: string;
    projectId?: string;
    projectBaseName?: string;
    projectQuantity?: number;
    scheduledAt: string;
    durationMinutes: number;
    address: string;
    environment?: string;
    contactName: string;
    contactPhone: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    const quantity = Math.max(1, input.projectQuantity ?? 1);
    let linkedProjectId = input.projectId;

    if (!linkedProjectId && input.projectBaseName?.trim()) {
      const generatedProjects: Project[] = Array.from({ length: quantity }).map((_, index) => ({
        id: `pro-${Date.now()}-${index + 1}`,
        clientId: input.clientId,
        title:
          quantity > 1
            ? `${input.projectBaseName?.trim()} ${index + 1}`
            : input.projectBaseName?.trim() ?? 'Projeto',
        status: 'agendado',
        budgetStatus: 'rascunho',
        createdAt: now,
        updatedAt: now,
      }));

      linkedProjectId = generatedProjects[0]?.id;
      setProjects((current) => [...generatedProjects, ...current]);
    }

    const newAppointment: Appointment = {
      id: `apt-${Date.now()}`,
      clientId: input.clientId,
      projectId: linkedProjectId,
      status: 'agendado',
      scheduledAt: input.scheduledAt,
      durationMinutes: input.durationMinutes,
      address: input.address,
      environment: input.environment,
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      notes: input.notes,
      createdAt: now,
      updatedAt: now,
    };

    setAppointments((current) => [newAppointment, ...current]);
  };

  const updateAppointment = (input: {
    appointmentId: string;
    clientId: string;
    projectId?: string;
    scheduledAt: string;
    durationMinutes: number;
    address: string;
    environment?: string;
    contactName: string;
    contactPhone: string;
    notes?: string;
  }) => {
    const now = new Date().toISOString();
    setAppointments((current) =>
      current.map((item) =>
        item.id === input.appointmentId
          ? {
              ...item,
              clientId: input.clientId,
              projectId: input.projectId,
              scheduledAt: input.scheduledAt,
              durationMinutes: input.durationMinutes,
              address: input.address,
              environment: input.environment,
              contactName: input.contactName,
              contactPhone: input.contactPhone,
              notes: input.notes,
              updatedAt: now,
            }
          : item
      )
    );
  };

  const createBudgetFromAppointment = (input: {
    appointmentId: string;
    budgetSubtotalCents?: number;
    budgetAmountCents: number;
    budgetItems?: Project['budgetItems'];
    budgetDiscountCents?: number;
    budgetDepositCents?: number;
    budgetInstallmentCount?: number;
    budgetTitle?: string;
    budgetValidityDays?: number;
    budgetPaymentTerms?: string;
    budgetNotes?: string;
  }) => {
    const now = new Date().toISOString();
    const appointment = appointments.find((item) => item.id === input.appointmentId);
    if (!appointment) return;

    if (appointment.projectId) {
      setProjects((current) =>
        current.map((item) =>
          item.id === appointment.projectId
            ? {
                ...item,
                status: 'orcamento_enviado',
                budgetStatus: 'enviado',
                budgetTitle: input.budgetTitle?.trim() || item.budgetTitle || item.title,
                budgetSubtotalCents: input.budgetSubtotalCents ?? item.budgetSubtotalCents ?? input.budgetAmountCents,
                budgetAmountCents: input.budgetAmountCents,
                budgetItems: input.budgetItems?.length ? input.budgetItems : item.budgetItems,
                budgetDiscountCents: input.budgetDiscountCents ?? item.budgetDiscountCents,
                budgetDepositCents: input.budgetDepositCents ?? item.budgetDepositCents,
                budgetInstallmentCount: input.budgetInstallmentCount ?? item.budgetInstallmentCount,
                budgetValidityDays: input.budgetValidityDays ?? item.budgetValidityDays ?? 7,
                budgetPaymentTerms: input.budgetPaymentTerms?.trim() || item.budgetPaymentTerms,
                budgetNotes: input.budgetNotes?.trim() || item.budgetNotes,
                budgetSentAt: now,
                budgetViewedAt: undefined,
                budgetNegotiationAt: undefined,
                budgetRejectedAt: undefined,
                budgetExpiresAt: getBudgetExpiresAt(now, input.budgetValidityDays ?? item.budgetValidityDays ?? 7),
                updatedAt: now,
              }
            : item
        )
      );
      setClients((current) =>
        current.map((client) =>
          client.id === appointment.clientId
            ? applyAutoFollowUp(client, {
                origin: 'orcamento',
                anchorAt: now,
              })
            : client
        )
      );
      return;
    }

    const generatedProjectId = `pro-${Date.now()}`;
    const newProject: Project = {
      id: generatedProjectId,
      clientId: appointment.clientId,
      title: input.budgetTitle?.trim() || `Projeto ${appointment.contactName}`,
      status: 'orcamento_enviado',
      budgetStatus: 'enviado',
      budgetTitle: input.budgetTitle?.trim() || `Projeto ${appointment.contactName}`,
      budgetSubtotalCents: input.budgetSubtotalCents ?? input.budgetAmountCents,
      budgetAmountCents: input.budgetAmountCents,
      budgetItems: input.budgetItems?.length ? input.budgetItems : undefined,
      budgetDiscountCents: input.budgetDiscountCents ?? undefined,
      budgetDepositCents: input.budgetDepositCents ?? undefined,
      budgetInstallmentCount: input.budgetInstallmentCount ?? undefined,
      budgetValidityDays: input.budgetValidityDays ?? 7,
      budgetPaymentTerms: input.budgetPaymentTerms?.trim() || undefined,
      budgetNotes: input.budgetNotes?.trim() || undefined,
      budgetSentAt: now,
      budgetViewedAt: undefined,
      budgetNegotiationAt: undefined,
      budgetRejectedAt: undefined,
      budgetExpiresAt: getBudgetExpiresAt(now, input.budgetValidityDays ?? 7),
      siteAddress: appointment.address,
      environment: appointment.environment,
      appointmentId: appointment.id,
      createdAt: now,
      updatedAt: now,
    };

    setProjects((current) => [newProject, ...current]);
    setAppointments((current) =>
      current.map((item) =>
        item.id === input.appointmentId ? { ...item, projectId: generatedProjectId, updatedAt: now } : item
      )
    );
    setClients((current) =>
      current.map((client) =>
        client.id === appointment.clientId
          ? applyAutoFollowUp(client, {
              origin: 'orcamento',
              anchorAt: now,
            })
          : client
      )
    );
  };

  const createProjectFromAppointment = (input: {
    appointmentId: string;
    projectName?: string;
    initialStatus?: Project['status'];
    currentStage?: string;
    forceCreate?: boolean;
  }) => {
    const now = new Date().toISOString();
    const appointment = appointments.find((item) => item.id === input.appointmentId);
    if (!appointment) return null;

    const existingProject = appointment.projectId
      ? projects.find((item) => item.id === appointment.projectId)
      : undefined;

    if (existingProject && !input.forceCreate) {
      return { projectId: existingProject.id, alreadyExisted: true };
    }

    const client = clients.find((item) => item.id === appointment.clientId);
    if (!client) return null;

    const { project, nextAppointmentProjectId } = buildProjectFromVisit({
      appointment,
      client,
      projectName: input.projectName,
      initialStatus: input.initialStatus,
      currentStage: input.currentStage,
    });

    setProjects((current) => [project, ...current]);

    setAppointments((current) =>
      current.map((item) =>
        item.id === input.appointmentId
          ? {
              ...item,
              projectId: nextAppointmentProjectId,
              updatedAt: now,
            }
          : item
      )
    );

    return { projectId: nextAppointmentProjectId, alreadyExisted: false };
  };

  const acceptProjectBudget = (input: {
    projectId: string;
    approvedByName?: string;
    approvedChannel?: BudgetApprovalChannel;
    approvalNotes?: string;
  }) => {
    const now = new Date().toISOString();
    setProjects((current) =>
      current.map((item) =>
        item.id === input.projectId
          ? {
              ...item,
              budgetStatus: 'aprovado',
              status: 'aprovado',
              budgetApprovedAt: now,
              budgetApprovedByName: input.approvedByName?.trim() || item.budgetApprovedByName,
              budgetApprovedChannel: input.approvedChannel ?? item.budgetApprovedChannel,
              budgetApprovalNotes: input.approvalNotes?.trim() || item.budgetApprovalNotes,
              currentStageId: 'aprovacao',
              currentStage: 'Aprovacao',
              stageEntries: (item.stageEntries ?? []).map((stage) =>
                stage.id === 'aprovacao'
                  ? {
                      ...stage,
                      startedAt: stage.startedAt ?? now,
                      completedAt: stage.completedAt ?? now,
                    }
                  : stage
              ),
              updatedAt: now,
            }
          : item
      )
    );
  };

  const updateAppointmentStatus = (appointmentId: string, status: AppointmentStatus) => {
    const now = new Date().toISOString();
    const appointment = appointments.find((item) => item.id === appointmentId);

    setAppointments((current) =>
      current.map((item) => (item.id === appointmentId ? { ...item, status, updatedAt: now } : item))
    );

    if (status === 'realizado' && appointment?.projectId) {
      setProjects((current) =>
        current.map((item) =>
          item.id === appointment.projectId
            ? {
                ...item,
                status: item.status === 'agendado' ? 'visitado' : item.status,
                updatedAt: now,
              }
            : item
        )
      );
    }
    if (status === 'realizado' && appointment) {
      setClients((current) =>
        current.map((client) =>
          client.id === appointment.clientId
            ? applyAutoFollowUp(client, {
                origin: 'visita',
                anchorAt: now,
              })
            : client
        )
      );
    }
  };

  const deleteAppointment = (appointmentId: string) => {
    setAppointments((current) => current.filter((item) => item.id !== appointmentId));
  };

  const applyStockMovement = (input: {
    itemId: string;
    type: StockMovementType;
    quantity: number;
    projectId?: string;
  }) => {
    const now = new Date().toISOString();
    const project = input.projectId ? projects.find((item) => item.id === input.projectId) : undefined;

    setStockItems((current) =>
      current.map((item) =>
        item.id === input.itemId
          ? {
              ...item,
              currentQuantity:
                input.type === 'entrada'
                  ? item.currentQuantity + input.quantity
                  : item.currentQuantity - input.quantity,
              updatedAt: now,
            }
          : item
      )
    );

    setStockMovements((current) => [
      {
        id: `mov-${Date.now()}`,
        itemId: input.itemId,
        type: input.type,
        quantity: input.quantity,
        projectId: input.projectId,
        clientId: project?.clientId,
        occurredAt: now,
        createdAt: now,
      },
      ...current,
    ]);
  };

  const addStockItem = (input: NewStockItemInput) => {
    const now = new Date().toISOString();
    const newItem: StockItem = {
      id: `stk-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
      ...input,
    };
    setStockItems((current) => [newItem, ...current]);
  };

  const upsertBudgetCatalogItem = (input: UpsertBudgetCatalogItemInput) => {
    const now = new Date().toISOString();
    if ('id' in input) {
      setBudgetCatalogItems((current) =>
        current.map((item) =>
          item.id === input.id
            ? {
                ...item,
                ...input,
                updatedAt: now,
              }
            : item
        )
      );
      return;
    }

    const newItem: BudgetCatalogItem = {
      id: `cat-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
      ...input,
    };
    setBudgetCatalogItems((current) => [newItem, ...current]);
  };

  const createInventorySession = (input: { name: string; category: StockItem['category'] | 'todos' }) => {
    const now = new Date().toISOString();
    const id = `inv-${Date.now()}`;
    const session: InventorySession = {
      id,
      name: input.name.trim() || 'Inventario',
      category: input.category ?? 'todos',
      status: 'em_andamento',
      startedAt: now,
      counts: [],
      createdAt: now,
      updatedAt: now,
    };
    setInventorySessions((current) => [session, ...current]);
    return id;
  };

  const upsertInventoryCount = (input: { sessionId: string; itemId: string; countedQuantity: number }) => {
    const now = new Date().toISOString();
    setInventorySessions((current) =>
      current.map((session) => {
        if (session.id !== input.sessionId || session.status !== 'em_andamento') return session;
        const stockItem = stockItems.find((item) => item.id === input.itemId);
        if (!stockItem) return session;
        const systemQuantity = stockItem.currentQuantity;
        const difference = input.countedQuantity - systemQuantity;

        const existing = session.counts.find((item) => item.itemId === input.itemId);
        const nextCounts = existing
          ? session.counts.map((item) =>
              item.itemId === input.itemId
                ? { ...item, countedQuantity: input.countedQuantity, systemQuantity, difference, updatedAt: now }
                : item
            )
          : [
              {
                itemId: input.itemId,
                countedQuantity: input.countedQuantity,
                systemQuantity,
                difference,
                updatedAt: now,
              },
              ...session.counts,
            ];

        return {
          ...session,
          counts: nextCounts,
          updatedAt: now,
        };
      })
    );
  };

  const finishInventorySession = (input: { sessionId: string; applyAdjustments: boolean }) => {
    const now = new Date().toISOString();
    const session = inventorySessions.find((item) => item.id === input.sessionId);
    if (!session || session.status === 'finalizado') return;

    if (input.applyAdjustments) {
      setStockItems((current) =>
        current.map((item) => {
          const counted = session.counts.find((count) => count.itemId === item.id);
          if (!counted) return item;
          return {
            ...item,
            currentQuantity: counted.countedQuantity,
            updatedAt: now,
          };
        })
      );

      const adjustmentMovements = session.counts
        .filter((count) => count.difference !== 0)
        .map((count) => ({
          id: `mov-inv-${Date.now()}-${count.itemId}`,
          itemId: count.itemId,
          type: 'ajuste' as StockMovementType,
          quantity: Math.abs(count.difference),
          occurredAt: now,
          notes: `Ajuste por inventario (${count.difference > 0 ? '+' : '-'}${Math.abs(count.difference)})`,
          createdAt: now,
        }));
      if (adjustmentMovements.length > 0) {
        setStockMovements((current) => [...adjustmentMovements, ...current]);
      }
    }

    setInventorySessions((current) =>
      current.map((item) =>
        item.id === input.sessionId
          ? {
              ...item,
              status: 'finalizado',
              finishedAt: now,
              updatedAt: now,
            }
          : item
      )
    );
  };

  useEffect(() => {
    if (!isHydrated) return;
    const nowIso = new Date().toISOString();
    setClients((current) => current.map((client) => advanceAutoFollowUp(client, nowIso)));
  }, [isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    const nowMs = Date.now();
    setProjects((current) =>
      current.map((project) => {
        if (!project.budgetExpiresAt) return project;
        if (!['enviado', 'visualizado', 'negociacao'].includes(project.budgetStatus)) return project;
        const expiresMs = new Date(project.budgetExpiresAt).getTime();
        if (!Number.isFinite(expiresMs) || expiresMs >= nowMs) return project;
        return {
          ...project,
          budgetStatus: 'expirado',
          updatedAt: new Date().toISOString(),
        };
      })
    );
  }, [isHydrated]);

  const value = useMemo(
    () => ({
      clients,
      projects,
      appointments,
      budgetCatalogItems,
      stockItems,
      stockMovements,
      inventorySessions,
      replaceStoreFromBackup,
      resetDemoData,
      upsertClient,
      deleteClient,
      createAppointment,
      updateAppointment,
      createBudgetFromAppointment,
      createProjectFromAppointment,
      acceptProjectBudget,
      updateProject,
      updateAppointmentStatus,
      deleteAppointment,
      applyStockMovement,
      addStockItem,
      upsertBudgetCatalogItem,
      createInventorySession,
      upsertInventoryCount,
      finishInventorySession,
    }),
    [appointments, budgetCatalogItems, clients, inventorySessions, projects, stockItems, stockMovements]
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore() {
  const context = useContext(AppStoreContext);
  if (!context) {
    throw new Error('useAppStore must be used within AppStoreProvider');
  }
  return context;
}
