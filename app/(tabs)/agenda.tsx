import { useEffect, useMemo, useRef, useState } from 'react';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  Image,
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppMetrics, AppPalette, Shadows } from '@/constants/theme';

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

type StatusFilter = 'todos' | 'agendado' | 'realizado' | 'cancelado';
type FeedbackType = 'success' | 'error';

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

export default function AgendaScreen() {
  const params = useLocalSearchParams<{ clientId?: string }>();
  const router = useRouter();
  const {
    appointments,
    clients,
    projects,
    updateAppointmentStatus,
    createAppointment,
    updateAppointment,
    createBudgetFromAppointment,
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
  const [agendaDateFilter, setAgendaDateFilter] = useState('');
  const [agendaStatusFilter, setAgendaStatusFilter] = useState<StatusFilter>('todos');
  const [pdfLoadingAppointmentId, setPdfLoadingAppointmentId] = useState<string | null>(null);
  const [appointmentCardOffsets, setAppointmentCardOffsets] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<{ type: FeedbackType; message: string } | null>(null);
  const scrollViewRef = useRef<ScrollView | null>(null);
  const consumedClientParamRef = useRef<string | null>(null);

  const sortedAppointments = useMemo(
    () =>
      [...appointments].sort(
        (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
      ),
    [appointments]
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
    const searchQuery = agendaSearch.trim().toLowerCase();
    const dateQuery = agendaDateFilter.trim();

    return sortedAppointments.filter((appointment) => {
      if (agendaStatusFilter !== 'todos' && appointment.status !== agendaStatusFilter) {
        return false;
      }

      if (dateQuery && formatDateOnly(appointment.scheduledAt) !== dateQuery) {
        return false;
      }

      if (!searchQuery) return true;

      const clientName =
        clients.find((client) => client.id === appointment.clientId)?.fullName.toLowerCase() ?? '';

      const searchable = [
        appointment.contactName,
        appointment.contactPhone,
        appointment.address,
        clientName,
      ]
        .join(' ')
        .toLowerCase();

      return searchable.includes(searchQuery);
    });
  }, [agendaSearch, agendaDateFilter, agendaStatusFilter, sortedAppointments, clients]);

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

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 110}>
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
        <ThemedText style={styles.subtitle}>Orcamentos e atendimentos</ThemedText>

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
          <ThemedView style={styles.formCard}>
            <ThemedText type="defaultSemiBold">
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
              <ThemedText style={styles.errorText}>
                Nenhum cliente cadastrado. Cadastre em Clientes para agendar.
              </ThemedText>
            )}

            {!showClientsList ? (
              <ScrollView
                style={styles.formScroll}
                contentContainerStyle={styles.formScrollContent}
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
                  placeholder="Nome base do projeto (opcional)"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                  editable={!editingAppointmentId}
                />
                <TextInput
                  value={form.projectQuantity}
                  onChangeText={(value) => updateField('projectQuantity', value.replace(/\D/g, ''))}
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
                    placeholder="Data (DD/MM/AAAA)"
                    placeholderTextColor={AppPalette.inkMuted}
                    keyboardType="number-pad"
                    style={[styles.input, styles.inputHalf]}
                  />
                  <TextInput
                    value={form.time}
                    onChangeText={(value) => updateField('time', value)}
                    placeholder="Hora (HH:MM)"
                    placeholderTextColor={AppPalette.inkMuted}
                    keyboardType="number-pad"
                    style={[styles.input, styles.inputHalf]}
                  />
                </View>

                <TextInput
                  value={form.durationMinutes}
                  onChangeText={(value) => updateField('durationMinutes', value)}
                  placeholder="Duracao (min)"
                  placeholderTextColor={AppPalette.inkMuted}
                  keyboardType="number-pad"
                  style={styles.input}
                />
                <TextInput
                  value={form.address}
                  onChangeText={(value) => updateField('address', value)}
                  placeholder="Endereco"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                />
                <TextInput
                  value={form.contactName}
                  onChangeText={(value) => updateField('contactName', value)}
                  placeholder="Nome do contato"
                  placeholderTextColor={AppPalette.inkMuted}
                  style={styles.input}
                />
                <TextInput
                  value={form.contactPhone}
                  onChangeText={(value) => updateField('contactPhone', value)}
                  placeholder="Telefone do contato"
                  placeholderTextColor={AppPalette.inkMuted}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
                <TextInput
                  value={form.notes}
                  onChangeText={(value) => updateField('notes', value)}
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
        ) : null}

        <ThemedView style={styles.filtersCard}>
          <ThemedText type="defaultSemiBold">Filtros</ThemedText>
          <TextInput
            value={agendaSearch}
            onChangeText={setAgendaSearch}
            placeholder="Buscar por cliente, contato, telefone ou endereco"
            placeholderTextColor={AppPalette.inkMuted}
            style={styles.input}
          />
          <TextInput
            value={agendaDateFilter}
            onChangeText={(value) => setAgendaDateFilter(formatDateInput(value))}
            placeholder="Filtrar por data (DD/MM/AAAA)"
            placeholderTextColor={AppPalette.inkMuted}
            keyboardType="number-pad"
            style={styles.input}
          />
          <View style={styles.selectWrap}>
            <Pressable
              style={[styles.selectButton, agendaStatusFilter === 'todos' && styles.selectButtonActive]}
              onPress={() => setAgendaStatusFilter('todos')}>
              <ThemedText style={styles.buttonTextDark}>Todos</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.selectButton, agendaStatusFilter === 'agendado' && styles.selectButtonActive]}
              onPress={() => setAgendaStatusFilter('agendado')}>
              <ThemedText style={styles.buttonTextDark}>Agendado</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.selectButton, agendaStatusFilter === 'realizado' && styles.selectButtonActive]}
              onPress={() => setAgendaStatusFilter('realizado')}>
              <ThemedText style={styles.buttonTextDark}>Realizado</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.selectButton, agendaStatusFilter === 'cancelado' && styles.selectButtonActive]}
              onPress={() => setAgendaStatusFilter('cancelado')}>
              <ThemedText style={styles.buttonTextDark}>Cancelado</ThemedText>
            </Pressable>
          </View>
        </ThemedView>

        <ScrollView
          ref={scrollViewRef}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}>
          {filteredAppointments.length === 0 ? (
            <ThemedText style={styles.subtitle}>Nenhum agendamento encontrado com os filtros atuais.</ThemedText>
          ) : null}

          {filteredAppointments.map((appointment) => {
            const client = clients.find((item) => item.id === appointment.clientId);

            return (
              <ThemedView key={appointment.id} style={styles.card} onLayout={handleAppointmentCardLayout(appointment.id)}>
                <View style={styles.row}>
                  <ThemedText type="defaultSemiBold">{appointment.contactName}</ThemedText>
                  <View style={styles.badge}>
                    <ThemedText>{statusLabel[appointment.status]}</ThemedText>
                  </View>
                </View>

                <ThemedText>{formatDateTime(appointment.scheduledAt)}</ThemedText>
                <ThemedText>{appointment.address}</ThemedText>
                <ThemedText>Telefone: {appointment.contactPhone}</ThemedText>
                {client ? <ThemedText>Cliente: {client.fullName}</ThemedText> : null}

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
                    onPress={() => startEditingAppointment(appointment.id)}>
                    <ThemedText style={styles.buttonTextDark}>Editar</ThemedText>
                  </Pressable>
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
              </ThemedView>
            );
          })}
        </ScrollView>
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
  formCard: {
    backgroundColor: AppPalette.surface,
    borderRadius: AppMetrics.radiusMd,
    borderWidth: 1,
    borderColor: AppPalette.border,
    padding: AppMetrics.spaceMd,
    gap: AppMetrics.spaceSm,
    ...Shadows.card,
  },
  formScroll: {
    maxHeight: 430,
  },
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
    color: AppPalette.inkMuted,
    fontWeight: '600',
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
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: AppPalette.surface,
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
  content: {
    gap: 12,
    paddingBottom: 260,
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
  },
  badge: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
    backgroundColor: AppPalette.surfaceMuted,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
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
});

