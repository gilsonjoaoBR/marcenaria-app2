import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAppStore } from '@/store/app-store';
import { buildAppBackupPayload, parseAppBackupPayload, shareAppBackup } from '@/services/app-backup';
import {
  BUSINESS_PROFILE_STORAGE_KEY,
  EMPTY_BUSINESS_PROFILE,
  type BusinessProfile,
} from '@/services/business-profile';
const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

export default function MeuNegocioScreen() {
  const router = useRouter();
  const {
    clients,
    appointments,
    projects,
    budgetCatalogItems,
    stockItems,
    stockMovements,
    inventorySessions,
    replaceStoreFromBackup,
  } = useAppStore();
  const [form, setForm] = useState<BusinessProfile>(EMPTY_BUSINESS_PROFILE);
  const [feedback, setFeedback] = useState('');
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isImportingBackup, setIsImportingBackup] = useState(false);
  const [isPickingLogo, setIsPickingLogo] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const raw = await AsyncStorage.getItem(BUSINESS_PROFILE_STORAGE_KEY);
        if (!raw) return;
        setForm(JSON.parse(raw) as BusinessProfile);
      } catch {
        setFeedback('Falha ao carregar dados da empresa.');
      }
    };

    load();
  }, []);

  const updateField = (field: keyof BusinessProfile, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFeedback('');
  };

  const handlePickLogo = async () => {
    try {
      setIsPickingLogo(true);
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setFeedback('Permissao de galeria nao concedida.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      const sourceUri = result.assets[0].uri;
      const extension = sourceUri.split('.').pop()?.split('?')[0] || 'jpg';
      const targetUri = `${FileSystem.documentDirectory}business-logo.${extension}`;
      await FileSystem.copyAsync({
        from: sourceUri,
        to: targetUri,
      });

      setForm((current) => ({ ...current, logoUri: targetUri }));
      setFeedback('Logo da empresa atualizada.');
    } catch {
      setFeedback('Nao foi possivel selecionar a logo.');
    } finally {
      setIsPickingLogo(false);
    }
  };

  const clearLogo = async () => {
    try {
      if (form.logoUri) {
        const info = await FileSystem.getInfoAsync(form.logoUri);
        if (info.exists) {
          await FileSystem.deleteAsync(form.logoUri, { idempotent: true });
        }
      }
    } catch {
      // noop
    }
    setForm((current) => ({ ...current, logoUri: '' }));
    setFeedback('Logo removida. O app voltara a usar a logo padrao.');
  };

  const save = async () => {
    if (!form.companyName.trim() || !form.contact.trim()) {
      setFeedback('Nome da empresa e contato sao obrigatorios.');
      return;
    }

    try {
      await AsyncStorage.setItem(BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(form));
      setFeedback('Dados da empresa salvos com sucesso.');
    } catch {
      setFeedback('Nao foi possivel salvar os dados.');
    }
  };

  const handleExportBackup = async () => {
    try {
      setIsExportingBackup(true);
      const payload = buildAppBackupPayload({
        businessProfile: form,
        clients,
        appointments,
        projects,
        budgetCatalogItems,
        stockItems,
        stockMovements,
        inventorySessions,
      });
      await shareAppBackup(payload, form.companyName);
      setFeedback('Backup exportado com sucesso.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Nao foi possivel exportar o backup.';
      setFeedback(message);
    } finally {
      setIsExportingBackup(false);
    }
  };

  const restoreBackup = async (payload: ReturnType<typeof parseAppBackupPayload>) => {
    try {
      await AsyncStorage.setItem(BUSINESS_PROFILE_STORAGE_KEY, JSON.stringify(payload.businessProfile));
      replaceStoreFromBackup(payload.data);
      setForm(payload.businessProfile);
      setFeedback('Backup importado com sucesso.');
    } catch {
      setFeedback('Nao foi possivel restaurar o backup.');
    }
  };

  const handleImportBackup = async () => {
    try {
      setIsImportingBackup(true);
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      const raw = await FileSystem.readAsStringAsync(result.assets[0].uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const payload = parseAppBackupPayload(raw);

      Alert.alert(
        'Importar backup',
        'Os dados atuais do app serao substituidos pelos dados do backup selecionado.',
        [
          {
            text: 'Cancelar',
            style: 'cancel',
          },
          {
            text: 'Importar',
            style: 'destructive',
            onPress: () => {
              void restoreBackup(payload);
            },
          },
        ]
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Nao foi possivel importar o backup.';
      setFeedback(message);
    } finally {
      setIsImportingBackup(false);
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
                  source={
                    form.logoUri
                      ? {
                          uri: form.logoUri,
                        }
                      : require('../assets/images/logo-marcenaria.png')
                  }
                  style={styles.logoImage}
                  resizeMode="contain"
                />
              </View>
              <View style={styles.topActionsWrap}>
                <Pressable
                  style={[styles.topActionButton, isPickingLogo && styles.buttonDisabled]}
                  onPress={handlePickLogo}
                  disabled={isPickingLogo}>
                  <ThemedText style={styles.topActionButtonText}>
                    {isPickingLogo ? 'Carregando...' : 'Trocar logo'}
                  </ThemedText>
                </Pressable>
                <Pressable style={styles.topActionButton} onPress={save}>
                  <ThemedText style={styles.topActionButtonText}>Salvar dados</ThemedText>
                </Pressable>
              </View>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>MEU NEGOCIO</ThemedText>
          <ThemedText style={styles.subtitle}>Cadastro da empresa para documentos e operacao</ThemedText>

          <View style={styles.formCard}>
            <ThemedText style={styles.blockTitle}>Identidade da empresa</ThemedText>
            <ThemedText style={styles.helperText}>
              A logo, assinatura e rodape aparecem nas propostas em PDF.
            </ThemedText>
            <View style={styles.inlineButtonsRow}>
              <Pressable
                style={[styles.secondaryButton, styles.inlineHalfButton, isPickingLogo && styles.buttonDisabled]}
                disabled={isPickingLogo}
                onPress={handlePickLogo}>
                <ThemedText style={styles.secondaryButtonText}>Escolher logo</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, styles.inlineHalfButton]}
                onPress={clearLogo}>
                <ThemedText style={styles.secondaryButtonText}>Usar logo padrao</ThemedText>
              </Pressable>
            </View>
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
            <TextInput
              value={form.email}
              onChangeText={(value) => updateField('email', value)}
              placeholder="E-mail comercial"
              placeholderTextColor={MUTED}
              keyboardType="email-address"
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              value={form.instagram}
              onChangeText={(value) => updateField('instagram', value)}
              placeholder="Instagram"
              placeholderTextColor={MUTED}
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              value={form.website}
              onChangeText={(value) => updateField('website', value)}
              placeholder="Site ou link comercial"
              placeholderTextColor={MUTED}
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              value={form.proposalSignature}
              onChangeText={(value) => updateField('proposalSignature', value)}
              placeholder="Assinatura comercial no PDF"
              placeholderTextColor={MUTED}
              style={styles.input}
            />
            <TextInput
              value={form.proposalFooter}
              onChangeText={(value) => updateField('proposalFooter', value)}
              placeholder="Rodape do PDF e orientacoes finais"
              placeholderTextColor={MUTED}
              style={[styles.input, styles.textarea]}
              multiline
            />

            {feedback ? <ThemedText style={styles.feedback}>{feedback}</ThemedText> : null}

            <Pressable style={styles.primaryButton} onPress={save}>
              <ThemedText style={styles.primaryButtonText}>Salvar dados da empresa</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.secondaryButton, isExportingBackup && styles.buttonDisabled]}
              disabled={isExportingBackup}
              onPress={handleExportBackup}>
              <ThemedText style={styles.secondaryButtonText}>
                {isExportingBackup ? 'Exportando backup...' : 'Exportar backup do app'}
              </ThemedText>
            </Pressable>
            <Pressable
              style={[styles.secondaryButton, isImportingBackup && styles.buttonDisabled]}
              disabled={isImportingBackup}
              onPress={handleImportBackup}>
              <ThemedText style={styles.secondaryButtonText}>
                {isImportingBackup ? 'Importando backup...' : 'Importar backup do app'}
              </ThemedText>
            </Pressable>
            <ThemedText style={styles.backupHint}>
              O backup inclui dados da empresa, clientes, agenda, projetos, catalogo, estoque e inventario em JSON.
            </ThemedText>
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
  topActionsWrap: {
    gap: 8,
    alignItems: 'flex-end',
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
  blockTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 15,
  },
  helperText: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 18,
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
  textarea: {
    minHeight: 88,
    textAlignVertical: 'top',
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
  secondaryButton: {
    marginTop: 2,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  secondaryButtonText: {
    color: TEXT,
    fontWeight: '700',
    fontSize: 15,
  },
  inlineButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineHalfButton: {
    flex: 1,
  },
  backupHint: {
    color: MUTED,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});

