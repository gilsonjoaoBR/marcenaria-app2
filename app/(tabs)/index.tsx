import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useAppStore } from '@/store/app-store';

type HomeCard = {
  id: string;
  title: string;
  subtitle: string;
  icon:
    | 'calendar'
    | 'person.2.fill'
    | 'folder.fill'
    | 'shippingbox.fill'
    | 'house.fill'
    | 'paperplane.fill'
    | 'building.2.fill';
  route:
    | '/(tabs)/agenda'
    | '/(tabs)/clientes'
    | '/(tabs)/projetos'
    | '/(tabs)/estoque'
    | '/meu-negocio'
    | '/suporte';
  value?: number;
};

const SOFT_BG = '#E7EAEE';
const SOFT_TEXT = '#2C333A';
const SOFT_MUTED = '#6E7984';
const SOFT_SHADOW_DARK = '#C5CBD3';
const SOFT_SHADOW_LIGHT = '#FAFCFF';

export default function HomeScreen() {
  const router = useRouter();
  const { appointments, projects, stockItems, clients } = useAppStore();

  const pendingBudgets = projects.filter((project) => project.budgetStatus === 'enviado').length;
  const todayVisits = appointments.filter((appointment) => {
    const now = new Date();
    const date = new Date(appointment.scheduledAt);
    return (
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear()
    );
  }).length;
  const lowStockItems = stockItems.filter((item) => item.currentQuantity <= item.minimumQuantity).length;

  const cards: HomeCard[] = useMemo(
    () => [
      {
        id: 'agenda',
        title: 'Agenda',
        subtitle: `${todayVisits} visita(s) hoje`,
        icon: 'calendar',
        route: '/(tabs)/agenda',
      },
      {
        id: 'clientes',
        title: 'Clientes',
        subtitle: `${clients.length} cadastrado(s)`,
        icon: 'person.2.fill',
        route: '/(tabs)/clientes',
      },
      {
        id: 'projetos',
        title: 'Projetos',
        subtitle: `${projects.length} em carteira`,
        icon: 'folder.fill',
        route: '/(tabs)/projetos',
      },
      {
        id: 'estoque',
        title: 'Estoque',
        subtitle: `${lowStockItems} item(ns) baixo`,
        icon: 'shippingbox.fill',
        route: '/(tabs)/estoque',
      },
      {
        id: 'orcamentos',
        title: 'Orcamentos',
        subtitle: `${pendingBudgets} pendente(s)`,
        icon: 'paperplane.fill',
        route: '/(tabs)/projetos',
      },
      {
        id: 'visao',
        title: 'Painel',
        subtitle: 'Visao geral do negocio',
        icon: 'house.fill',
        route: '/(tabs)/agenda',
      },
      {
        id: 'meu-negocio',
        title: 'Meu negocio',
        subtitle: 'Cadastre sua empresa',
        icon: 'building.2.fill',
        route: '/meu-negocio',
      },
      {
        id: 'suporte',
        title: 'Suporte',
        subtitle: 'Fale com o responsavel',
        icon: 'paperplane.fill',
        route: '/suporte',
      },
    ],
    [clients.length, lowStockItems, pendingBudgets, projects.length, todayVisits]
  );

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <ThemedText style={styles.headerTitle}>Marcenaria Pro</ThemedText>
          <ThemedText style={styles.headerSubtitle}>Painel rapido e operacional</ThemedText>
        </View>

        <View style={styles.grid}>
          {cards.map((card) => (
            <Pressable key={card.id} style={styles.cardOuter} onPress={() => router.push(card.route)}>
              <View style={styles.cardHighlight} />
              <View style={styles.card}>
                <IconSymbol name={card.icon} size={28} color={SOFT_TEXT} />
                <ThemedText style={styles.cardTitle}>{card.title}</ThemedText>
                <ThemedText style={styles.cardSubtitle}>{card.subtitle}</ThemedText>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SOFT_BG,
  },
  content: {
    padding: 18,
    gap: 16,
    paddingBottom: 36,
  },
  header: {
    paddingVertical: 6,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '800',
    color: SOFT_TEXT,
    letterSpacing: 0.4,
  },
  headerSubtitle: {
    marginTop: 4,
    fontSize: 14,
    color: SOFT_MUTED,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  cardOuter: {
    width: '48%',
    borderRadius: 18,
    shadowColor: SOFT_SHADOW_DARK,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 7, height: 7 },
    elevation: 4,
    backgroundColor: SOFT_BG,
  },
  cardHighlight: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 18,
    shadowColor: SOFT_SHADOW_LIGHT,
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: -6, height: -6 },
  },
  card: {
    borderRadius: 18,
    minHeight: 150,
    paddingVertical: 22,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SOFT_BG,
    gap: 8,
  },
  cardTitle: {
    color: SOFT_TEXT,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  cardSubtitle: {
    color: SOFT_MUTED,
    fontSize: 12,
    textAlign: 'center',
  },
});
