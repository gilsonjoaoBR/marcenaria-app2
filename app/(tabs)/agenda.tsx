import { useEffect, useMemo, useRef, useState } from 'react';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import {
  Alert,
  Dimensions,
  Image,
  Keyboard,
  LayoutChangeEvent,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppMetrics, AppPalette, Shadows } from '@/constants/theme';
import { buildBudgetPdfHtml } from '@/services/budget-pdf';
import { loadBusinessProfile } from '@/services/business-profile';
import { suggestBudgetCompositionByEnvironment, sumBudgetItems } from '@/services/budget-templates';
import type {
  AppointmentStatus,
  BudgetCatalogItem,
  BudgetLineItem,
  ProjectStatus,
} from '@/types/business';

const statusLabel = {
  agendado: 'Agendado',
  realizado: 'Realizado',
  cancelado: 'Cancelado',
};

const initialProjectStatusLabel: Record<ProjectStatus, string> = {
  agendado: 'Agendado',
  visitado: 'Em elaboracao',
  orcamento_enviado: 'Orcamento enviado',
  aguardando_aprovacao: 'Aguardando orcamento',
  aprovado: 'Aprovado',
  em_producao: 'Em producao',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

type AppointmentForm = {
  clientId: string;
  projectId: string;
  projectBaseName: string;
  projectQuantity: string;
  date: string;
  time: string;
  durationMinutes: string;
  address: string;
  environment: string;
  contactName: string;
  contactPhone: string;
  notes: string;
};

type FeedbackType = 'success' | 'error';
type AppointmentQuickFilter = 'todos' | AppointmentStatus;

const EMPTY_FORM: AppointmentForm = {
  clientId: '',
  projectId: '',
  projectBaseName: '',
  projectQuantity: '1',
  date: '',
  time: '',
  durationMinutes: '60',
  address: '',
  environment: '',
  contactName: '',
  contactPhone: '',
  notes: '',
};

type ProjectFromVisitDraft = {
  projectName: string;
  initialStatus: ProjectStatus;
  currentStage: string;
};

type BudgetDraft = {
  title: string;
  validityDays: string;
  discount: string;
  deposit: string;
  installments: string;
  paymentTerms: string;
  notes: string;
};

type BudgetLineItemDraft = {
  id: string;
  description: string;
  amount: string;
};

const INITIAL_PROJECT_STAGE = 'Visita/Medicao';
const DEFAULT_BUDGET_VALIDITY_DAYS = '7';

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(value: string) {
  const date = new Date(value);
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatTimeOnly(value: string) {
  const date = new Date(value);
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function buildDateFromForm(date: string, time: string) {
  const parsed = parsePtBrDateTime(date.trim(), time.trim() || '09:00');
  if (parsed) return new Date(parsed);

  const fallback = new Date();
  fallback.setSeconds(0, 0);
  fallback.setMinutes(0);
  if (!time.trim()) fallback.setHours(Math.max(fallback.getHours() + 1, 8));
  return fallback;
}

function parsePtBrDateTime(date: string, time: string) {
  const [day, month, year] = date.split('/').map(Number);
  const [hours, minutes] = time.split(':').map(Number);

  if (!day || !month || !year || hours == null || minutes == null) return null;
  if (month < 1 || month > 12) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  const parsed = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.getFullYear() !== year) return null;
  if (parsed.getMonth() !== month - 1) return null;
  if (parsed.getDate() !== day) return null;
  if (parsed.getHours() !== hours) return null;
  if (parsed.getMinutes() !== minutes) return null;
  return parsed.toISOString();
}

function formatDateInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function formatTimeInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function formatCurrencyInput(value: string) {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';

  const cents = Number(digits);
  const integerPart = Math.floor(cents / 100).toString();
  const decimalPart = (cents % 100).toString().padStart(2, '0');
  const groupedIntegerPart = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${groupedIntegerPart},${decimalPart}`;
}

function formatCurrencyFromCents(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function getStatusStyle(status: keyof typeof statusLabel) {
  if (status === 'realizado') return 'statusDone';
  if (status === 'cancelado') return 'statusCanceled';
  return 'statusScheduled';
}

function getReminderLabel(scheduledAt: string, status: AppointmentStatus) {
  if (status !== 'agendado') return null;
  const diffMs = new Date(scheduledAt).getTime() - Date.now();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));

  if (diffMinutes < 0) return 'Atrasado';
  if (diffMinutes <= 120) return 'Hoje';
  if (diffMinutes <= 24 * 60) return 'Em 24h';
  if (diffMinutes <= 48 * 60) return 'Em 48h';
  return null;
}

export default function AgendaScreen() {
  const params = useLocalSearchParams<{ clientId?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    appointments,
    budgetCatalogItems,
    clients,
    projects,
    updateAppointmentStatus,
    createAppointment,
    updateAppointment,
    createBudgetFromAppointment,
    createProjectFromAppointment,
    deleteAppointment,
    upsertBudgetCatalogItem,
  } = useAppStore();
  const [form, setForm] = useState<AppointmentForm>(EMPTY_FORM);
  const [budgetValuesByAppointment, setBudgetValuesByAppointment] = useState<Record<string, string>>(
    {}
  );
  const [budgetDraftByAppointment, setBudgetDraftByAppointment] = useState<Record<string, BudgetDraft>>(
    {}
  );
  const [budgetItemsByAppointment, setBudgetItemsByAppointment] = useState<
    Record<string, BudgetLineItemDraft[]>
  >({});
  const [isCreatingAppointment, setIsCreatingAppointment] = useState(false);
  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [showClientsList, setShowClientsList] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [agendaSearch, setAgendaSearch] = useState('');
  const [catalogSearchByAppointment, setCatalogSearchByAppointment] = useState<Record<string, string>>({});
  const [showCatalogByAppointment, setShowCatalogByAppointment] = useState<Record<string, boolean>>({});
  const [appointmentQuickFilter, setAppointmentQuickFilter] =
    useState<AppointmentQuickFilter>('todos');
  const [expandedAppointmentId, setExpandedAppointmentId] = useState<string | null>(null);
  const [actionMenuAppointmentId, setActionMenuAppointmentId] = useState<string | null>(null);
  const [pdfLoadingAppointmentId, setPdfLoadingAppointmentId] = useState<string | null>(null);
  const [appointmentCardOffsets, setAppointmentCardOffsets] = useState<Record<string, number>>({});
  const [projectDraftByAppointment, setProjectDraftByAppointment] = useState<
    Record<string, ProjectFromVisitDraft>
  >({});
  const [projectConfirmAppointmentId, setProjectConfirmAppointmentId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: FeedbackType; message: string } | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef<ScrollView | null>(null);
  const formScrollRef = useRef<ScrollView | null>(null);
  const consumedClientParamRef = useRef<string | null>(null);
  const isEditingAppointment = Boolean(editingAppointmentId);
  const formMaxHeight = Math.max(
    260,
    Math.min(
      620,
      Dimensions.get('window').height - insets.top - insets.bottom - keyboardHeight - 120
    )
  );

  const filteredProjects = useMemo(
    () => projects.filter((project) => project.clientId === form.clientId),
    [form.clientId, projects]
  );

  const filteredClients = useMemo(() => {
    const query = clientSearch.trim().toLowerCase();
    if (!query) return clients;
    return clients.filter((client) => client.fullName.toLowerCase().includes(query));
  }, [clientSearch, clients]);

  const filteredAppointments = useMemo(() => {
    const normalizeText = (value: string) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const searchQuery = normalizeText(agendaSearch);

    const base = appointments.filter((appointment) => {
      if (appointmentQuickFilter !== 'todos' && appointment.status !== appointmentQuickFilter) {
        return false;
      }

      if (!searchQuery) return true;

      const clientName =
        clients.find((client) => client.id === appointment.clientId)?.fullName ?? '';

      const searchable = normalizeText(
        [appointment.contactName, appointment.contactPhone, appointment.address, clientName].join(
          ' '
        )
      );

      return searchable.includes(searchQuery);
    });

    const statusPriority: Record<AppointmentStatus, number> = {
      agendado: 0,
      realizado: 1,
      cancelado: 2,
    };

    return [...base].sort((a, b) => {
      const byStatus = statusPriority[a.status] - statusPriority[b.status];
      if (byStatus !== 0) return byStatus;

      const aTime = new Date(a.scheduledAt).getTime();
      const bTime = new Date(b.scheduledAt).getTime();
      if (a.status === 'agendado') return aTime - bTime;
      return bTime - aTime;
    });
  }, [agendaSearch, appointmentQuickFilter, appointments, clients]);

  const updateField = (field: keyof AppointmentForm, value: string) => {
    if (field === 'date') {
      setForm((current) => ({ ...current, date: formatDateInput(value) }));
      setFeedback(null);
      return;
    }

    if (field === 'time') {
      setForm((current) => ({ ...current, time: formatTimeInput(value) }));
      setFeedback(null);
      return;
    }

    setForm((current) => ({ ...current, [field]: value }));
    setFeedback(null);
  };

  const showError = (message: string) => {
    setFeedback({ type: 'error', message });
  };

  const showSuccess = (message: string) => {
    setFeedback({ type: 'success', message });
  };

  const getDefaultProjectNameFromAppointment = (appointmentId: string) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return 'Projeto';
    const client = clients.find((item) => item.id === appointment.clientId);
    const clientName = client?.fullName ?? appointment.contactName;
    if (appointment.environment?.trim()) return `${appointment.environment.trim()} - ${clientName}`;
    return `Projeto - ${clientName}`;
  };

  const getProjectDraft = (appointmentId: string): ProjectFromVisitDraft => {
    return (
      projectDraftByAppointment[appointmentId] ?? {
        projectName: getDefaultProjectNameFromAppointment(appointmentId),
        initialStatus: 'visitado',
        currentStage: INITIAL_PROJECT_STAGE,
      }
    );
  };

  const updateProjectDraft = (
    appointmentId: string,
    patch: Partial<ProjectFromVisitDraft>
  ) => {
    setProjectDraftByAppointment((current) => ({
      ...current,
      [appointmentId]: {
        ...getProjectDraft(appointmentId),
        ...patch,
      },
    }));
  };

  const getDefaultBudgetTitle = (appointmentId: string) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return 'Projeto de marcenaria sob medida';
    const client = clients.find((item) => item.id === appointment.clientId);
    const clientName = client?.fullName ?? appointment.contactName;
    if (appointment.environment?.trim()) {
      return `${appointment.environment.trim()} - ${clientName}`;
    }
    return `Projeto - ${clientName}`;
  };

  const getBudgetDraft = (appointmentId: string): BudgetDraft => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    const project = appointment?.projectId
      ? projects.find((item) => item.id === appointment.projectId)
      : undefined;

    return (
      budgetDraftByAppointment[appointmentId] ?? {
        title: project?.budgetTitle?.trim() || getDefaultBudgetTitle(appointmentId),
        validityDays: String(project?.budgetValidityDays ?? DEFAULT_BUDGET_VALIDITY_DAYS),
        discount: project?.budgetDiscountCents ? formatCurrencyInput(String(project.budgetDiscountCents)) : '',
        deposit: project?.budgetDepositCents ? formatCurrencyInput(String(project.budgetDepositCents)) : '',
        installments: String(project?.budgetInstallmentCount ?? 1),
        paymentTerms:
          project?.budgetPaymentTerms?.trim() ||
          '50% na aprovacao e 50% na entrega/instalacao.',
        notes:
          project?.budgetNotes?.trim() ||
          appointment?.notes?.trim() ||
          'Valores sujeitos a confirmacao final de medidas, ferragens e acabamento.',
      }
    );
  };

  const updateBudgetDraft = (appointmentId: string, patch: Partial<BudgetDraft>) => {
    setBudgetDraftByAppointment((current) => ({
      ...current,
      [appointmentId]: {
        ...getBudgetDraft(appointmentId),
        ...patch,
      },
    }));
  };

  const getBudgetItems = (appointmentId: string): BudgetLineItemDraft[] => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    const project = appointment?.projectId
      ? projects.find((item) => item.id === appointment.projectId)
      : undefined;

    if (budgetItemsByAppointment[appointmentId]) {
      return budgetItemsByAppointment[appointmentId];
    }

    if (project?.budgetItems?.length) {
      return project.budgetItems.map((item) => ({
        id: item.id,
        description: item.description,
        amount: formatCurrencyInput(String(item.amountCents)),
      }));
    }

    return [];
  };

  const setBudgetItems = (appointmentId: string, items: BudgetLineItemDraft[]) => {
    setBudgetItemsByAppointment((current) => ({
      ...current,
      [appointmentId]: items,
    }));

    const totalCents = items.reduce((total, item) => total + (parseBudgetToCents(item.amount) ?? 0), 0);
    setBudgetValuesByAppointment((current) => ({
      ...current,
      [appointmentId]: totalCents > 0 ? formatCurrencyInput(String(totalCents)) : current[appointmentId] ?? '',
    }));
  };

  const addBudgetItem = (appointmentId: string) => {
    const currentItems = getBudgetItems(appointmentId);
    setBudgetItems(appointmentId, [
      ...currentItems,
      {
        id: `budget-item-${Date.now()}`,
        description: '',
        amount: '',
      },
    ]);
  };

  const updateBudgetItem = (
    appointmentId: string,
    itemId: string,
    patch: Partial<BudgetLineItemDraft>
  ) => {
    const nextItems = getBudgetItems(appointmentId).map((item) =>
      item.id === itemId ? { ...item, ...patch } : item
    );
    setBudgetItems(appointmentId, nextItems);
  };

  const removeBudgetItem = (appointmentId: string, itemId: string) => {
    const nextItems = getBudgetItems(appointmentId).filter((item) => item.id !== itemId);
    setBudgetItems(appointmentId, nextItems);
  };

  const getCatalogSearch = (appointmentId: string) => catalogSearchByAppointment[appointmentId] ?? '';

  const getVisibleCatalogItems = (appointmentId: string) => {
    const query = getCatalogSearch(appointmentId)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

    const base = [...budgetCatalogItems].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    if (!query) return base;
    return base.filter((item) =>
      `${item.title} ${item.notes ?? ''} ${item.type}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(query)
    );
  };

  const addCatalogItemToBudget = (appointmentId: string, item: BudgetCatalogItem) => {
    const currentItems = getBudgetItems(appointmentId);
    setBudgetItems(appointmentId, [
      ...currentItems,
      {
        id: `budget-item-${Date.now()}`,
        description: item.title,
        amount: formatCurrencyInput(String(item.defaultAmountCents)),
      },
    ]);
  };

  const saveBudgetItemToCatalog = (appointmentId: string, itemId: string) => {
    const item = getBudgetItems(appointmentId).find((entry) => entry.id === itemId);
    if (!item?.description.trim()) {
      showError('Informe a descricao do item antes de salvar no catalogo.');
      return;
    }
    const amountCents = parseBudgetToCents(item.amount);
    if (!amountCents) {
      showError('Informe um valor valido para salvar no catalogo.');
      return;
    }

    upsertBudgetCatalogItem({
      title: item.description.trim(),
      type: 'servico',
      defaultAmountCents: amountCents,
      notes: 'Salvo a partir do orcamento',
    });
    showSuccess('Item salvo no catalogo.');
  };

  const mapBudgetItemsForStorage = (appointmentId: string): BudgetLineItem[] => {
    return getBudgetItems(appointmentId)
      .map((item) => ({
        id: item.id,
        description: item.description.trim(),
        amountCents: parseBudgetToCents(item.amount) ?? 0,
      }))
      .filter((item) => item.description && item.amountCents > 0);
  };

  const applyBudgetTemplate = (appointmentId: string, environment?: string) => {
    const template = suggestBudgetCompositionByEnvironment(environment);
    if (!template) return;

    updateBudgetDraft(appointmentId, { title: template.title });
    setBudgetItems(
      appointmentId,
      template.items.map((item) => ({
        id: item.id,
        description: item.description,
        amount: formatCurrencyInput(String(item.amountCents)),
      }))
    );
    setBudgetValuesByAppointment((current) => ({
      ...current,
      [appointmentId]: formatCurrencyInput(String(sumBudgetItems(template.items))),
    }));
  };

  useEffect(() => {
    const clientIdParam = Array.isArray(params.clientId) ? params.clientId[0] : params.clientId;
    if (!clientIdParam || consumedClientParamRef.current === clientIdParam) return;

    const client = clients.find((item) => item.id === clientIdParam);
    if (!client) return;

    setForm({
      ...EMPTY_FORM,
      clientId: client.id,
      contactName: client.fullName,
      contactPhone: client.phone,
      address: client.address,
      environment: '',
    });
    setIsCreatingAppointment(true);
    setEditingAppointmentId(null);
    setShowClientsList(false);
    setClientSearch('');
    setFeedback(null);
    consumedClientParamRef.current = clientIdParam;
  }, [clients, params.clientId]);

  useEffect(() => {
    if (!feedback || feedback.type !== 'success') return;
    const timer = setTimeout(() => {
      setFeedback(null);
    }, 2200);
    return () => clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      setTimeout(() => {
        formScrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const resetFormState = () => {
    setForm(EMPTY_FORM);
    setEditingAppointmentId(null);
    setShowClientsList(false);
    setClientSearch('');
    setIsCreatingAppointment(false);
  };

  const startEditingAppointment = (appointmentId: string) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;

    setForm({
      clientId: appointment.clientId,
      projectId: appointment.projectId ?? '',
      projectBaseName: '',
      projectQuantity: '1',
      date: formatDateOnly(appointment.scheduledAt),
      time: formatTimeOnly(appointment.scheduledAt),
      durationMinutes: String(appointment.durationMinutes),
      address: appointment.address,
      environment: appointment.environment ?? '',
      contactName: appointment.contactName,
      contactPhone: appointment.contactPhone,
      notes: appointment.notes ?? '',
    });
    setEditingAppointmentId(appointment.id);
    setShowClientsList(false);
    setClientSearch('');
    setFeedback(null);
    setIsCreatingAppointment(true);
  };

  const saveAppointment = () => {
    if (!form.clientId) {
      showError('Selecione um cliente.');
      return;
    }

    const scheduledAt = parsePtBrDateTime(form.date.trim(), form.time.trim());
    if (!scheduledAt) {
      showError('Data/Hora invalida. Use DD/MM/AAAA e HH:MM.');
      return;
    }
    if (new Date(scheduledAt).getTime() < Date.now()) {
      showError('Nao e permitido agendar em data/hora passada.');
      return;
    }

    const durationMinutes = Number(form.durationMinutes);
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      showError('Duracao invalida.');
      return;
    }
    const scheduleStart = new Date(scheduledAt).getTime();
    const scheduleEnd = scheduleStart + durationMinutes * 60 * 1000;

    const conflictingAppointment = appointments.find((item) => {
      if (item.id === editingAppointmentId) return false;
      if (item.status !== 'agendado') return false;

      const existingStart = new Date(item.scheduledAt).getTime();
      const existingEnd = existingStart + item.durationMinutes * 60 * 1000;
      return scheduleStart < existingEnd && scheduleEnd > existingStart;
    });
    if (conflictingAppointment) {
      showError(
        `Conflito de horario com ${conflictingAppointment.contactName} (${formatDateTime(
          conflictingAppointment.scheduledAt
        )}).`
      );
      return;
    }

    if (!form.address.trim() || !form.contactName.trim() || !form.contactPhone.trim()) {
      showError('Preencha endereco, contato e telefone.');
      return;
    }

    const projectQuantity = Number(form.projectQuantity || '1');
    if (!Number.isInteger(projectQuantity) || projectQuantity <= 0) {
      showError('Quantidade de projetos invalida.');
      return;
    }

    if (editingAppointmentId) {
      updateAppointment({
        appointmentId: editingAppointmentId,
        clientId: form.clientId,
        projectId: form.projectId || undefined,
        scheduledAt,
        durationMinutes,
        address: form.address.trim(),
        environment: form.environment.trim() || undefined,
        contactName: form.contactName.trim(),
        contactPhone: form.contactPhone.trim(),
        notes: form.notes.trim() || undefined,
      });
      resetFormState();
      showSuccess('Agendamento atualizado com sucesso.');
      return;
    }

    createAppointment({
      clientId: form.clientId,
      projectId: form.projectId || undefined,
      projectBaseName: form.projectBaseName.trim() || undefined,
      projectQuantity,
      scheduledAt,
      durationMinutes,
      address: form.address.trim(),
      environment: form.environment.trim() || undefined,
      contactName: form.contactName.trim(),
      contactPhone: form.contactPhone.trim(),
      notes: form.notes.trim() || undefined,
    });

    setForm((current) => ({
      ...EMPTY_FORM,
      clientId: current.clientId,
      contactName: clients.find((item) => item.id === current.clientId)?.fullName ?? '',
      contactPhone: clients.find((item) => item.id === current.clientId)?.phone ?? '',
      address: clients.find((item) => item.id === current.clientId)?.address ?? '',
      environment: '',
    }));
    setShowClientsList(false);
    setClientSearch('');
    setIsCreatingAppointment(false);
    showSuccess('Agendamento criado com sucesso.');
  };

  const parseBudgetToCents = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) return null;

    const cents = Number(digits);
    if (!Number.isFinite(cents) || cents <= 0) return null;
    return cents;
  };

  const parseValidityDays = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) return 7;
    const parsed = Number(digits);
    if (!Number.isFinite(parsed) || parsed <= 0) return 7;
    return Math.min(parsed, 60);
  };

  const parseInstallmentCount = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) return 1;
    const parsed = Number(digits);
    if (!Number.isFinite(parsed) || parsed <= 1) return 1;
    return Math.min(parsed, 24);
  };

  const getBudgetCommercialSummary = (appointmentId: string, draft: BudgetDraft) => {
    const subtotalCents = parseBudgetToCents(budgetValuesByAppointment[appointmentId] ?? '') ?? 0;
    const discountCents = parseBudgetToCents(draft.discount) ?? 0;
    const depositCents = parseBudgetToCents(draft.deposit) ?? 0;
    const installmentCount = parseInstallmentCount(draft.installments);
    const finalAmountCents = Math.max(subtotalCents - discountCents, 0);
    const safeDepositCents = Math.min(depositCents, finalAmountCents);
    const remainingCents = Math.max(finalAmountCents - safeDepositCents, 0);
    const installmentValueCents =
      installmentCount > 1 ? Math.round(remainingCents / installmentCount) : remainingCents;

    return {
      subtotalCents,
      discountCents,
      depositCents: safeDepositCents,
      installmentCount,
      finalAmountCents,
      remainingCents,
      installmentValueCents,
    };
  };

  const generateAndShareBudgetPdf = async (
    appointmentId: string,
    budgetAmountCents: number,
    budgetDraft: BudgetDraft
  ) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) {
      showError('Agendamento nao encontrado para gerar PDF.');
      return;
    }

    const client = clients.find((item) => item.id === appointment.clientId);
    const project = appointment.projectId
      ? projects.find((item) => item.id === appointment.projectId)
      : undefined;

    const businessProfile = await loadBusinessProfile();
    const commercialSummary = getBudgetCommercialSummary(appointmentId, budgetDraft);
    const html = buildBudgetPdfHtml({
      appointment,
      client,
      project,
      businessProfile,
      budgetAmountCents: commercialSummary.finalAmountCents || budgetAmountCents,
      budgetSubtotalCents: commercialSummary.subtotalCents || budgetAmountCents,
      budgetItems: mapBudgetItemsForStorage(appointmentId),
      budgetDiscountCents: commercialSummary.discountCents,
      budgetDepositCents: commercialSummary.depositCents,
      budgetInstallmentCount: commercialSummary.installmentCount,
      budgetTitle: budgetDraft.title.trim() || getDefaultBudgetTitle(appointmentId),
      budgetValidityDays: parseValidityDays(budgetDraft.validityDays),
      budgetPaymentTerms: budgetDraft.paymentTerms.trim(),
      budgetNotes: budgetDraft.notes.trim(),
    });

    try {
      setPdfLoadingAppointmentId(appointmentId);
      const { uri } = await Print.printToFileAsync({ html });
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        showError('Compartilhamento indisponivel neste dispositivo.');
        return;
      }

      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Orcamento - ${client?.fullName ?? appointment.contactName}`,
      });
      showSuccess('PDF do orcamento pronto para envio.');
    } catch {
      showError('Falha ao gerar/compartilhar PDF do orcamento.');
    } finally {
      setPdfLoadingAppointmentId(null);
    }
  };

  const handleAppointmentCardLayout =
    (appointmentId: string) => (event: LayoutChangeEvent) => {
      const offsetY = event.nativeEvent.layout.y;
      setAppointmentCardOffsets((current) => {
        if (current[appointmentId] === offsetY) return current;
        return { ...current, [appointmentId]: offsetY };
      });
    };

  const handleToggleAppointmentDetails = (appointmentId: string) => {
    setExpandedAppointmentId((current) => (current === appointmentId ? null : appointmentId));
    setActionMenuAppointmentId(null);
  };

  const handleOpenAppointmentActions = (appointmentId: string) => {
    setExpandedAppointmentId(appointmentId);
    setActionMenuAppointmentId(appointmentId);
  };

  const handleDeleteAppointment = (appointmentId: string, contactName: string) => {
    Alert.alert('Excluir agendamento', `Tem certeza que deseja excluir o agendamento de ${contactName}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          deleteAppointment(appointmentId);
          setExpandedAppointmentId((current) => (current === appointmentId ? null : current));
          setActionMenuAppointmentId((current) => (current === appointmentId ? null : current));
          showSuccess('Agendamento excluido com sucesso.');
        },
      },
    ]);
  };

  const openProjectConfirmation = (appointmentId: string) => {
    setProjectConfirmAppointmentId(appointmentId);
    if (!projectDraftByAppointment[appointmentId]) {
      setProjectDraftByAppointment((current) => ({
        ...current,
        [appointmentId]: getProjectDraft(appointmentId),
      }));
    }
  };

  const openExistingProject = (projectId: string) => {
    router.push({
      pathname: '/(tabs)/projetos',
      params: { projectId },
    });
  };

  const handleCreateProjectFromVisit = (appointmentId: string, forceCreate = false) => {
    const draft = getProjectDraft(appointmentId);
    const result = createProjectFromAppointment({
      appointmentId,
      projectName: draft.projectName,
      initialStatus: draft.initialStatus,
      currentStage: draft.currentStage,
      forceCreate,
    });

    if (!result) {
      showError('Nao foi possivel criar projeto para esta visita.');
      return;
    }

    if (result.alreadyExisted && !forceCreate) {
      showSuccess('Ja existe um projeto vinculado a esta visita.');
      openExistingProject(result.projectId);
      return;
    }

    setProjectConfirmAppointmentId(null);
    showSuccess('Projeto criado a partir da visita.');
    openExistingProject(result.projectId);
  };

  const handleFormFieldFocus = () => {
    if (keyboardHeight <= 0) return;
    setTimeout(() => {
      formScrollRef.current?.scrollToEnd({ animated: true });
    }, 180);
  };

  const openDatePicker = () => {
    Keyboard.dismiss();
    setShowDatePicker(true);
  };

  const openTimePicker = () => {
    Keyboard.dismiss();
    setShowTimePicker(true);
  };

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;

    const now = new Date();
    const nextDate = new Date(selectedDate);
    if (
      nextDate.getFullYear() < now.getFullYear() ||
      (nextDate.getFullYear() === now.getFullYear() && nextDate.getMonth() < now.getMonth()) ||
      (nextDate.getFullYear() === now.getFullYear() &&
        nextDate.getMonth() === now.getMonth() &&
        nextDate.getDate() < now.getDate())
    ) {
      showError('Nao e permitido agendar em data passada.');
      return;
    }

    setForm((current) => ({
      ...current,
      date: formatDateOnly(nextDate.toISOString()),
    }));
    setFeedback(null);
  };

  const handleTimeChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowTimePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;

    setForm((current) => ({
      ...current,
      time: formatTimeOnly(selectedDate.toISOString()),
    }));
    setFeedback(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ThemedView style={styles.container}>
        <View style={styles.headerSection}>
          <View style={styles.topBar}>
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
              <IconSymbol size={26} name="chevron.left" color={AppPalette.ink} />
            </Pressable>
            <Pressable onPress={() => router.replace('/')}>
              <IconSymbol size={24} name="house.fill" color={AppPalette.ink} />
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
            <Pressable
              style={styles.primaryTopButton}
              onPress={() => {
                if (isCreatingAppointment) {
                  resetFormState();
                  return;
                }
                setIsCreatingAppointment(true);
                setEditingAppointmentId(null);
                setFeedback(null);
                setShowClientsList(false);
              }}>
              <ThemedText style={styles.primaryTopButtonText}>
                {isCreatingAppointment
                  ? editingAppointmentId
                    ? 'Cancelar edicao'
                    : 'Fechar novo agendamento'
                  : 'Novo agendamento'}
              </ThemedText>
            </Pressable>
          </View>
        </View>
        <View style={styles.sectionDivider} />
        <ThemedText style={styles.sectionTitle}>AGENDA DE VISITAS</ThemedText>
        {!isCreatingAppointment ? (
          <>
            <ThemedText style={styles.subtitle}>Toque no nome para ver mais detalhes.</ThemedText>
            <ThemedText style={styles.subtitle}>Segure o dedo no nome para editar ou excluir.</ThemedText>
            <TextInput
              value={agendaSearch}
              onChangeText={setAgendaSearch}
              placeholder="Buscar por cliente, contato, telefone ou endereco"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <View style={styles.quickFilterRow}>
              <Pressable
                style={[styles.quickFilterButton, appointmentQuickFilter === 'todos' && styles.quickFilterButtonActive]}
                onPress={() => setAppointmentQuickFilter('todos')}>
                <ThemedText style={styles.quickFilterText}>Todos</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.quickFilterButton, appointmentQuickFilter === 'agendado' && styles.quickFilterButtonActive]}
                onPress={() => setAppointmentQuickFilter('agendado')}>
                <ThemedText style={styles.quickFilterText}>Agendados</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.quickFilterButton, appointmentQuickFilter === 'realizado' && styles.quickFilterButtonActive]}
                onPress={() => setAppointmentQuickFilter('realizado')}>
                <ThemedText style={styles.quickFilterText}>Realizados</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.quickFilterButton, appointmentQuickFilter === 'cancelado' && styles.quickFilterButtonActive]}
                onPress={() => setAppointmentQuickFilter('cancelado')}>
                <ThemedText style={styles.quickFilterText}>Cancelados</ThemedText>
              </Pressable>
            </View>
          </>
        ) : null}

        {feedback ? (
          <View
            style={[
              styles.feedbackBanner,
              feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
            ]}>
            <ThemedText style={styles.feedbackText}>{feedback.message}</ThemedText>
          </View>
        ) : null}

        {isCreatingAppointment ? (
          <View
            style={[
              styles.createModeWrapper,
              keyboardHeight > 0 && styles.createModeWrapperKeyboard,
            ]}>
          <ThemedView
            style={[
              styles.formCard,
              isEditingAppointment && styles.formCardEditing,
            ]}>
            <ThemedText style={styles.formTitle}>
              {editingAppointmentId ? 'Editar agendamento' : 'Novo agendamento'}
            </ThemedText>

            <ThemedText style={styles.fieldLabel}>Cliente</ThemedText>
            {clients.length > 0 ? (
              <>
                <Pressable
                  style={styles.selectButton}
                  onPress={() => setShowClientsList((current) => !current)}>
                  <ThemedText style={styles.buttonTextDark}>
                    {form.clientId
                      ? clients.find((item) => item.id === form.clientId)?.fullName ?? 'Selecionar cliente'
                      : 'Clientes'}
                  </ThemedText>
                </Pressable>

                {showClientsList ? (
                  <View style={styles.clientListWrap}>
                    <TextInput
                      value={clientSearch}
                      onChangeText={setClientSearch}
                    placeholder="Buscar cliente"
                    placeholderTextColor={AppPalette.inkMuted}
                    style={styles.input}
                    />
                    <ScrollView style={styles.clientListScroll}>
                      {filteredClients.map((client) => (
                        <Pressable
                          key={client.id}
                          style={[
                            styles.selectButton,
                            form.clientId === client.id && styles.selectButtonActive,
                          ]}
                          onPress={() => {
                            setForm((current) => ({
                              ...current,
                              clientId: client.id,
                              projectId: '',
                              contactName: client.fullName,
                              contactPhone: client.phone,
                              address: client.address,
                            }));
                            setShowClientsList(false);
                            setClientSearch('');
                          }}>
                          <ThemedText style={styles.buttonTextDark}>{client.fullName}</ThemedText>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                ) : null}
              </>
            ) : (
              <View style={styles.emptyState}>
                <ThemedText style={styles.errorText}>
                  Nenhum cliente cadastrado. Cadastre em Clientes para agendar.
                </ThemedText>
                <Pressable style={styles.emptyCtaButton} onPress={() => router.push('/(tabs)/clientes')}>
                  <ThemedText style={styles.emptyCtaButtonText}>Ir para Clientes</ThemedText>
                </Pressable>
              </View>
            )}

            {!showClientsList ? (
                <ScrollView
                  ref={formScrollRef}
                  style={[styles.formScroll, { maxHeight: formMaxHeight }]}
                contentContainerStyle={[
                  styles.formScrollContent,
                  { paddingBottom: insets.bottom + 32 + Math.max(keyboardHeight * 0.15, 0) },
                ]}
                keyboardShouldPersistTaps="always"
                keyboardDismissMode="interactive"
                nestedScrollEnabled>
                {filteredProjects.length ? (
                  <>
                    <ThemedText style={styles.fieldLabel}>Projeto (opcional)</ThemedText>
                    <View style={styles.selectWrap}>
                      <Pressable
                        style={[styles.selectButton, !form.projectId && styles.selectButtonActive]}
                        onPress={() => updateField('projectId', '')}>
                        <ThemedText style={styles.buttonTextDark}>Sem projeto</ThemedText>
                      </Pressable>
                      {filteredProjects.map((project) => (
                        <Pressable
                          key={project.id}
                          style={[
                            styles.selectButton,
                            form.projectId === project.id && styles.selectButtonActive,
                          ]}
                          onPress={() => updateField('projectId', project.id)}>
                          <ThemedText style={styles.buttonTextDark}>{project.title}</ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : null}

                <TextInput
                  value={form.projectBaseName}
                  onChangeText={(value) => updateField('projectBaseName', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Nome base do projeto (opcional)"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                  editable={!editingAppointmentId}
                />
                <TextInput
                  value={form.projectQuantity}
                  onChangeText={(value) => updateField('projectQuantity', value.replace(/\D/g, ''))}
                  onFocus={handleFormFieldFocus}
                  placeholder="Quantidade de projetos"
                  placeholderTextColor={AppPalette.inkMuted}
                  keyboardType="number-pad"
                  style={styles.input}
                  editable={!editingAppointmentId}
                />

                <View style={styles.inlineFields}>
                  <Pressable
                    style={[styles.input, styles.inputHalf, styles.inputSelector]}
                    onPress={openDatePicker}>
                    <ThemedText style={form.date ? styles.inputSelectorText : styles.inputPlaceholder}>
                      {form.date || 'Selecionar data'}
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    style={[styles.input, styles.inputHalf, styles.inputSelector]}
                    onPress={openTimePicker}>
                    <ThemedText style={form.time ? styles.inputSelectorText : styles.inputPlaceholder}>
                      {form.time || 'Selecionar hora'}
                    </ThemedText>
                  </Pressable>
                </View>

                <TextInput
                  value={form.durationMinutes}
                  onChangeText={(value) => updateField('durationMinutes', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Duracao (min)"
                  placeholderTextColor={AppPalette.inkMuted}
                  keyboardType="number-pad"
                  style={styles.input}
                />
                <TextInput
                  value={form.address}
                  onChangeText={(value) => updateField('address', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Endereco"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                />
                <TextInput
                  value={form.environment}
                  onChangeText={(value) => updateField('environment', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Ambiente (opcional)"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                />
                <TextInput
                  value={form.contactName}
                  onChangeText={(value) => updateField('contactName', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Nome do contato"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                />
                <TextInput
                  value={form.contactPhone}
                  onChangeText={(value) => updateField('contactPhone', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Telefone do contato"
                  placeholderTextColor={AppPalette.inkMuted}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
                <TextInput
                  value={form.notes}
                  onChangeText={(value) => updateField('notes', value)}
                  onFocus={handleFormFieldFocus}
                  placeholder="Observacoes (opcional)"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                />

                <Pressable
                  style={[styles.actionButton, clients.length === 0 && styles.buttonDisabled]}
                  onPress={saveAppointment}
                  disabled={clients.length === 0}>
                  <ThemedText style={styles.buttonTextDark}>
                    {editingAppointmentId ? 'Salvar alteracoes' : 'Salvar agendamento'}
                  </ThemedText>
                </Pressable>
              </ScrollView>
            ) : null}
          </ThemedView>
          </View>
        ) : null}

        {!isCreatingAppointment ? (
          <>
            <ThemedText style={styles.resultCount}>{filteredAppointments.length} agendamento(s)</ThemedText>

            <ScrollView
              ref={scrollViewRef}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onTouchStart={() => {
                if (isEditingAppointment) {
                  resetFormState();
                }
              }}
              contentContainerStyle={styles.content}>

              {filteredAppointments.length === 0 ? (
                <ThemedView style={styles.emptyState}>
                  <ThemedText style={styles.emptyStateTitle}>Nenhum agendamento encontrado</ThemedText>
                  <ThemedText style={styles.subtitle}>Ajuste os filtros ou a busca para localizar registros.</ThemedText>
                  <View style={styles.emptyActionsRow}>
                    <Pressable
                      style={styles.emptyCtaButton}
                      onPress={() => {
                        setAgendaSearch('');
                        setAppointmentQuickFilter('todos');
                      }}>
                      <ThemedText style={styles.emptyCtaButtonText}>Limpar filtros</ThemedText>
                    </Pressable>
                    <Pressable
                      style={styles.emptyCtaButton}
                      onPress={() => {
                        setIsCreatingAppointment(true);
                        setEditingAppointmentId(null);
                        setFeedback(null);
                      }}>
                      <ThemedText style={styles.emptyCtaButtonText}>Novo agendamento</ThemedText>
                    </Pressable>
                  </View>
                </ThemedView>
              ) : null}

          {filteredAppointments.map((appointment) => (
                <ThemedView key={appointment.id} style={styles.card} onLayout={handleAppointmentCardLayout(appointment.id)}>
              {(() => {
                const linkedProject = appointment.projectId
                  ? projects.find((project) => project.id === appointment.projectId)
                  : undefined;
                const isProjectConfirmOpen = projectConfirmAppointmentId === appointment.id;
                const draft = getProjectDraft(appointment.id);
                const budgetDraft = getBudgetDraft(appointment.id);
                const budgetItems = getBudgetItems(appointment.id);
                const commercialSummary = getBudgetCommercialSummary(appointment.id, budgetDraft);
                const visibleCatalogItems = getVisibleCatalogItems(appointment.id);
                const isCatalogOpen = showCatalogByAppointment[appointment.id] ?? false;
                return (
                  <>
              <View style={styles.row}>
                <Pressable
                  style={styles.appointmentNameArea}
                  onPress={() => handleToggleAppointmentDetails(appointment.id)}
                  onLongPress={() => handleOpenAppointmentActions(appointment.id)}
                  delayLongPress={600}>
                  <ThemedText style={styles.listTitle}>{appointment.contactName}</ThemedText>
                  <ThemedText style={styles.listSubtext}>{formatDateTime(appointment.scheduledAt)}</ThemedText>
                </Pressable>
                <View style={styles.statusCol}>
                  <ThemedText style={[styles.badgeText, styles[getStatusStyle(appointment.status)]]}>
                    {statusLabel[appointment.status]}
                  </ThemedText>
                  {getReminderLabel(appointment.scheduledAt, appointment.status) ? (
                    <ThemedText style={styles.reminderText}>
                      {getReminderLabel(appointment.scheduledAt, appointment.status)}
                    </ThemedText>
                  ) : null}
                </View>
              </View>

              {expandedAppointmentId === appointment.id ? (
                <View style={styles.detailBlock}>
                  {actionMenuAppointmentId === appointment.id ? (
                    <View style={styles.detailActions}>
                      <Pressable
                        style={styles.ghostButton}
                        onPress={() => {
                          startEditingAppointment(appointment.id);
                          setActionMenuAppointmentId(null);
                        }}>
                        <ThemedText style={styles.ghostButtonText}>Editar</ThemedText>
                      </Pressable>
                      <Pressable
                        style={styles.ghostButton}
                        onPress={() => handleDeleteAppointment(appointment.id, appointment.contactName)}>
                        <ThemedText style={styles.ghostButtonText}>Excluir</ThemedText>
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      <ThemedText style={styles.detailText}>{appointment.address}</ThemedText>
                      {appointment.environment ? (
                        <ThemedText style={styles.detailText}>Ambiente: {appointment.environment}</ThemedText>
                      ) : null}
                      <ThemedText style={styles.detailText}>Telefone: {appointment.contactPhone}</ThemedText>
                      {linkedProject ? (
                        <View style={styles.infoBanner}>
                          <ThemedText style={styles.infoBannerText}>Ja existe um projeto para esta visita.</ThemedText>
                          <Pressable
                            style={styles.inlineLinkButton}
                            onPress={() => openExistingProject(linkedProject.id)}>
                            <ThemedText style={styles.inlineLinkButtonText}>Abrir projeto</ThemedText>
                          </Pressable>
                        </View>
                      ) : null}

                      <Pressable
                        style={styles.actionButton}
                        onPress={() => openProjectConfirmation(appointment.id)}>
                        <ThemedText style={styles.buttonTextDark}>Criar projeto desta visita</ThemedText>
                      </Pressable>

                      {isProjectConfirmOpen ? (
                        <View style={styles.projectConfirmCard}>
                          <ThemedText style={styles.formTitle}>Confirmar criacao de projeto</ThemedText>
                          <ThemedText style={styles.detailText}>Cliente: {appointment.contactName}</ThemedText>
                          <ThemedText style={styles.detailText}>
                            Data/hora: {formatDateTime(appointment.scheduledAt)}
                          </ThemedText>
                          <ThemedText style={styles.detailText}>Local/obra: {appointment.address}</ThemedText>
                          <ThemedText style={styles.detailText}>
                            Ambiente: {appointment.environment?.trim() || 'Nao informado'}
                          </ThemedText>
                          <TextInput
                            value={draft.projectName}
                            onChangeText={(value) =>
                              updateProjectDraft(appointment.id, { projectName: value })
                            }
                            placeholder="Nome do projeto"
                            placeholderTextColor={AppPalette.inkMuted}
                            style={styles.input}
                          />
                          <View style={styles.selectWrap}>
                            {(['visitado', 'aguardando_aprovacao'] as ProjectStatus[]).map((status) => (
                              <Pressable
                                key={`${appointment.id}-${status}`}
                                style={[
                                  styles.selectButton,
                                  draft.initialStatus === status && styles.selectButtonActive,
                                ]}
                                onPress={() =>
                                  updateProjectDraft(appointment.id, { initialStatus: status })
                                }>
                                <ThemedText style={styles.buttonTextDark}>
                                  {initialProjectStatusLabel[status]}
                                </ThemedText>
                              </Pressable>
                            ))}
                          </View>
                          <TextInput
                            value={draft.currentStage}
                            onChangeText={(value) =>
                              updateProjectDraft(appointment.id, { currentStage: value })
                            }
                            placeholder="Etapa inicial"
                            placeholderTextColor={AppPalette.inkMuted}
                            style={styles.input}
                          />
                          <View style={styles.actionsRow}>
                            <Pressable
                              style={styles.actionButton}
                              onPress={() => setProjectConfirmAppointmentId(null)}>
                              <ThemedText style={styles.buttonTextDark}>Cancelar</ThemedText>
                            </Pressable>
                            <Pressable
                              style={styles.actionButton}
                              onPress={() => handleCreateProjectFromVisit(appointment.id)}>
                              <ThemedText style={styles.buttonTextDark}>Criar projeto</ThemedText>
                            </Pressable>
                            {linkedProject ? (
                              <Pressable
                                style={styles.actionButton}
                                onPress={() => handleCreateProjectFromVisit(appointment.id, true)}>
                                <ThemedText style={styles.buttonTextDark}>Criar mesmo assim</ThemedText>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                      ) : null}

                      <TextInput
                        value={budgetValuesByAppointment[appointment.id] ?? ''}
                        onChangeText={(value) => {
                          setFeedback(null);
                          setBudgetValuesByAppointment((current) => ({
                            ...current,
                            [appointment.id]: formatCurrencyInput(value),
                          }));
                        }}
                        onFocus={() => {
                          const targetOffset = Math.max(0, (appointmentCardOffsets[appointment.id] ?? 0) - 16);
                          setTimeout(() => {
                            scrollViewRef.current?.scrollTo({ y: targetOffset, animated: true });
                          }, 80);
                        }}
                        placeholder="Valor do orcamento (ex: 4.500,00)"
                        placeholderTextColor={AppPalette.inkMuted}
                        keyboardType="decimal-pad"
                        style={styles.input}
                      />
                      <View style={styles.projectConfirmCard}>
                        <ThemedText style={styles.formTitle}>Detalhes da proposta</ThemedText>
                        <TextInput
                          value={budgetDraft.title}
                          onChangeText={(value) => updateBudgetDraft(appointment.id, { title: value })}
                          placeholder="Titulo do orcamento"
                          placeholderTextColor={AppPalette.inkMuted}
                          style={styles.input}
                        />
                        <View style={styles.inlineFields}>
                          <TextInput
                            value={budgetDraft.validityDays}
                            onChangeText={(value) =>
                              updateBudgetDraft(appointment.id, {
                                validityDays: value.replace(/\D/g, '').slice(0, 2),
                              })
                            }
                            placeholder="Validade em dias"
                            placeholderTextColor={AppPalette.inkMuted}
                            keyboardType="number-pad"
                            style={[styles.input, styles.inputHalf]}
                          />
                          <TextInput
                            value={budgetDraft.paymentTerms}
                            onChangeText={(value) =>
                              updateBudgetDraft(appointment.id, { paymentTerms: value })
                            }
                            placeholder="Condicoes de pagamento"
                            placeholderTextColor={AppPalette.inkMuted}
                            style={[styles.input, styles.inputHalf]}
                          />
                        </View>
                        <View style={styles.inlineFields}>
                          <TextInput
                            value={budgetDraft.discount}
                            onChangeText={(value) =>
                              updateBudgetDraft(appointment.id, { discount: formatCurrencyInput(value) })
                            }
                            placeholder="Desconto"
                            placeholderTextColor={AppPalette.inkMuted}
                            keyboardType="decimal-pad"
                            style={[styles.input, styles.inputHalf]}
                          />
                          <TextInput
                            value={budgetDraft.deposit}
                            onChangeText={(value) =>
                              updateBudgetDraft(appointment.id, { deposit: formatCurrencyInput(value) })
                            }
                            placeholder="Sinal"
                            placeholderTextColor={AppPalette.inkMuted}
                            keyboardType="decimal-pad"
                            style={[styles.input, styles.inputHalf]}
                          />
                        </View>
                        <TextInput
                          value={budgetDraft.installments}
                          onChangeText={(value) =>
                            updateBudgetDraft(appointment.id, {
                              installments: value.replace(/\D/g, '').slice(0, 2),
                            })
                          }
                          placeholder="Quantidade de parcelas"
                          placeholderTextColor={AppPalette.inkMuted}
                          keyboardType="number-pad"
                          style={styles.input}
                        />
                        <TextInput
                          value={budgetDraft.notes}
                          onChangeText={(value) => updateBudgetDraft(appointment.id, { notes: value })}
                          placeholder="Observacoes da proposta"
                          placeholderTextColor={AppPalette.inkMuted}
                          style={[styles.input, styles.multilineInput]}
                          multiline
                        />
                        <View style={styles.inlineActionRow}>
                          <Pressable
                            style={styles.ghostButton}
                            onPress={() => applyBudgetTemplate(appointment.id, appointment.environment)}>
                            <ThemedText style={styles.ghostButtonText}>Aplicar modelo do ambiente</ThemedText>
                          </Pressable>
                          <Pressable
                            style={styles.ghostButton}
                            onPress={() => addBudgetItem(appointment.id)}>
                            <ThemedText style={styles.ghostButtonText}>Adicionar item</ThemedText>
                          </Pressable>
                          <Pressable
                            style={styles.ghostButton}
                            onPress={() =>
                              setShowCatalogByAppointment((current) => ({
                                ...current,
                                [appointment.id]: !isCatalogOpen,
                              }))
                            }>
                            <ThemedText style={styles.ghostButtonText}>
                              {isCatalogOpen ? 'Fechar catalogo' : 'Usar catalogo'}
                            </ThemedText>
                          </Pressable>
                        </View>
                        {isCatalogOpen ? (
                          <View style={styles.catalogWrap}>
                            <TextInput
                              value={getCatalogSearch(appointment.id)}
                              onChangeText={(value) =>
                                setCatalogSearchByAppointment((current) => ({
                                  ...current,
                                  [appointment.id]: value,
                                }))
                              }
                              placeholder="Buscar produto/servico do catalogo"
                              placeholderTextColor={AppPalette.inkMuted}
                              style={styles.input}
                            />
                            <ScrollView nestedScrollEnabled style={styles.catalogScroll}>
                              <View style={styles.catalogList}>
                                {visibleCatalogItems.map((catalogItem) => (
                                  <View key={catalogItem.id} style={styles.catalogItemCard}>
                                    <View style={styles.catalogItemHeader}>
                                      <ThemedText style={styles.fieldLabel}>{catalogItem.title}</ThemedText>
                                      <ThemedText style={styles.helperText}>
                                        {catalogItem.type === 'produto' ? 'Produto' : 'Servico'}
                                      </ThemedText>
                                    </View>
                                    <ThemedText style={styles.helperText}>
                                      {formatCurrencyFromCents(catalogItem.defaultAmountCents)}
                                    </ThemedText>
                                    {catalogItem.notes ? (
                                      <ThemedText style={styles.helperText}>{catalogItem.notes}</ThemedText>
                                    ) : null}
                                    <Pressable
                                      style={styles.ghostButton}
                                      onPress={() => addCatalogItemToBudget(appointment.id, catalogItem)}>
                                      <ThemedText style={styles.ghostButtonText}>Adicionar ao orcamento</ThemedText>
                                    </Pressable>
                                  </View>
                                ))}
                                {visibleCatalogItems.length === 0 ? (
                                  <ThemedText style={styles.helperText}>
                                    Nenhum item encontrado no catalogo.
                                  </ThemedText>
                                ) : null}
                              </View>
                            </ScrollView>
                          </View>
                        ) : null}
                        {budgetItems.length > 0 ? (
                          <View style={styles.budgetItemsWrap}>
                            {budgetItems.map((item, index) => (
                              <View key={item.id} style={styles.budgetItemCard}>
                                <ThemedText style={styles.helperText}>Item {index + 1}</ThemedText>
                                <TextInput
                                  value={item.description}
                                  onChangeText={(value) =>
                                    updateBudgetItem(appointment.id, item.id, { description: value })
                                  }
                                  placeholder="Descricao do servico/item"
                                  placeholderTextColor={AppPalette.inkMuted}
                                  style={styles.input}
                                />
                                <View style={styles.inlineFields}>
                                  <TextInput
                                    value={item.amount}
                                    onChangeText={(value) =>
                                      updateBudgetItem(appointment.id, item.id, {
                                        amount: formatCurrencyInput(value),
                                      })
                                    }
                                    placeholder="Valor"
                                    placeholderTextColor={AppPalette.inkMuted}
                                    keyboardType="decimal-pad"
                                    style={[styles.input, styles.inputHalf]}
                                  />
                                  <Pressable
                                    style={[styles.ghostButton, styles.budgetRemoveButton]}
                                    onPress={() => removeBudgetItem(appointment.id, item.id)}>
                                    <ThemedText style={styles.ghostButtonText}>Remover</ThemedText>
                                  </Pressable>
                                  <Pressable
                                    style={[styles.ghostButton, styles.budgetRemoveButton]}
                                    onPress={() => saveBudgetItemToCatalog(appointment.id, item.id)}>
                                    <ThemedText style={styles.ghostButtonText}>Salvar no catalogo</ThemedText>
                                  </Pressable>
                                </View>
                              </View>
                            ))}
                          </View>
                        ) : null}
                        <View style={styles.budgetSummaryCard}>
                          <ThemedText style={styles.helperText}>
                            Valor base: {formatCurrencyFromCents(commercialSummary.subtotalCents)}
                          </ThemedText>
                          <ThemedText style={styles.helperText}>
                            Desconto: {formatCurrencyFromCents(commercialSummary.discountCents)}
                          </ThemedText>
                          <ThemedText style={styles.helperText}>
                            Total final: {formatCurrencyFromCents(commercialSummary.finalAmountCents)}
                          </ThemedText>
                          <ThemedText style={styles.helperText}>
                            Sinal: {formatCurrencyFromCents(commercialSummary.depositCents)}
                          </ThemedText>
                          <ThemedText style={styles.helperText}>
                            Parcelamento:{' '}
                            {commercialSummary.installmentCount > 1
                              ? `${commercialSummary.installmentCount}x de ${formatCurrencyFromCents(
                                  commercialSummary.installmentValueCents
                                )}`
                              : 'Pagamento unico'}
                          </ThemedText>
                        </View>
                      </View>

                      <View style={styles.actionsRow}>
                        <Pressable
                          style={styles.actionButton}
                          onPress={() => {
                            updateAppointmentStatus(appointment.id, 'realizado');
                            showSuccess('Agendamento marcado como realizado.');
                          }}>
                          <ThemedText style={styles.buttonTextDark}>Marcar realizado</ThemedText>
                        </Pressable>
                        <Pressable
                          style={styles.actionButton}
                          onPress={() => {
                            updateAppointmentStatus(appointment.id, 'cancelado');
                            showSuccess('Agendamento cancelado.');
                          }}>
                          <ThemedText style={styles.buttonTextDark}>Cancelar</ThemedText>
                        </Pressable>
                        <Pressable
                          style={[
                            styles.actionButton,
                            pdfLoadingAppointmentId === appointment.id && styles.buttonDisabled,
                          ]}
                          disabled={pdfLoadingAppointmentId === appointment.id}
                          onPress={async () => {
                            const budgetSubtotalCents = parseBudgetToCents(
                              budgetValuesByAppointment[appointment.id] ?? ''
                            );
                            if (!budgetSubtotalCents) {
                              showError('Informe um valor de orcamento valido antes de gerar.');
                              return;
                            }
                            if (commercialSummary.finalAmountCents <= 0) {
                              showError('O total final do orcamento precisa ser maior que zero.');
                              return;
                            }
                            if (commercialSummary.depositCents > commercialSummary.finalAmountCents) {
                              showError('O sinal nao pode ser maior que o total final.');
                              return;
                            }

                            createBudgetFromAppointment({
                              appointmentId: appointment.id,
                              budgetSubtotalCents,
                              budgetAmountCents: commercialSummary.finalAmountCents,
                              budgetItems: mapBudgetItemsForStorage(appointment.id),
                              budgetDiscountCents: commercialSummary.discountCents,
                              budgetDepositCents: commercialSummary.depositCents,
                              budgetInstallmentCount: commercialSummary.installmentCount,
                              budgetTitle: budgetDraft.title,
                              budgetValidityDays: parseValidityDays(budgetDraft.validityDays),
                              budgetPaymentTerms: budgetDraft.paymentTerms,
                              budgetNotes: budgetDraft.notes,
                            });
                            setBudgetValuesByAppointment((current) => ({
                              ...current,
                              [appointment.id]: '',
                            }));
                            setBudgetItemsByAppointment((current) => ({
                              ...current,
                              [appointment.id]: [],
                            }));
                            await generateAndShareBudgetPdf(
                              appointment.id,
                              commercialSummary.finalAmountCents,
                              budgetDraft
                            );
                          }}>
                          <ThemedText style={styles.buttonTextDark}>
                            {pdfLoadingAppointmentId === appointment.id ? 'Gerando PDF...' : 'Gerar orcamento'}
                          </ThemedText>
                        </Pressable>
                      </View>

                      <ThemedText style={styles.helperText}>Pressione e segure para editar ou excluir.</ThemedText>
                    </>
                  )}
                </View>
              ) : null}
                  </>
                );
              })()}
                </ThemedView>
              ))}
            </ScrollView>
          </>
        ) : null}
      </ThemedView>
      {showDatePicker ? (
        <DateTimePicker
          value={buildDateFromForm(form.date, form.time)}
          mode="date"
          display={Platform.OS === 'android' ? 'calendar' : 'default'}
          minimumDate={new Date()}
          onChange={handleDateChange}
        />
      ) : null}
      {showTimePicker ? (
        <DateTimePicker
          value={buildDateFromForm(form.date, form.time)}
          mode="time"
          display={Platform.OS === 'android' ? 'clock' : 'spinner'}
          onChange={handleTimeChange}
        />
      ) : null}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: AppPalette.bg,
  },
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: AppPalette.bg,
    padding: AppMetrics.spaceLg,
    gap: AppMetrics.spaceMd,
  },
  headerSection: {
    borderRadius: 16,
    padding: 10,
    backgroundColor: AppPalette.bg,
    ...Shadows.card,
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
    backgroundColor: AppPalette.bg,
    ...Shadows.card,
  },
  logoText: {
    color: AppPalette.inkMuted,
    fontWeight: '700',
  },
  logoImage: {
    width: '92%',
    height: '92%',
  },
  primaryTopButton: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#5B636E',
  },
  primaryTopButtonText: {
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
    color: AppPalette.ink,
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 24,
  },
  subtitle: {
    color: AppPalette.inkMuted,
    textAlign: 'center',
  },
  quickFilterRow: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between',
  },
  quickFilterButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 6,
    paddingVertical: 7,
    backgroundColor: AppPalette.surfaceMuted,
    alignItems: 'center',
  },
  quickFilterButtonActive: {
    backgroundColor: AppPalette.primarySoft,
    borderColor: '#E6B181',
  },
  quickFilterText: {
    color: AppPalette.ink,
    fontWeight: '700',
    fontSize: 12,
  },
  formTitle: {
    color: AppPalette.ink,
    fontWeight: '800',
    fontSize: 18,
  },
  formCard: {
    backgroundColor: AppPalette.surface,
    borderRadius: AppMetrics.radiusMd,
    borderWidth: 1,
    borderColor: AppPalette.border,
    padding: AppMetrics.spaceMd,
    gap: AppMetrics.spaceSm,
    ...Shadows.card,
  },
  createModeWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
  createModeWrapperKeyboard: {
    justifyContent: 'flex-start',
    paddingTop: 8,
  },
  formCardEditing: {
    borderColor: AppPalette.info,
    borderWidth: 1.5,
    backgroundColor: '#FDFEFE',
  },
  formScroll: {},
  formScrollContent: {
    gap: 8,
    paddingBottom: 18,
  },
  filtersCard: {
    backgroundColor: AppPalette.surface,
    borderRadius: AppMetrics.radiusMd,
    borderWidth: 1,
    borderColor: AppPalette.border,
    padding: AppMetrics.spaceMd,
    gap: AppMetrics.spaceSm,
    ...Shadows.card,
  },
  fieldLabel: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
  selectWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  clientListWrap: {
    gap: 8,
  },
  clientListScroll: {
    maxHeight: 180,
  },
  selectButton: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: AppPalette.surfaceMuted,
  },
  selectButtonActive: {
    backgroundColor: AppPalette.primarySoft,
    borderColor: '#E6B181',
  },
  input: {
    borderWidth: 1,
    borderColor: '#B8C2CC',
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
    color: AppPalette.ink,
  },
  inputSelector: {
    justifyContent: 'center',
  },
  inputSelectorText: {
    color: AppPalette.ink,
    fontSize: 14,
  },
  inputPlaceholder: {
    color: AppPalette.inkMuted,
    fontSize: 14,
  },
  multilineInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  inlineFields: {
    flexDirection: 'row',
    gap: 8,
  },
  inputHalf: {
    flex: 1,
  },
  errorText: {
    color: AppPalette.danger,
  },
  feedbackBanner: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  feedbackSuccess: {
    backgroundColor: '#DFF4E9',
    borderColor: AppPalette.success,
  },
  feedbackError: {
    backgroundColor: '#FDE7E5',
    borderColor: AppPalette.danger,
  },
  feedbackText: {
    color: AppPalette.ink,
    fontWeight: '600',
  },
  resultCount: {
    color: AppPalette.ink,
    fontWeight: '700',
    textAlign: 'center',
  },
  content: {
    gap: 12,
    paddingBottom: 260,
  },
  emptyState: {
    backgroundColor: AppPalette.surface,
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusMd,
    padding: AppMetrics.spaceMd,
    gap: 6,
    ...Shadows.card,
  },
  emptyStateTitle: {
    color: AppPalette.ink,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  emptyCtaButton: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: AppPalette.surfaceMuted,
  },
  emptyCtaButtonText: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
  card: {
    backgroundColor: AppPalette.surface,
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusMd,
    padding: AppMetrics.spaceMd,
    gap: 6,
    ...Shadows.card,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  statusCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  appointmentNameArea: {
    flex: 1,
  },
  listTitle: {
    color: AppPalette.ink,
    fontWeight: '800',
    fontSize: 16,
  },
  listSubtext: {
    color: '#25313A',
    fontWeight: '600',
    marginTop: 2,
  },
  detailBlock: {
    borderTopWidth: 1,
    borderTopColor: AppPalette.border,
    paddingTop: 10,
    gap: 8,
  },
  detailText: {
    color: AppPalette.ink,
    fontWeight: '600',
  },
  infoBanner: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: AppPalette.surfaceMuted,
    gap: 6,
  },
  infoBannerText: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
  inlineLinkButton: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: AppPalette.surface,
  },
  inlineLinkButtonText: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
  projectConfirmCard: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusMd,
    padding: AppMetrics.spaceSm,
    backgroundColor: AppPalette.surface,
    gap: 8,
    ...Shadows.card,
  },
  budgetItemsWrap: {
    gap: 8,
  },
  catalogWrap: {
    gap: 8,
  },
  catalogScroll: {
    maxHeight: 220,
  },
  catalogList: {
    gap: 8,
    paddingBottom: 4,
  },
  catalogItemCard: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    padding: AppMetrics.spaceSm,
    backgroundColor: AppPalette.surfaceMuted,
    gap: 6,
  },
  catalogItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    alignItems: 'center',
  },
  budgetItemCard: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    padding: AppMetrics.spaceSm,
    backgroundColor: AppPalette.surfaceMuted,
    gap: 8,
  },
  budgetSummaryCard: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    padding: AppMetrics.spaceSm,
    backgroundColor: AppPalette.surface,
    gap: 4,
  },
  budgetRemoveButton: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statusScheduled: {
    color: '#3B556B',
  },
  statusDone: {
    color: '#157A4B',
  },
  statusCanceled: {
    color: '#A13131',
  },
  reminderText: {
    color: '#8A5A0A',
    fontSize: 11,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  inlineActionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionButton: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignSelf: 'flex-start',
    backgroundColor: AppPalette.surfaceMuted,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonTextDark: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
  helperText: {
    color: '#3A4752',
    fontWeight: '600',
    fontSize: 12,
  },
  detailActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  ghostButton: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: AppPalette.surface,
  },
  ghostButtonText: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
});

