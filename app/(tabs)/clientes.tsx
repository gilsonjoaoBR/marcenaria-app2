import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppMetrics, AppPalette, Shadows } from '@/constants/theme';
import { useAppStore } from '@/store/app-store';
import type { BudgetStatus, Client, LeadSource, LeadStage, ProjectStatus } from '@/types/business';

type ClientForm = {
  fullName: string;
  phone: string;
  leadSource: LeadSource;
  leadStage: LeadStage;
  lastContactDate: string;
  nextAction: string;
  nextActionDate: string;
  documentType: string;
  documentNumber: string;
  cpf: string;
  birthDate: string;
  issuer: string;
  documentUf: string;
  documentValidity: string;
  ocrNotes: string;
  address: string;
  city: string;
  state: string;
};

const EMPTY_FORM: ClientForm = {
  fullName: '',
  phone: '',
  leadSource: 'indicacao',
  leadStage: 'lead_novo',
  lastContactDate: '',
  nextAction: '',
  nextActionDate: '',
  documentType: '',
  documentNumber: '',
  cpf: '',
  birthDate: '',
  issuer: '',
  documentUf: '',
  documentValidity: '',
  ocrNotes: '',
  address: '',
  city: '',
  state: '',
};

const LEAD_SOURCE_OPTIONS: { value: LeadSource; label: string }[] = [
  { value: 'indicacao', label: 'Indicacao' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'mercado_livre', label: 'Mercado Livre' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'outros', label: 'Outros' },
];

const LEAD_STAGE_OPTIONS: { value: LeadStage; label: string }[] = [
  { value: 'lead_novo', label: 'Lead novo' },
  { value: 'contato_inicial', label: 'Contato inicial' },
  { value: 'visita_agendada', label: 'Visita agendada' },
  { value: 'orcamento_enviado', label: 'Orcamento enviado' },
  { value: 'cliente', label: 'Cliente' },
];

const LEAD_STAGE_FLOW: LeadStage[] = [
  'lead_novo',
  'contato_inicial',
  'visita_agendada',
  'orcamento_enviado',
  'cliente',
];

const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  lead_novo: 'Lead novo',
  contato_inicial: 'Contato inicial',
  visita_agendada: 'Visita agendada',
  orcamento_enviado: 'Orcamento enviado',
  cliente: 'Cliente',
};

const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  indicacao: 'Indicacao',
  instagram: 'Instagram',
  mercado_livre: 'Mercado Livre',
  whatsapp: 'WhatsApp',
  outros: 'Outros',
};

const CITIES_BY_STATE_FALLBACK: Record<string, string[]> = {
  AC: ['Rio Branco', 'Cruzeiro do Sul', 'Sena Madureira'],
  AL: ['Maceio', 'Arapiraca', 'Rio Largo'],
  AP: ['Macapa', 'Santana', 'Laranjal do Jari'],
  AM: ['Manaus', 'Parintins', 'Itacoatiara'],
  BA: ['Salvador', 'Feira de Santana', 'Vitoria da Conquista'],
  CE: ['Fortaleza', 'Caucaia', 'Juazeiro do Norte'],
  DF: ['Brasilia', 'Ceilandia', 'Taguatinga'],
  ES: ['Vitoria', 'Vila Velha', 'Serra'],
  GO: ['Goiania', 'Aparecida de Goiania', 'Anapolis'],
  MA: ['Sao Luis', 'Imperatriz', 'Caxias'],
  MG: ['Belo Horizonte', 'Uberlandia', 'Contagem'],
  MS: ['Campo Grande', 'Dourados', 'Tres Lagoas'],
  MT: ['Cuiaba', 'Varzea Grande', 'Rondonopolis'],
  PA: ['Belem', 'Ananindeua', 'Santarem'],
  PB: ['Joao Pessoa', 'Campina Grande', 'Santa Rita'],
  PE: ['Recife', 'Olinda', 'Jaboatao dos Guararapes'],
  PI: ['Teresina', 'Parnaiba', 'Picos'],
  PR: ['Curitiba', 'Londrina', 'Maringa'],
  RJ: ['Rio de Janeiro', 'Niteroi', 'Duque de Caxias'],
  RN: ['Natal', 'Mossoro', 'Parnamirim'],
  RO: ['Porto Velho', 'Ji-Parana', 'Ariquemes'],
  RR: ['Boa Vista', 'Rorainopolis', 'Caracarai'],
  RS: ['Porto Alegre', 'Caxias do Sul', 'Pelotas'],
  SC: ['Florianopolis', 'Joinville', 'Blumenau'],
  SE: ['Aracaju', 'Nossa Senhora do Socorro', 'Lagarto'],
  SP: ['Sao Paulo', 'Campinas', 'Santos'],
  TO: ['Palmas', 'Araguaina', 'Gurupi'],
};

const NAME_REGEX = /^[\p{L}\s]+$/u;
const PHONE_REGEX = /^\(\d{2}\)\s\d{9}$/;

function sanitizeName(value: string) {
  return value.replace(/[^\p{L}\s]/gu, '');
}

function sanitizeState(value: string) {
  return value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
}

function formatNationalPhone(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  const ddd = digits.slice(0, 2);
  const number = digits.slice(2);

  if (!ddd) return '';
  if (ddd.length < 2) return `(${ddd}`;
  if (!number) return `(${ddd})`;
  return `(${ddd}) ${number}`;
}

function formatCpfInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatDateInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parsePtBrDateToIso(value: string) {
  const [day, month, year] = value.split('/').map(Number);
  if (!day || !month || !year) return null;
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getDate() !== day || date.getMonth() !== month - 1 || date.getFullYear() !== year) return null;
  return date.toISOString();
}

function formatIsoDateToPtBr(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR');
}

function formatDateTimeInput(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 12);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  if (digits.length <= 10) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)} ${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)} ${digits.slice(8, 10)}:${digits.slice(10, 12)}`;
}

function parsePtBrDateTimeToIso(value: string) {
  const [datePart, timePart] = value.trim().split(' ');
  if (!datePart || !timePart) return null;
  const [day, month, year] = datePart.split('/').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  if (!day || !month || !year || hour == null || minute == null) return null;
  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getDate() !== day || date.getMonth() !== month - 1 || date.getFullYear() !== year) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return date.toISOString();
}

function formatIsoDateTimeToPtBr(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getLeadStageNext(stage: LeadStage) {
  const index = LEAD_STAGE_FLOW.indexOf(stage);
  if (index < 0 || index >= LEAD_STAGE_FLOW.length - 1) return null;
  return LEAD_STAGE_FLOW[index + 1];
}

function getFollowUpStatus(nextActionAt?: string) {
  if (!nextActionAt) return null;
  const now = Date.now();
  const timestamp = new Date(nextActionAt).getTime();
  if (Number.isNaN(timestamp)) return null;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  if (timestamp < now) return { label: 'Follow-up atrasado', tone: 'danger' as const };
  if (timestamp >= startOfToday.getTime() && timestamp <= endOfToday.getTime()) {
    return { label: 'Follow-up hoje', tone: 'warning' as const };
  }
  return { label: 'Follow-up futuro', tone: 'ok' as const };
}

function getCitySuggestions(query: string, cities: string[]) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return cities.slice(0, 3);

  return cities
    .filter((city) => normalizeText(city).includes(normalizedQuery))
    .slice(0, 3);
}

function getProjectStatusLabel(status: ProjectStatus) {
  const labels: Record<ProjectStatus, string> = {
    agendado: 'Agendado',
    visitado: 'Visitado',
    orcamento_enviado: 'Orcamento enviado',
    aguardando_aprovacao: 'Aguardando aprovacao',
    aprovado: 'Aprovado',
    em_producao: 'Em producao',
    entregue: 'Entregue',
    cancelado: 'Cancelado',
  };
  return labels[status];
}

function getBudgetStatusLabel(status: BudgetStatus) {
  const labels: Record<BudgetStatus, string> = {
    rascunho: 'Rascunho',
    enviado: 'Enviado',
    visualizado: 'Visualizado',
    negociacao: 'Em negociacao',
    aprovado: 'Aprovado',
    reprovado: 'Reprovado',
    expirado: 'Expirado',
  };
  return labels[status];
}

async function fetchCitiesByStateFromIbge(state: string): Promise<string[]> {
  const response = await fetch(
    `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${state}/municipios`
  );
  if (!response.ok) {
    throw new Error(`IBGE HTTP ${response.status}`);
  }

  const data = (await response.json()) as { nome: string }[];
  return data
    .map((item) => item.nome)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

function phoneToWhatsapp(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 11) return `55${digits}`;
  return digits;
}

export default function ClientesScreen() {
  const router = useRouter();
  const { clients, appointments, projects, upsertClient, deleteClient } = useAppStore();
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
  const [actionMenuClientId, setActionMenuClientId] = useState<string | null>(null);
  const [clientSearch, setClientSearch] = useState('');
  const [form, setForm] = useState<ClientForm>(EMPTY_FORM);
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [error, setError] = useState('');
  const [citiesByState, setCitiesByState] = useState<Record<string, string[]>>({});
  const [isLoadingCities, setIsLoadingCities] = useState(false);

  const title = editingClientId ? 'Editar cliente' : 'Novo cliente';

  const availableCities = useMemo(
    () => citiesByState[form.state] ?? CITIES_BY_STATE_FALLBACK[form.state] ?? [],
    [citiesByState, form.state]
  );

  const sortedClients = useMemo(
    () => [...clients].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [clients]
  );
  const filteredClients = useMemo(() => {
    const query = normalizeText(clientSearch);
    if (!query) return sortedClients;
    return sortedClients.filter((client) => {
      const searchable = normalizeText(
        [
          client.fullName,
          client.phone,
          client.city,
          client.state,
          client.nextAction ?? '',
          client.nextActionAt ? formatIsoDateTimeToPtBr(client.nextActionAt) : '',
          client.leadSource ? LEAD_SOURCE_LABEL[client.leadSource] : '',
          client.leadStage ? LEAD_STAGE_LABEL[client.leadStage] : '',
        ].join(' ')
      );
      return searchable.includes(query);
    });
  }, [clientSearch, sortedClients]);
  const citySuggestions = useMemo(
    () => getCitySuggestions(form.city, availableCities),
    [availableCities, form.city]
  );

  const clientHistoryById = useMemo(() => {
    return clients.reduce<
      Record<
        string,
        {
          appointmentsCount: number;
          projectsCount: number;
          budgetsCount: number;
          approvedBudgetsCount: number;
          afterSalesCount: number;
          lastVisitAt?: string;
          lastProjectAt?: string;
          timeline: { id: string; at: string; label: string; detail: string }[];
        }
      >
    >((acc, client) => {
      const clientAppointments = appointments
        .filter((item) => item.clientId === client.id)
        .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
      const clientProjects = projects
        .filter((item) => item.clientId === client.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const timeline = [
        ...clientAppointments.map((item) => ({
          id: `appointment-${item.id}`,
          at: item.updatedAt || item.scheduledAt,
          label: 'Visita',
          detail: `${formatIsoDateTimeToPtBr(item.scheduledAt)} • ${item.status}`,
        })),
        ...clientProjects.map((item) => ({
          id: `project-${item.id}`,
          at: item.updatedAt || item.createdAt,
          label: 'Projeto',
          detail: `${item.title} • ${getProjectStatusLabel(item.status)}`,
        })),
        ...clientProjects
          .filter((item) => item.budgetSentAt)
          .map((item) => ({
            id: `budget-${item.id}`,
            at: item.budgetSentAt as string,
            label: 'Orcamento',
            detail: `${item.budgetTitle ?? item.title} • ${getBudgetStatusLabel(item.budgetStatus)}`,
          })),
        ...clientProjects
          .filter((item) => item.budgetApprovedAt)
          .map((item) => ({
            id: `approval-${item.id}`,
            at: item.budgetApprovedAt as string,
            label: 'Aceite',
            detail: `${item.budgetApprovedByName?.trim() || client.fullName} • ${item.budgetApprovedChannel || 'comercial'}`,
          })),
        ...clientProjects.flatMap((item) =>
          (item.afterSalesCases ?? []).map((caseItem) => ({
            id: `after-sales-${caseItem.id}`,
            at: caseItem.openedAt,
            label: 'Pos-venda',
            detail: `${caseItem.description} • ${caseItem.status}`,
          }))
        ),
      ]
        .filter((item) => item.at)
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
        .slice(0, 8);

      acc[client.id] = {
        appointmentsCount: clientAppointments.length,
        projectsCount: clientProjects.length,
        budgetsCount: clientProjects.filter((item) => item.budgetSentAt).length,
        approvedBudgetsCount: clientProjects.filter((item) => item.budgetStatus === 'aprovado').length,
        afterSalesCount: clientProjects.reduce((total, item) => total + (item.afterSalesCases?.length ?? 0), 0),
        lastVisitAt: clientAppointments[0]?.scheduledAt,
        lastProjectAt: clientProjects[0]?.createdAt,
        timeline,
      };
      return acc;
    }, {});
  }, [appointments, clients, projects]);

  useEffect(() => {
    const state = form.state;
    if (state.length !== 2 || citiesByState[state]) return;

    let isMounted = true;
    setIsLoadingCities(true);

    fetchCitiesByStateFromIbge(state)
      .then((cities) => {
        if (!isMounted) return;
        setCitiesByState((current) => ({ ...current, [state]: cities }));
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoadingCities(false);
      });

    return () => {
      isMounted = false;
    };
  }, [citiesByState, form.state]);

  const updateField = (field: keyof ClientForm, value: string) => {
    if (field === 'fullName') {
      setForm((current) => ({ ...current, fullName: sanitizeName(value) }));
      return;
    }

    if (field === 'phone') {
      setForm((current) => ({ ...current, phone: formatNationalPhone(value) }));
      return;
    }

    if (field === 'lastContactDate') {
      setForm((current) => ({ ...current, lastContactDate: formatDateInput(value) }));
      setError('');
      return;
    }

    if (field === 'nextActionDate') {
      setForm((current) => ({ ...current, nextActionDate: formatDateTimeInput(value) }));
      setError('');
      return;
    }

    if (field === 'cpf') {
      setForm((current) => ({ ...current, cpf: formatCpfInput(value) }));
      setError('');
      return;
    }

    if (field === 'birthDate' || field === 'documentValidity') {
      setForm((current) => ({ ...current, [field]: formatDateInput(value) }));
      setError('');
      return;
    }

    if (field === 'documentUf') {
      setForm((current) => ({ ...current, documentUf: sanitizeState(value) }));
      setError('');
      return;
    }

    if (field === 'state') {
      const nextState = sanitizeState(value);
      setForm((current) => ({ ...current, state: nextState, city: '' }));
      setError('');
      return;
    }

    setForm((current) => ({ ...current, [field]: value }));
    setError('');
  };

  const handleCityBlur = () => {
    if (form.state.length !== 2 || !form.city.trim()) return;

    const exact = availableCities.find(
      (city) => normalizeText(city) === normalizeText(form.city)
    );
    if (exact) {
      setForm((current) => ({ ...current, city: exact }));
      return;
    }

    const startsWithMatches = availableCities.filter((city) =>
      normalizeText(city).startsWith(normalizeText(form.city))
    );

    if (startsWithMatches.length === 1) {
      setForm((current) => ({ ...current, city: startsWithMatches[0] }));
    }
  };

  const clearForm = () => {
    setEditingClientId(null);
    setForm(EMPTY_FORM);
    setError('');
    setIsCreatingClient(false);
  };

  const saveClient = () => {
    const fullName = form.fullName.trim();
    const phone = form.phone.trim();
    const nextAction = form.nextAction.trim();

    if (!fullName || !phone) {
      setError('Nome e telefone sao obrigatorios.');
      return;
    }

    if (!NAME_REGEX.test(fullName)) {
      setError('Nome deve conter apenas letras e espacos.');
      return;
    }

    if (!PHONE_REGEX.test(phone)) {
      setError('Telefone deve seguir o formato (21) 980344256.');
      return;
    }

    if (!form.state || availableCities.length === 0) {
      setError('Informe uma UF valida.');
      return;
    }

    if (isLoadingCities) {
      setError('Aguarde o carregamento das cidades para esta UF.');
      return;
    }

    const matchedCity = availableCities.find(
      (city) => normalizeText(city) === normalizeText(form.city)
    );

    if (!matchedCity) {
      setError('Cidade invalida para a UF selecionada.');
      return;
    }

    const parsedLastContactAt = form.lastContactDate.trim()
      ? parsePtBrDateToIso(form.lastContactDate.trim())
      : undefined;
    if (form.lastContactDate.trim() && !parsedLastContactAt) {
      setError('Ultimo contato invalido. Use DD/MM/AAAA.');
      return;
    }
    const lastContactAt = parsedLastContactAt || undefined;
    const parsedNextActionAt = form.nextActionDate.trim()
      ? parsePtBrDateTimeToIso(form.nextActionDate.trim())
      : undefined;
    if (form.nextActionDate.trim() && !parsedNextActionAt) {
      setError('Follow-up invalido. Use DD/MM/AAAA HH:MM.');
      return;
    }
    const nextActionAt = parsedNextActionAt || undefined;

    if (editingClientId) {
      upsertClient({
        id: editingClientId,
        fullName,
        phone,
        leadSource: form.leadSource,
        leadStage: form.leadStage,
        lastContactAt,
        nextAction: nextAction || undefined,
        nextActionAt,
        nextActionAuto: false,
        nextActionAutoStep: undefined,
        nextActionAutoAnchorAt: undefined,
        documentType: form.documentType.trim() || undefined,
        documentNumber: form.documentNumber.trim() || undefined,
        cpf: form.cpf.trim() || undefined,
        birthDate: form.birthDate.trim() || undefined,
        issuer: form.issuer.trim() || undefined,
        documentUf: form.documentUf.trim() || undefined,
        documentValidity: form.documentValidity.trim() || undefined,
        ocrNotes: form.ocrNotes.trim() || undefined,
        address: form.address.trim(),
        city: matchedCity,
        state: form.state,
      });
    } else {
      upsertClient({
        fullName,
        phone,
        leadSource: form.leadSource,
        leadStage: form.leadStage,
        lastContactAt,
        nextAction: nextAction || undefined,
        nextActionAt,
        nextActionAuto: false,
        nextActionAutoStep: undefined,
        nextActionAutoAnchorAt: undefined,
        documentType: form.documentType.trim() || undefined,
        documentNumber: form.documentNumber.trim() || undefined,
        cpf: form.cpf.trim() || undefined,
        birthDate: form.birthDate.trim() || undefined,
        issuer: form.issuer.trim() || undefined,
        documentUf: form.documentUf.trim() || undefined,
        documentValidity: form.documentValidity.trim() || undefined,
        ocrNotes: form.ocrNotes.trim() || undefined,
        address: form.address.trim(),
        city: matchedCity,
        state: form.state,
      });
    }

    clearForm();
  };

  const startEdit = (client: Client) => {
    setEditingClientId(client.id);
    setForm({
      fullName: client.fullName,
      phone: client.phone,
      leadSource: client.leadSource ?? 'indicacao',
      leadStage: client.leadStage ?? 'lead_novo',
      lastContactDate: formatIsoDateToPtBr(client.lastContactAt),
      nextAction: client.nextAction ?? '',
      nextActionDate: formatIsoDateTimeToPtBr(client.nextActionAt),
      documentType: client.documentType ?? '',
      documentNumber: client.documentNumber ?? '',
      cpf: client.cpf ?? '',
      birthDate: client.birthDate ?? '',
      issuer: client.issuer ?? '',
      documentUf: client.documentUf ?? '',
      documentValidity: client.documentValidity ?? '',
      ocrNotes: client.ocrNotes ?? '',
      address: client.address,
      city: client.city,
      state: client.state,
    });
    setError('');
    setIsCreatingClient(true);
  };

  const openWhatsapp = async (phone: string) => {
    const wa = phoneToWhatsapp(phone);
    if (!wa) return;
    await Linking.openURL(`https://wa.me/${wa}`);
  };

  const toggleClientDetails = (clientId: string) => {
    setExpandedClientId((current) => (current === clientId ? null : clientId));
    setActionMenuClientId(null);
  };

  const openClientActions = (clientId: string) => {
    setExpandedClientId(clientId);
    setActionMenuClientId(clientId);
  };

  const confirmDeleteClient = (client: Client) => {
    Alert.alert('Excluir cliente', `Tem certeza que deseja excluir ${client.fullName}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          deleteClient(client.id);
          setExpandedClientId(null);
          setActionMenuClientId(null);
        },
      },
    ]);
  };

  const advanceClientStage = (client: Client) => {
    const currentStage = client.leadStage ?? 'lead_novo';
    const nextStage = getLeadStageNext(currentStage);
    if (!nextStage) {
      Alert.alert('Etapa final', 'Este cliente ja esta na etapa final do funil.');
      return;
    }
    upsertClient({
      id: client.id,
      leadStage: nextStage,
      lastContactAt: new Date().toISOString(),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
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
              style={styles.newClientButton}
              onPress={() => {
                setIsCreatingClient((current) => !current);
                if (isCreatingClient) {
                  setEditingClientId(null);
                  setForm(EMPTY_FORM);
                }
                setError('');
              }}>
              <ThemedText style={styles.newClientButtonText}>
                {isCreatingClient ? 'Fechar novo cliente' : 'Novo Cliente'}
              </ThemedText>
            </Pressable>
          </View>
        </View>
        <View style={styles.sectionDivider} />

        <ThemedText style={styles.sectionTitle}>MEUS CLIENTES</ThemedText>
        <ThemedText style={styles.sectionHint}>Toque no nome para ver mais detalhes.</ThemedText>
        <ThemedText style={styles.sectionHint}>Segure o dedo no nome para editar ou excluir.</ThemedText>

        <TextInput
          value={clientSearch}
          onChangeText={setClientSearch}
          placeholder="Buscar cliente pelo nome"
          placeholderTextColor={AppPalette.inkMuted}
          style={styles.input}
        />

        {isCreatingClient ? (
          <View style={styles.formCard}>
            <ThemedText style={styles.formTitle}>{title}</ThemedText>
            <TextInput
              value={form.fullName}
              onChangeText={(value) => updateField('fullName', value)}
              placeholder="Nome do cliente"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={form.phone}
              onChangeText={(value) => updateField('phone', value)}
              placeholder="Telefone"
              placeholderTextColor={AppPalette.inkMuted}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <ThemedText style={styles.fieldLabel}>Origem do lead</ThemedText>
            <View style={styles.chipRow}>
              {LEAD_SOURCE_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  style={[
                    styles.chipButton,
                    form.leadSource === option.value && styles.chipButtonActive,
                  ]}
                  onPress={() => updateField('leadSource', option.value)}>
                  <ThemedText style={styles.chipText}>{option.label}</ThemedText>
                </Pressable>
              ))}
            </View>
            <ThemedText style={styles.fieldLabel}>Estagio comercial</ThemedText>
            <View style={styles.chipRow}>
              {LEAD_STAGE_OPTIONS.map((option) => (
                <Pressable
                  key={option.value}
                  style={[
                    styles.chipButton,
                    form.leadStage === option.value && styles.chipButtonActive,
                  ]}
                  onPress={() => updateField('leadStage', option.value)}>
                  <ThemedText style={styles.chipText}>{option.label}</ThemedText>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={form.lastContactDate}
              onChangeText={(value) => updateField('lastContactDate', value)}
              placeholder="Ultimo contato (DD/MM/AAAA)"
              placeholderTextColor={AppPalette.inkMuted}
              keyboardType="number-pad"
              style={styles.input}
            />
            <TextInput
              value={form.nextAction}
              onChangeText={(value) => updateField('nextAction', value)}
              placeholder="Proxima acao comercial"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={form.nextActionDate}
              onChangeText={(value) => updateField('nextActionDate', value)}
              placeholder="Follow-up (DD/MM/AAAA HH:MM)"
              placeholderTextColor={AppPalette.inkMuted}
              keyboardType="number-pad"
              style={styles.input}
            />
            <ThemedText style={styles.fieldLabel}>Documento (opcional)</ThemedText>
            <TextInput
              value={form.documentType}
              onChangeText={(value) => updateField('documentType', value)}
              placeholder="Tipo de documento"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={form.documentNumber}
              onChangeText={(value) => updateField('documentNumber', value)}
              placeholder="Numero do documento"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <TextInput
              value={form.cpf}
              onChangeText={(value) => updateField('cpf', value)}
              placeholder="CPF"
              placeholderTextColor={AppPalette.inkMuted}
              keyboardType="number-pad"
              style={styles.input}
            />
            <TextInput
              value={form.birthDate}
              onChangeText={(value) => updateField('birthDate', value)}
              placeholder="Data de nascimento (DD/MM/AAAA)"
              placeholderTextColor={AppPalette.inkMuted}
              keyboardType="number-pad"
              style={styles.input}
            />
            <TextInput
              value={form.issuer}
              onChangeText={(value) => updateField('issuer', value)}
              placeholder="Orgao emissor / instituicao"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <View style={styles.inlineFields}>
              <TextInput
                value={form.documentUf}
                onChangeText={(value) => updateField('documentUf', value)}
                placeholder="UF doc."
                placeholderTextColor={AppPalette.inkMuted}
                maxLength={2}
                autoCapitalize="characters"
                style={[styles.input, styles.inputUf]}
              />
              <TextInput
                value={form.documentValidity}
                onChangeText={(value) => updateField('documentValidity', value)}
                placeholder="Validade (DD/MM/AAAA)"
                placeholderTextColor={AppPalette.inkMuted}
                keyboardType="number-pad"
                style={[styles.input, styles.inputHalf]}
              />
            </View>
            <TextInput
              value={form.ocrNotes}
              onChangeText={(value) => updateField('ocrNotes', value)}
              placeholder="Observacoes do documento / OCR"
              placeholderTextColor={AppPalette.inkMuted}
              multiline
              style={[styles.input, styles.notesInput]}
            />
            <TextInput
              value={form.address}
              onChangeText={(value) => updateField('address', value)}
              placeholder="Endereco"
              placeholderTextColor={AppPalette.inkMuted}
              style={styles.input}
            />
            <View style={styles.inlineFields}>
              <TextInput
                value={form.city}
                onChangeText={(value) => updateField('city', value)}
                onBlur={handleCityBlur}
                placeholder={form.state.length === 2 ? 'Cidade' : 'Informe a UF primeiro'}
                placeholderTextColor={AppPalette.inkMuted}
                editable={form.state.length === 2 && availableCities.length > 0}
                autoCapitalize="words"
                autoCorrect={false}
                style={[styles.input, styles.inputHalf]}
              />
              <TextInput
                value={form.state}
                onChangeText={(value) => updateField('state', value)}
                placeholder="UF"
                placeholderTextColor={AppPalette.inkMuted}
                maxLength={2}
                autoCapitalize="characters"
                style={[styles.input, styles.inputUf]}
              />
            </View>

            {form.state.length === 2 ? (
              <ThemedText style={styles.helperText}>
                {isLoadingCities
                  ? 'Carregando cidades (IBGE)...'
                  : citySuggestions.length > 0
                    ? `Sugestoes: ${citySuggestions.join(', ')}`
                    : `Digite a cidade da UF ${form.state}.`}
              </ThemedText>
            ) : (
              <ThemedText style={styles.helperText}>Digite a UF para habilitar cidade.</ThemedText>
            )}

            {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}

            <View style={styles.formActions}>
              <Pressable style={styles.actionButton} onPress={saveClient}>
                <ThemedText style={styles.actionButtonText}>
                  {editingClientId ? 'Salvar alteracoes' : 'Cadastrar cliente'}
                </ThemedText>
              </Pressable>
              {editingClientId ? (
                <Pressable style={styles.ghostButton} onPress={clearForm}>
                  <ThemedText style={styles.ghostButtonText}>Cancelar edicao</ThemedText>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.listWrap}>
          {filteredClients.length === 0 ? (
            <View style={styles.emptyState}>
              <ThemedText style={styles.emptyStateTitle}>Nenhum cliente encontrado</ThemedText>
              <ThemedText style={styles.helperText}>
                Ajuste a busca ou cadastre um novo cliente para continuar.
              </ThemedText>
              <View style={styles.emptyActionsRow}>
                <Pressable style={styles.ghostButton} onPress={() => setClientSearch('')}>
                  <ThemedText style={styles.ghostButtonText}>Limpar busca</ThemedText>
                </Pressable>
                <Pressable
                  style={styles.actionButton}
                  onPress={() => {
                    setIsCreatingClient(true);
                    setEditingClientId(null);
                  }}>
                  <ThemedText style={styles.actionButtonText}>Novo cliente</ThemedText>
                </Pressable>
              </View>
            </View>
          ) : null}
          {filteredClients.map((client) => (
            <View key={client.id} style={styles.clientCard}>
              {(() => {
                const followUpStatus = getFollowUpStatus(client.nextActionAt);
                return followUpStatus ? (
                  <ThemedText
                    style={[
                      styles.followUpBadge,
                      followUpStatus.tone === 'danger'
                        ? styles.followUpDanger
                        : followUpStatus.tone === 'warning'
                          ? styles.followUpWarning
                          : styles.followUpOk,
                    ]}>
                    {followUpStatus.label}
                  </ThemedText>
                ) : null;
              })()}
              <View style={styles.clientRow}>
                <Pressable
                  style={styles.clientNameArea}
                  onPress={() => toggleClientDetails(client.id)}
                  onLongPress={() => openClientActions(client.id)}
                  delayLongPress={600}>
                  <ThemedText style={styles.clientName}>{client.fullName}</ThemedText>
                  <ThemedText style={styles.clientPhone}>{client.phone}</ThemedText>
                  <ThemedText style={styles.clientMetaLine}>
                    {LEAD_STAGE_LABEL[client.leadStage ?? 'lead_novo']} •{' '}
                    {LEAD_SOURCE_LABEL[client.leadSource ?? 'indicacao']}
                  </ThemedText>
                </Pressable>
              </View>

              {expandedClientId === client.id ? (
                <View style={styles.detailBlock}>
                  {actionMenuClientId === client.id ? (
                    <View style={styles.detailActions}>
                      <Pressable style={styles.ghostButton} onPress={() => startEdit(client)}>
                        <ThemedText style={styles.ghostButtonText}>Editar</ThemedText>
                      </Pressable>
                      <Pressable style={styles.ghostButton} onPress={() => confirmDeleteClient(client)}>
                        <ThemedText style={styles.ghostButtonText}>Excluir</ThemedText>
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      <ThemedText style={styles.detailText}>
                        Endereco: {client.address || 'Nao informado'} - {client.city}/{client.state}
                      </ThemedText>
                      <ThemedText style={styles.detailText}>
                        Ultimo contato:{' '}
                        {client.lastContactAt ? formatIsoDateToPtBr(client.lastContactAt) : 'Nao informado'}
                      </ThemedText>
                      <ThemedText style={styles.detailText}>
                        Proxima acao: {client.nextAction?.trim() || 'Nao definida'}
                      </ThemedText>
                      <ThemedText style={styles.detailText}>
                        Data do follow-up:{' '}
                        {client.nextActionAt ? formatIsoDateTimeToPtBr(client.nextActionAt) : 'Nao definida'}
                      </ThemedText>
                      <View style={styles.historyCard}>
                        <ThemedText style={styles.detailText}>Historico unificado</ThemedText>
                        <ThemedText style={styles.helperText}>
                          Visitas: {clientHistoryById[client.id]?.appointmentsCount ?? 0} • Projetos:{' '}
                          {clientHistoryById[client.id]?.projectsCount ?? 0}
                        </ThemedText>
                        <ThemedText style={styles.helperText}>
                          Orcamentos: {clientHistoryById[client.id]?.budgetsCount ?? 0} • Aprovados:{' '}
                          {clientHistoryById[client.id]?.approvedBudgetsCount ?? 0} • Pos-venda:{' '}
                          {clientHistoryById[client.id]?.afterSalesCount ?? 0}
                        </ThemedText>
                        <ThemedText style={styles.helperText}>
                          Ultima visita:{' '}
                          {clientHistoryById[client.id]?.lastVisitAt
                            ? formatIsoDateTimeToPtBr(clientHistoryById[client.id]?.lastVisitAt)
                            : 'Nao registrada'}
                        </ThemedText>
                        <ThemedText style={styles.helperText}>
                          Ultimo projeto:{' '}
                          {clientHistoryById[client.id]?.lastProjectAt
                            ? formatIsoDateToPtBr(clientHistoryById[client.id]?.lastProjectAt)
                            : 'Nao registrado'}
                        </ThemedText>
                        {(clientHistoryById[client.id]?.timeline ?? []).map((entry) => (
                          <View key={`${client.id}-${entry.id}`} style={styles.timelineEventRow}>
                            <ThemedText style={styles.timelineEventLabel}>{entry.label}</ThemedText>
                            <ThemedText style={styles.timelineEventDate}>
                              {formatIsoDateTimeToPtBr(entry.at)}
                            </ThemedText>
                            <ThemedText style={styles.helperText}>{entry.detail}</ThemedText>
                          </View>
                        ))}
                      </View>
                      <ThemedText style={styles.detailText}>
                        Documento: {client.documentType || 'Nao informado'} {client.documentNumber ? `- ${client.documentNumber}` : ''}
                      </ThemedText>
                      <ThemedText style={styles.detailText}>
                        CPF: {client.cpf || 'Nao informado'} | Nascimento: {client.birthDate || 'Nao informado'}
                      </ThemedText>
                      <Pressable
                        style={styles.ghostButton}
                        onPress={() => advanceClientStage(client)}>
                        <ThemedText style={styles.ghostButtonText}>
                          Avancar etapa: {LEAD_STAGE_LABEL[client.leadStage ?? 'lead_novo']}
                        </ThemedText>
                      </Pressable>
                      <View style={styles.quickActions}>
                        <Pressable style={styles.quickWhatsappButton} onPress={() => openWhatsapp(client.phone)}>
                          <FontAwesome name="whatsapp" size={18} color="#22C55E" />
                        </Pressable>
                        <Pressable
                          style={styles.quickButton}
                          onPress={() =>
                            router.push({
                              pathname: '/(tabs)/agenda',
                              params: { clientId: client.id },
                            })
                          }>
                          <ThemedText style={styles.quickButtonText}>Agendar visita</ThemedText>
                        </Pressable>
                        <Pressable style={styles.quickButton} onPress={() => router.push('/(tabs)/projetos')}>
                          <ThemedText style={styles.quickButtonText}>Criar Orcamento</ThemedText>
                        </Pressable>
                      </View>
                      <ThemedText style={styles.helperText}>Segure o dedo no nome para editar ou excluir.</ThemedText>
                    </>
                  )}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>

    </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: AppPalette.bg,
  },
  container: {
    flex: 1,
    backgroundColor: AppPalette.bg,
  },
  content: {
    padding: 16,
    gap: 12,
    paddingBottom: 30,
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
  logoImage: {
    width: '92%',
    height: '92%',
  },
  newClientButton: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#5B636E',
  },
  newClientButtonText: {
    color: '#F8FAFC',
    fontWeight: '700',
  },
  sectionDivider: {
    borderTopWidth: 1.5,
    borderTopColor: '#BDC5CF',
    marginTop: 2,
  },
  sectionTitle: {
    marginTop: 2,
    textAlign: 'center',
    color: AppPalette.ink,
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 24,
  },
  sectionHint: {
    textAlign: 'center',
    color: AppPalette.inkMuted,
  },
  formCard: {
    marginTop: 4,
    borderRadius: AppMetrics.radiusMd,
    padding: AppMetrics.spaceSm,
    gap: 8,
    backgroundColor: AppPalette.surface,
    borderWidth: 1,
    borderColor: AppPalette.border,
    ...Shadows.card,
  },
  formTitle: {
    color: AppPalette.ink,
    fontSize: 18,
    fontWeight: '700',
  },
  fieldLabel: {
    color: AppPalette.ink,
    fontWeight: '700',
    marginTop: 2,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipButton: {
    borderRadius: AppMetrics.radiusSm,
    borderWidth: 1,
    borderColor: AppPalette.border,
    backgroundColor: AppPalette.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  chipButtonActive: {
    backgroundColor: AppPalette.primarySoft,
    borderColor: '#E6B181',
  },
  chipText: {
    color: AppPalette.ink,
    fontWeight: '700',
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#B8C2CC',
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
    color: AppPalette.ink,
  },
  notesInput: {
    minHeight: 78,
    textAlignVertical: 'top',
  },
  inlineFields: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineActionRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  inputHalf: {
    flex: 1,
  },
  inputUf: {
    width: 70,
  },
  helperText: {
    color: '#3A4752',
    fontWeight: '600',
    fontSize: 12,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
  },
  formActions: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionButton: {
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#5B636E',
  },
  actionButtonText: {
    color: '#F8FAFC',
    fontWeight: '700',
  },
  ghostButton: {
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: AppPalette.surfaceMuted,
    borderWidth: 1,
    borderColor: AppPalette.border,
  },
  ghostButtonText: {
    color: AppPalette.ink,
    fontWeight: '700',
  },
  listWrap: {
    gap: 10,
  },
  emptyState: {
    borderRadius: AppMetrics.radiusMd,
    padding: 10,
    backgroundColor: AppPalette.surface,
    borderWidth: 1,
    borderColor: AppPalette.border,
    gap: 8,
    ...Shadows.card,
  },
  emptyStateTitle: {
    color: AppPalette.ink,
    fontWeight: '800',
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  clientCard: {
    borderRadius: AppMetrics.radiusMd,
    padding: 10,
    backgroundColor: AppPalette.surface,
    borderWidth: 1,
    borderColor: AppPalette.border,
    ...Shadows.card,
  },
  followUpBadge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 6,
  },
  followUpDanger: {
    color: '#991B1B',
    backgroundColor: '#FEE2E2',
  },
  followUpWarning: {
    color: '#92400E',
    backgroundColor: '#FEF3C7',
  },
  followUpOk: {
    color: '#166534',
    backgroundColor: '#DCFCE7',
  },
  clientRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  clientNameArea: {
    flex: 1,
  },
  clientName: {
    color: AppPalette.ink,
    fontWeight: '800',
    fontSize: 17,
  },
  clientPhone: {
    color: '#25313A',
    fontWeight: '600',
    fontSize: 14,
    marginTop: 2,
  },
  clientMetaLine: {
    color: AppPalette.inkMuted,
    fontSize: 12,
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'nowrap',
    gap: 6,
  },
  quickWhatsappButton: {
    minWidth: 36,
    minHeight: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AppPalette.surfaceMuted,
    borderWidth: 1,
    borderColor: AppPalette.border,
  },
  quickButton: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: AppPalette.surfaceMuted,
    borderWidth: 1,
    borderColor: AppPalette.border,
  },
  quickButtonText: {
    color: AppPalette.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  detailBlock: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: AppPalette.border,
    paddingTop: 8,
    gap: 8,
  },
  historyCard: {
    borderWidth: 1,
    borderColor: AppPalette.border,
    borderRadius: AppMetrics.radiusSm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: AppPalette.surfaceMuted,
    gap: 4,
  },
  timelineEventRow: {
    borderTopWidth: 1,
    borderTopColor: AppPalette.border,
    paddingTop: 6,
    gap: 2,
  },
  timelineEventLabel: {
    color: AppPalette.ink,
    fontWeight: '800',
    fontSize: 12,
  },
  timelineEventDate: {
    color: AppPalette.inkMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  detailText: {
    color: AppPalette.ink,
    fontWeight: '600',
  },
  detailActions: {
    flexDirection: 'row',
    gap: 8,
  },
});

