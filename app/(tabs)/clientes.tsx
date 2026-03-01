import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAppStore } from '@/store/app-store';
import type { Client } from '@/types/business';

type ClientForm = {
  fullName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
};

const EMPTY_FORM: ClientForm = {
  fullName: '',
  phone: '',
  address: '',
  city: '',
  state: '',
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
const BG = '#E7EAEE';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';
const HEADER_SURFACE = '#EEF1F5';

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

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getCitySuggestions(query: string, cities: string[]) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return cities.slice(0, 3);

  return cities
    .filter((city) => normalizeText(city).includes(normalizedQuery))
    .slice(0, 3);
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
  const { clients, upsertClient, deleteClient } = useAppStore();
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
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
  const citySuggestions = useMemo(
    () => getCitySuggestions(form.city, availableCities),
    [availableCities, form.city]
  );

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

    if (editingClientId) {
      upsertClient({
        id: editingClientId,
        fullName,
        phone,
        address: form.address.trim(),
        city: matchedCity,
        state: form.state,
      });
    } else {
      upsertClient({
        fullName,
        phone,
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

        {isCreatingClient ? (
          <View style={styles.formCard}>
            <ThemedText style={styles.formTitle}>{title}</ThemedText>
            <TextInput
              value={form.fullName}
              onChangeText={(value) => updateField('fullName', value)}
              placeholder="Nome do cliente"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <TextInput
              value={form.phone}
              onChangeText={(value) => updateField('phone', value)}
              placeholder="Telefone"
              placeholderTextColor={MUTED}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <TextInput
              value={form.address}
              onChangeText={(value) => updateField('address', value)}
              placeholder="Endereco"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <View style={styles.inlineFields}>
              <TextInput
                value={form.city}
                onChangeText={(value) => updateField('city', value)}
                onBlur={handleCityBlur}
                placeholder={form.state.length === 2 ? 'Cidade' : 'Informe a UF primeiro'}
                placeholderTextColor={MUTED}
                editable={form.state.length === 2 && availableCities.length > 0}
                autoCapitalize="words"
                autoCorrect={false}
                style={[styles.input, styles.inputHalf]}
              />
              <TextInput
                value={form.state}
                onChangeText={(value) => updateField('state', value)}
                placeholder="UF"
                placeholderTextColor={MUTED}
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
          {sortedClients.map((client) => (
            <View key={client.id} style={styles.clientCard}>
              <View style={styles.clientRow}>
                <Pressable
                  style={styles.clientNameArea}
                  onPress={() =>
                    setExpandedClientId((current) => (current === client.id ? null : client.id))
                  }>
                  <ThemedText style={styles.clientName}>{client.fullName}</ThemedText>
                  <ThemedText style={styles.clientPhone}>{client.phone}</ThemedText>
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
                  <Pressable
                    style={styles.quickButton}
                    onPress={() => router.push('/(tabs)/projetos')}>
                    <ThemedText style={styles.quickButtonText}>Criar Orcamento</ThemedText>
                  </Pressable>
                </View>
              </View>

              {expandedClientId === client.id ? (
                <View style={styles.detailBlock}>
                  <ThemedText style={styles.detailText}>
                    Endereco: {client.address || 'Nao informado'} - {client.city}/{client.state}
                  </ThemedText>
                  <View style={styles.detailActions}>
                    <Pressable style={styles.ghostButton} onPress={() => startEdit(client)}>
                      <ThemedText style={styles.ghostButtonText}>Editar</ThemedText>
                    </Pressable>
                    <Pressable
                      style={styles.ghostButton}
                      onPress={() =>
                        Alert.alert(
                          'Excluir cliente',
                          `Tem certeza que deseja excluir ${client.fullName}?`,
                          [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                              text: 'Excluir',
                              style: 'destructive',
                              onPress: () => {
                                deleteClient(client.id);
                                setExpandedClientId(null);
                              },
                            },
                          ]
                        )
                      }>
                      <ThemedText style={styles.ghostButtonText}>Excluir</ThemedText>
                    </Pressable>
                  </View>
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
    color: TEXT,
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 24,
  },
  sectionHint: {
    textAlign: 'center',
    color: MUTED,
    fontSize: 12,
  },
  formCard: {
    marginTop: 4,
    borderRadius: 16,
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
    fontSize: 18,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#EDF0F4',
    color: TEXT,
  },
  inlineFields: {
    flexDirection: 'row',
    gap: 8,
  },
  inputHalf: {
    flex: 1,
  },
  inputUf: {
    width: 70,
  },
  helperText: {
    color: MUTED,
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
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#5B636E',
  },
  actionButtonText: {
    color: '#F8FAFC',
    fontWeight: '700',
  },
  ghostButton: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  ghostButtonText: {
    color: TEXT,
    fontWeight: '700',
  },
  listWrap: {
    gap: 10,
  },
  clientCard: {
    borderRadius: 14,
    padding: 10,
    backgroundColor: BG,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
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
    color: TEXT,
    fontWeight: '800',
    fontSize: 17,
  },
  clientPhone: {
    color: MUTED,
    fontSize: 14,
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
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  quickButton: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  quickButtonText: {
    color: TEXT,
    fontSize: 11,
    fontWeight: '700',
  },
  detailBlock: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#CBD2D9',
    paddingTop: 8,
    gap: 8,
  },
  detailText: {
    color: MUTED,
  },
  detailActions: {
    flexDirection: 'row',
    gap: 8,
  },
});

