import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import type {
  Appointment,
  BudgetCatalogItem,
  Client,
  InventorySession,
  Project,
  StockItem,
  StockMovement,
} from '@/types/business';

import type { BusinessProfile } from './business-profile';

export type AppBackupData = AppBackupPayload['data'];

export type AppBackupPayload = {
  version: '1.0.0';
  exportedAt: string;
  businessProfile: BusinessProfile;
  summary: {
    clients: number;
    appointments: number;
    projects: number;
    budgetCatalogItems: number;
    stockItems: number;
    stockMovements: number;
    inventorySessions: number;
  };
  data: {
    clients: Client[];
    appointments: Appointment[];
    projects: Project[];
    budgetCatalogItems: BudgetCatalogItem[];
    stockItems: StockItem[];
    stockMovements: StockMovement[];
    inventorySessions: InventorySession[];
  };
};

export function buildAppBackupPayload(input: {
  businessProfile: BusinessProfile;
  clients: Client[];
  appointments: Appointment[];
  projects: Project[];
  budgetCatalogItems: BudgetCatalogItem[];
  stockItems: StockItem[];
  stockMovements: StockMovement[];
  inventorySessions: InventorySession[];
}): AppBackupPayload {
  return {
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    businessProfile: input.businessProfile,
    summary: {
      clients: input.clients.length,
      appointments: input.appointments.length,
      projects: input.projects.length,
      budgetCatalogItems: input.budgetCatalogItems.length,
      stockItems: input.stockItems.length,
      stockMovements: input.stockMovements.length,
      inventorySessions: input.inventorySessions.length,
    },
    data: {
      clients: input.clients,
      appointments: input.appointments,
      projects: input.projects,
      budgetCatalogItems: input.budgetCatalogItems,
      stockItems: input.stockItems,
      stockMovements: input.stockMovements,
      inventorySessions: input.inventorySessions,
    },
  };
}

export async function shareAppBackup(payload: AppBackupPayload, companyName?: string) {
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Compartilhamento indisponivel neste dispositivo.');
  }

  const safeCompanyName =
    companyName
      ?.normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'marcenaria-app';

  const timestamp = payload.exportedAt.replace(/[:.]/g, '-');
  const fileUri = `${FileSystem.cacheDirectory}${safeCompanyName}-backup-${timestamp}.json`;

  await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });

  await Sharing.shareAsync(fileUri, {
    mimeType: 'application/json',
    dialogTitle: 'Exportar backup do app',
  });

  return fileUri;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function parseAppBackupPayload(raw: string): AppBackupPayload {
  const parsed = JSON.parse(raw) as unknown;

  if (!isRecord(parsed)) {
    throw new Error('Arquivo de backup invalido.');
  }

  const businessProfile = isRecord(parsed.businessProfile)
    ? {
        companyName:
          typeof parsed.businessProfile.companyName === 'string' ? parsed.businessProfile.companyName : '',
        description:
          typeof parsed.businessProfile.description === 'string' ? parsed.businessProfile.description : '',
        address: typeof parsed.businessProfile.address === 'string' ? parsed.businessProfile.address : '',
        contact: typeof parsed.businessProfile.contact === 'string' ? parsed.businessProfile.contact : '',
        document: typeof parsed.businessProfile.document === 'string' ? parsed.businessProfile.document : '',
        email: typeof parsed.businessProfile.email === 'string' ? parsed.businessProfile.email : '',
        instagram: typeof parsed.businessProfile.instagram === 'string' ? parsed.businessProfile.instagram : '',
        website: typeof parsed.businessProfile.website === 'string' ? parsed.businessProfile.website : '',
        proposalSignature:
          typeof parsed.businessProfile.proposalSignature === 'string'
            ? parsed.businessProfile.proposalSignature
            : '',
        proposalFooter:
          typeof parsed.businessProfile.proposalFooter === 'string'
            ? parsed.businessProfile.proposalFooter
            : '',
        logoUri: typeof parsed.businessProfile.logoUri === 'string' ? parsed.businessProfile.logoUri : '',
      }
    : {
        companyName: '',
        description: '',
        address: '',
        contact: '',
        document: '',
        email: '',
        instagram: '',
        website: '',
        proposalSignature: '',
        proposalFooter: '',
        logoUri: '',
      };

  const data = isRecord(parsed.data) ? parsed.data : null;
  if (!data) {
    throw new Error('Backup sem dados restauraveis.');
  }

  return {
    version: parsed.version === '1.0.0' ? '1.0.0' : '1.0.0',
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    businessProfile,
    summary: {
      clients: asArray<Client>(data.clients).length,
      appointments: asArray<Appointment>(data.appointments).length,
      projects: asArray<Project>(data.projects).length,
      budgetCatalogItems: asArray<BudgetCatalogItem>(data.budgetCatalogItems).length,
      stockItems: asArray<StockItem>(data.stockItems).length,
      stockMovements: asArray<StockMovement>(data.stockMovements).length,
      inventorySessions: asArray<InventorySession>(data.inventorySessions).length,
    },
    data: {
      clients: asArray<Client>(data.clients),
      appointments: asArray<Appointment>(data.appointments),
      projects: asArray<Project>(data.projects),
      budgetCatalogItems: asArray<BudgetCatalogItem>(data.budgetCatalogItems),
      stockItems: asArray<StockItem>(data.stockItems),
      stockMovements: asArray<StockMovement>(data.stockMovements),
      inventorySessions: asArray<InventorySession>(data.inventorySessions),
    },
  };
}
