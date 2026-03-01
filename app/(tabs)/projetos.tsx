import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppStore } from '@/store/app-store';
import type { BudgetStatus, ProjectStatus } from '@/types/business';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

const projectStatusLabel: Record<ProjectStatus, string> = {
  agendado: 'Agendado',
  visitado: 'Visitado',
  orcamento_enviado: 'Orcamento enviado',
  aguardando_aprovacao: 'Aguardando aprovacao',
  aprovado: 'Aprovado',
  em_producao: 'Em producao',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

const budgetStatusLabel: Record<BudgetStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  expirado: 'Expirado',
};

const BG = '#E7EAEE';
const HEADER_SURFACE = '#EEF1F5';
const TEXT = '#2C333A';
const MUTED = '#6E7984';
const SHADOW_DARK = '#C5CBD3';

function formatCurrency(cents?: number) {
  if (cents == null) return 'Nao informado';
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDate(value?: string) {
  if (!value) return 'Nao definida';
  return new Date(value).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function ProjetosScreen() {
  const router = useRouter();
  const { projects, clients, updateProject } = useAppStore();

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
              <Pressable style={styles.topActionButton} onPress={() => router.push('/(tabs)/agenda')}>
                <ThemedText style={styles.topActionButtonText}>Novo projeto</ThemedText>
              </Pressable>
            </View>
          </View>
          <View style={styles.sectionDivider} />
          <ThemedText style={styles.sectionTitle}>PROJETOS E ORCAMENTOS</ThemedText>
          <ThemedText style={styles.subtitle}>Fluxo de status por cliente</ThemedText>

          {projects.map((project) => {
            const client = clients.find((item) => item.id === project.clientId);
            return (
              <ThemedView key={project.id} style={styles.card}>
                <View style={styles.row}>
                  <ThemedText style={styles.projectTitle}>{project.title}</ThemedText>
                  <View style={styles.badge}>
                    <ThemedText style={styles.badgeText}>{projectStatusLabel[project.status]}</ThemedText>
                  </View>
                </View>
                <ThemedText style={styles.itemText}>Cliente: {client?.fullName ?? 'Nao encontrado'}</ThemedText>
                <ThemedText style={styles.itemText}>Orcamento: {budgetStatusLabel[project.budgetStatus]}</ThemedText>
                <ThemedText style={styles.itemText}>Valor: {formatCurrency(project.budgetAmountCents)}</ThemedText>
                <ThemedText style={styles.itemText}>
                  Entrega prevista: {formatDate(project.estimatedDeliveryDate)}
                </ThemedText>

                <View style={styles.actionsRow}>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        budgetStatus: 'aprovado',
                        status: 'aprovado',
                        budgetApprovedAt: new Date().toISOString(),
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Aprovar</ThemedText>
                  </Pressable>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        status: 'em_producao',
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Produzir</ThemedText>
                  </Pressable>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() =>
                      updateProject(project.id, {
                        status: 'entregue',
                        actualDeliveryDate: new Date().toISOString(),
                      })
                    }>
                    <ThemedText style={styles.actionButtonText}>Entregar</ThemedText>
                  </Pressable>
                </View>
              </ThemedView>
            );
          })}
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
    textAlign: 'center',
    color: MUTED,
  },
  card: {
    borderRadius: 14,
    padding: 12,
    gap: 6,
    backgroundColor: BG,
    shadowColor: SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 7,
    shadowOffset: { width: 5, height: 5 },
    elevation: 3,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  projectTitle: {
    color: TEXT,
    fontWeight: '800',
    fontSize: 17,
    flex: 1,
  },
  badge: {
    borderWidth: 1,
    borderColor: '#CDD3DA',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
    backgroundColor: '#DDE2E8',
  },
  badgeText: {
    color: TEXT,
    fontSize: 12,
    fontWeight: '700',
  },
  itemText: {
    color: MUTED,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  actionButton: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: '#DDE2E8',
    borderWidth: 1,
    borderColor: '#CDD3DA',
  },
  actionButtonText: {
    color: TEXT,
    fontWeight: '700',
  },
});

