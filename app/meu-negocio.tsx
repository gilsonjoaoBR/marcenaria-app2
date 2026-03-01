import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

type BusinessForm = {
  companyName: string;
  description: string;
  address: string;
  contact: string;
  document: string;
};

const STORAGE_KEY = '@marcenaria_app:business_profile';
const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

const EMPTY_FORM: BusinessForm = {
  companyName: '',
  description: '',
  address: '',
  contact: '',
  document: '',
};

export default function MeuNegocioScreen() {
  const router = useRouter();
  const [form, setForm] = useState<BusinessForm>(EMPTY_FORM);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        setForm(JSON.parse(raw) as BusinessForm);
      } catch {
        setFeedback('Falha ao carregar dados da empresa.');
      }
    };

    load();
  }, []);

  const updateField = (field: keyof BusinessForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFeedback('');
  };

  const save = async () => {
    if (!form.companyName.trim() || !form.contact.trim()) {
      setFeedback('Nome da empresa e contato sao obrigatorios.');
      return;
    }

    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(form));
      setFeedback('Dados da empresa salvos com sucesso.');
    } catch {
      setFeedback('Nao foi possivel salvar os dados.');
    }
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
                  source={require('../assets/images/logo-marcenaria.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
              <Pressable style={styles.topActionButton} onPress={save}>
                <ThemedText style={styles.topActionButtonText}>Salvar dados</ThemedText>
              </Pressable>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>MEU NEGOCIO</ThemedText>
          <ThemedText style={styles.subtitle}>Cadastro da empresa para documentos e operacao</ThemedText>

          <View style={styles.formCard}>
            <TextInput
              value={form.companyName}
              onChangeText={(value) => updateField('companyName', value)}
              placeholder="Nome da empresa"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <TextInput
              value={form.description}
              onChangeText={(value) => updateField('description', value)}
              placeholder="Descricao"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <TextInput
              value={form.address}
              onChangeText={(value) => updateField('address', value)}
              placeholder="Endereco"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <TextInput
              value={form.contact}
              onChangeText={(value) => updateField('contact', value)}
              placeholder="Contato (telefone/whatsapp)"
              placeholderTextColor={MUTED}
              keyboardType="phone-pad"
              style={styles.input}
            />
            <TextInput
              value={form.document}
              onChangeText={(value) => updateField('document', value)}
              placeholder="CNPJ / CPF"
              placeholderTextColor={MUTED}
              style={styles.input}
            />

            {feedback ? <ThemedText style={styles.feedback}>{feedback}</ThemedText> : null}

            <Pressable style={styles.primaryButton} onPress={save}>
              <ThemedText style={styles.primaryButtonText}>Salvar dados da empresa</ThemedText>
            </Pressable>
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
    color: MUTED,
    textAlign: 'center',
    fontSize: 14,
  },
  formCard: {
    borderRadius: 16,
    backgroundColor: BG,
    padding: 12,
    gap: 8,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#EEF1F5',
    color: TEXT,
  },
  feedback: {
    color: TEXT,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 2,
  },
  primaryButton: {
    marginTop: 4,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#4A5568',
  },
  primaryButtonText: {
    color: '#F8FAFC',
    fontWeight: '700',
    fontSize: 16,
  },
});

