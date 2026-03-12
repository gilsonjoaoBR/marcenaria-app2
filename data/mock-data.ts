import type {
  Appointment,
  BudgetCatalogItem,
  Client,
  DashboardMetrics,
  Project,
  StockItem,
  StockMovement,
} from '@/types/business';

export const clientsMock: Client[] = [
  {
    id: 'cli-001',
    fullName: 'Beltrano de Souza',
    phone: '(11) 98888-1111',
    whatsapp: '(11) 98888-1111',
    address: 'Rua das Palmeiras, 120',
    neighborhood: 'Centro',
    city: 'Sao Paulo',
    state: 'SP',
    createdAt: '2026-02-10T09:00:00.000Z',
    updatedAt: '2026-02-10T09:00:00.000Z',
  },
  {
    id: 'cli-002',
    fullName: 'Carla Mendes',
    phone: '(11) 97777-2222',
    address: 'Av. Brasil, 450',
    neighborhood: 'Jardins',
    city: 'Sao Paulo',
    state: 'SP',
    createdAt: '2026-02-11T14:15:00.000Z',
    updatedAt: '2026-02-11T14:15:00.000Z',
  },
];

export const projectsMock: Project[] = [
  {
    id: 'pro-001',
    clientId: 'cli-001',
    title: 'Cozinha planejada',
    environment: 'Cozinha',
    status: 'aguardando_aprovacao',
    budgetStatus: 'enviado',
    budgetAmountCents: 1850000,
    budgetSentAt: '2026-02-14T15:30:00.000Z',
    estimatedDeliveryDate: '2026-03-15T00:00:00.000Z',
    createdAt: '2026-02-12T10:00:00.000Z',
    updatedAt: '2026-02-14T15:30:00.000Z',
  },
  {
    id: 'pro-002',
    clientId: 'cli-002',
    title: 'Armario de quarto',
    environment: 'Quarto',
    status: 'em_producao',
    budgetStatus: 'aprovado',
    budgetAmountCents: 920000,
    budgetSentAt: '2026-02-08T11:00:00.000Z',
    budgetApprovedAt: '2026-02-10T13:45:00.000Z',
    estimatedDeliveryDate: '2026-02-25T00:00:00.000Z',
    createdAt: '2026-02-07T09:00:00.000Z',
    updatedAt: '2026-02-10T13:45:00.000Z',
  },
];

export const appointmentsMock: Appointment[] = [
  {
    id: 'apt-001',
    clientId: 'cli-001',
    projectId: 'pro-001',
    status: 'agendado',
    scheduledAt: '2026-02-20T14:00:00.000Z',
    durationMinutes: 60,
    address: 'Rua das Palmeiras, 120 - Centro - Sao Paulo/SP',
    contactName: 'Beltrano de Souza',
    contactPhone: '(11) 98888-1111',
    notes: 'Levar catalogo de acabamentos',
    createdAt: '2026-02-18T10:00:00.000Z',
    updatedAt: '2026-02-18T10:00:00.000Z',
  },
];

export const stockItemsMock: StockItem[] = [
  {
    id: 'stk-001',
    sku: 'DOB-RETA-35',
    name: 'Dobradica reta 35mm',
    category: 'ferragem',
    subcategory: 'dobradicas',
    unit: 'un',
    currentQuantity: 170,
    minimumQuantity: 50,
    averageCostCents: 750,
    location: 'Prateleira A1',
    createdAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-18T12:00:00.000Z',
  },
  {
    id: 'stk-002',
    sku: 'CORR-TELE-45',
    name: 'Corredica telescopica 45cm',
    category: 'ferragem',
    subcategory: 'corredicas',
    unit: 'par',
    currentQuantity: 24,
    minimumQuantity: 20,
    averageCostCents: 3200,
    location: 'Prateleira B2',
    createdAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-17T16:30:00.000Z',
  },
];

export const stockMovementsMock: StockMovement[] = [
  {
    id: 'mov-001',
    itemId: 'stk-001',
    type: 'entrada',
    quantity: 200,
    unitCostCents: 700,
    supplier: 'Ferragens Brasil',
    occurredAt: '2026-02-01T08:00:00.000Z',
    createdAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'mov-002',
    itemId: 'stk-001',
    type: 'saida',
    quantity: 30,
    projectId: 'pro-001',
    clientId: 'cli-001',
    notes: 'Consumo no projeto cozinha Beltrano',
    occurredAt: '2026-02-18T12:00:00.000Z',
    createdAt: '2026-02-18T12:00:00.000Z',
  },
];

export const budgetCatalogItemsMock: BudgetCatalogItem[] = [
  {
    id: 'cat-001',
    title: 'Projeto executivo sob medida',
    type: 'servico',
    defaultAmountCents: 18000,
    notes: 'Levantamento, desenho e detalhamento tecnico.',
    createdAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'cat-002',
    title: 'Montagem e instalacao final',
    type: 'servico',
    defaultAmountCents: 22000,
    notes: 'Equipe de montagem, alinhamento e regulagem.',
    createdAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'cat-003',
    title: 'Modulo aereo planejado',
    type: 'produto',
    defaultAmountCents: 48000,
    notes: 'Estrutura sob medida com acabamento padrao.',
    createdAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-01T08:00:00.000Z',
  },
  {
    id: 'cat-004',
    title: 'Gabinete inferior planejado',
    type: 'produto',
    defaultAmountCents: 64000,
    notes: 'Gabinete com ferragens e divisorias conforme projeto.',
    createdAt: '2026-02-01T08:00:00.000Z',
    updatedAt: '2026-02-01T08:00:00.000Z',
  },
];

export const dashboardMetricsMock: DashboardMetrics = {
  pendingBudgets: 1,
  approvedBudgets: 1,
  deliveriesThisWeek: 1,
  lowStockItems: 0,
};
