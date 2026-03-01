import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import {
  appointmentsMock,
  clientsMock,
  projectsMock,
  stockItemsMock,
  stockMovementsMock,
} from '@/data/mock-data';
import type {
  Appointment,
  AppointmentStatus,
  Client,
  Project,
  StockItem,
  StockMovement,
  StockMovementType,
} from '@/types/business';

type NewClientInput = Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;
type UpdateClientInput = Partial<Omit<Client, 'id' | 'createdAt' | 'updatedAt'>> & { id: string };

type AppStoreValue = {
  clients: Client[];
  projects: Project[];
  appointments: Appointment[];
  stockItems: StockItem[];
  stockMovements: StockMovement[];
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
    contactName: string;
    contactPhone: string;
    notes?: string;
  }) => void;
  createBudgetFromAppointment: (input: { appointmentId: string; budgetAmountCents: number }) => void;
  updateProject: (projectId: string, nextData: Partial<Project>) => void;
  updateAppointmentStatus: (appointmentId: string, status: AppointmentStatus) => void;
  applyStockMovement: (input: {
    itemId: string;
    type: StockMovementType;
    quantity: number;
    projectId?: string;
  }) => void;
};

const AppStoreContext = createContext<AppStoreValue | null>(null);
const APP_STORAGE_KEY = '@marcenaria_app:store_v1';

type PersistedState = {
  clients: Client[];
  projects: Project[];
  appointments: Appointment[];
  stockItems: StockItem[];
  stockMovements: StockMovement[];
};

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [clients, setClients] = useState<Client[]>(clientsMock);
  const [projects, setProjects] = useState<Project[]>(projectsMock);
  const [appointments, setAppointments] = useState<Appointment[]>(appointmentsMock);
  const [stockItems, setStockItems] = useState<StockItem[]>(stockItemsMock);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(stockMovementsMock);
  const [isHydrated, setIsHydrated] = useState(false);

  const resetDemoData = () => {
    setClients(clientsMock);
    setProjects(projectsMock);
    setAppointments(appointmentsMock);
    setStockItems(stockItemsMock);
    setStockMovements(stockMovementsMock);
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
        if (parsed.stockItems) setStockItems(parsed.stockItems);
        if (parsed.stockMovements) setStockMovements(parsed.stockMovements);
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
          stockItems,
          stockMovements,
        };
        await AsyncStorage.setItem(APP_STORAGE_KEY, JSON.stringify(payload));
      } catch (error) {
        console.warn('Falha ao salvar dados locais do app.', error);
      }
    };

    persistStore();
  }, [appointments, clients, isHydrated, projects, stockItems, stockMovements]);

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
              contactName: input.contactName,
              contactPhone: input.contactPhone,
              notes: input.notes,
              updatedAt: now,
            }
          : item
      )
    );
  };

  const createBudgetFromAppointment = (input: { appointmentId: string; budgetAmountCents: number }) => {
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
                budgetAmountCents: input.budgetAmountCents,
                budgetSentAt: now,
                updatedAt: now,
              }
            : item
        )
      );
      return;
    }

    const generatedProjectId = `pro-${Date.now()}`;
    const newProject: Project = {
      id: generatedProjectId,
      clientId: appointment.clientId,
      title: `Projeto ${appointment.contactName}`,
      status: 'orcamento_enviado',
      budgetStatus: 'enviado',
      budgetAmountCents: input.budgetAmountCents,
      budgetSentAt: now,
      createdAt: now,
      updatedAt: now,
    };

    setProjects((current) => [newProject, ...current]);
    setAppointments((current) =>
      current.map((item) =>
        item.id === input.appointmentId ? { ...item, projectId: generatedProjectId, updatedAt: now } : item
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

  const value = useMemo(
    () => ({
      clients,
      projects,
      appointments,
      stockItems,
      stockMovements,
      resetDemoData,
      upsertClient,
      deleteClient,
      createAppointment,
      updateAppointment,
      createBudgetFromAppointment,
      updateProject,
      updateAppointmentStatus,
      applyStockMovement,
    }),
    [appointments, clients, projects, stockItems, stockMovements]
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
