import { useEffect, useMemo, useRef, useState } from 'react';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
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
import type { AppointmentStatus } from '@/types/business';

const statusLabel = {
  agendado: 'Agendado',
  realizado: 'Realizado',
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
  contactName: '',
  contactPhone: '',
  notes: '',
};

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

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
    clients,
    projects,
    updateAppointmentStatus,
    createAppointment,
    updateAppointment,
    createBudgetFromAppointment,
    deleteAppointment,
  } = useAppStore();
  const [form, setForm] = useState<AppointmentForm>(EMPTY_FORM);
  const [budgetValuesByAppointment, setBudgetValuesByAppointment] = useState<Record<string, string>>(
    {}
  );
  const [isCreatingAppointment, setIsCreatingAppointment] = useState(false);
  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [showClientsList, setShowClientsList] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [agendaSearch, setAgendaSearch] = useState('');
  const [appointmentQuickFilter, setAppointmentQuickFilter] =
    useState<AppointmentQuickFilter>('todos');
  const [expandedAppointmentId, setExpandedAppointmentId] = useState<string | null>(null);
  const [actionMenuAppointmentId, setActionMenuAppointmentId] = useState<string | null>(null);
  const [pdfLoadingAppointmentId, setPdfLoadingAppointmentId] = useState<string | null>(null);
  const [appointmentCardOffsets, setAppointmentCardOffsets] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<{ type: FeedbackType; message: string } | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollViewRef = useRef<ScrollView | null>(null);
  const formScrollRef = useRef<ScrollView | null>(null);
  const consumedClientParamRef = useRef<string | null>(null);
  const isEditingAppointment = Boolean(editingAppointmentId);
  const formMaxHeight = Math.max(
    190,
    Math.min(
      520,
      Dimensions.get('window').height - insets.top - insets.bottom - keyboardHeight - 170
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
    });
    setIsCreatingAppointment(true);
    setEditingAppointmentId(null);
    setShowClientsList(false);
    setClientSearch('');
    setFeedback(null);
    consumedClientParamRef.current = clientIdParam;
  }, [clients, params.clientId]);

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

  const generateAndShareBudgetPdf = async (appointmentId: string, budgetAmountCents: number) => {
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) {
      showError('Agendamento nao encontrado para gerar PDF.');
      return;
    }

    const client = clients.find((item) => item.id === appointment.clientId);
    const project = appointment.projectId
      ? projects.find((item) => item.id === appointment.projectId)
      : undefined;

    const clientName = client?.fullName ?? appointment.contactName;
    const projectName = project?.title ?? 'Sem projeto';
    const budgetDate = formatDateOnly(new Date().toISOString());
    const scheduledDate = formatDateTime(appointment.scheduledAt);
    const budgetValue = formatCurrencyFromCents(budgetAmountCents);

    const html = `
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #0F172A; }
            h1 { margin: 0 0 8px 0; }
            .subtitle { margin: 0 0 16px 0; color: #334155; }
            .card { border: 1px solid #CBD5E1; border-radius: 10px; padding: 16px; }
            .row { margin-bottom: 10px; }
            .label { font-weight: bold; color: #1E293B; }
            .value { color: #0F172A; }
            .total { margin-top: 14px; font-size: 20px; font-weight: bold; color: #0B3B6E; }
            .footer { margin-top: 24px; font-size: 12px; color: #64748B; }
          </style>
        </head>
        <body>
          <h1>Orcamento</h1>
          <p class="subtitle">Documento gerado pelo app de marcenaria</p>
          <div class="card">
            <div class="row"><span class="label">Cliente: </span><span class="value">${escapeHtml(clientName)}</span></div>
            <div class="row"><span class="label">Projeto: </span><span class="value">${escapeHtml(projectName)}</span></div>
            <div class="row"><span class="label">Contato: </span><span class="value">${escapeHtml(appointment.contactName)}</span></div>
            <div class="row"><span class="label">Telefone: </span><span class="value">${escapeHtml(appointment.contactPhone)}</span></div>
            <div class="row"><span class="label">Endereco: </span><span class="value">${escapeHtml(appointment.address)}</span></div>
            <div class="row"><span class="label">Data da visita: </span><span class="value">${escapeHtml(scheduledDate)}</span></div>
            <div class="row"><span class="label">Data do orcamento: </span><span class="value">${escapeHtml(budgetDate)}</span></div>
            <div class="total">Valor total: ${escapeHtml(budgetValue)}</div>
          </div>
          <div class="footer">Validade sugerida: 7 dias corridos.</div>
        </body>
      </html>
    `;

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
        dialogTitle: `Orcamento - ${clientName}`,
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

  const handleFormFieldFocus = () => {
    setTimeout(() => {
      formScrollRef.current?.scrollToEnd({ animated: true });
      scrollViewRef.current?.scrollTo({ y: 0, animated: true });
    }, 220);
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior="padding"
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
          <View style={styles.createModeWrapper}>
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
                  { paddingBottom: insets.bottom + 24 + keyboardHeight },
                ]}
                keyboardShouldPersistTaps="handled">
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
                  <TextInput
                    value={form.date}
                    onChangeText={(value) => updateField('date', value)}
                    onFocus={handleFormFieldFocus}
                    placeholder="Data (DD/MM/AAAA)"
                    placeholderTextColor={AppPalette.inkMuted}
                    keyboardType="number-pad"
                    style={[styles.input, styles.inputHalf]}
                  />
                  <TextInput
                    value={form.time}
                    onChangeText={(value) => updateField('time', value)}
                    onFocus={handleFormFieldFocus}
                    placeholder="Hora (HH:MM)"
                    placeholderTextColor={AppPalette.inkMuted}
                    keyboardType="number-pad"
                    style={[styles.input, styles.inputHalf]}
                  />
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
                      <ThemedText style={styles.detailText}>Telefone: {appointment.contactPhone}</ThemedText>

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
                            const budgetAmountCents = parseBudgetToCents(
                              budgetValuesByAppointment[appointment.id] ?? ''
                            );
                            if (!budgetAmountCents) {
                              showError('Informe um valor de orcamento valido antes de gerar.');
                              return;
                            }

                            createBudgetFromAppointment({
                              appointmentId: appointment.id,
                              budgetAmountCents,
                            });
                            setBudgetValuesByAppointment((current) => ({
                              ...current,
                              [appointment.id]: '',
                            }));
                            await generateAndShareBudgetPdf(appointment.id, budgetAmountCents);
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
                </ThemedView>
              ))}
            </ScrollView>
          </>
        ) : null}
      </ThemedView>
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

