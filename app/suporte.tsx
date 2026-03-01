import { Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

const SUPPORT_WHATSAPP = '5511999999999';
const SUPPORT_EMAIL = 'suporte@marcenariapro.com';
const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

export default function SuporteScreen() {
  const router = useRouter();

  const openWhatsapp = async () => {
    const msg = encodeURIComponent('Ola! Sou assinante do app e preciso de suporte.');
    const url = `https://wa.me/${SUPPORT_WHATSAPP}?text=${msg}`;
    await Linking.openURL(url);
  };

  const openEmail = async () => {
    await Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Suporte%20do%20App`);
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
              <Pressable style={styles.topActionButton} onPress={openWhatsapp}>
                <ThemedText style={styles.topActionButtonText}>Contato rapido</ThemedText>
              </Pressable>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>SUPORTE</ThemedText>
          <ThemedText style={styles.subtitle}>Canal de contato para assinantes</ThemedText>

          <View style={styles.card}>
            <ThemedText style={styles.cardTitle}>Atendimento</ThemedText>
            <ThemedText style={styles.cardText}>WhatsApp: +{SUPPORT_WHATSAPP}</ThemedText>
            <ThemedText style={styles.cardText}>Email: {SUPPORT_EMAIL}</ThemedText>

            <Pressable style={styles.primaryButton} onPress={openWhatsapp}>
              <ThemedText style={styles.primaryButtonText}>Falar no WhatsApp</ThemedText>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={openEmail}>
              <ThemedText style={styles.secondaryButtonText}>Enviar e-mail</ThemedText>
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
  card: {
    borderRadius: 16,
    backgroundColor: BG,
    padding: 14,
    gap: 10,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  cardTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 21,
  },
  cardText: {
    color: MUTED,
    fontSize: 15,
  },
  primaryButton: {
    marginTop: 6,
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
    fontSize: 16,
  },
});

