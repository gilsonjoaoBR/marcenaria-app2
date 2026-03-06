export type Id = string;

export type ContactChannel = 'whatsapp' | 'phone' | 'instagram' | 'email';
export type LeadSource = 'indicacao' | 'instagram' | 'mercado_livre' | 'whatsapp' | 'outros';
export type LeadStage = 'lead_novo' | 'contato_inicial' | 'visita_agendada' | 'orcamento_enviado' | 'cliente';

export type ProjectStatus =
  | 'agendado'
  | 'visitado'
  | 'orcamento_enviado'
  | 'aguardando_aprovacao'
  | 'aprovado'
  | 'em_producao'
  | 'entregue'
  | 'cancelado';

export type AppointmentStatus = 'agendado' | 'realizado' | 'cancelado';

export type BudgetStatus = 'rascunho' | 'enviado' | 'aprovado' | 'reprovado' | 'expirado';
export type AfterSalesStatus = 'aberto' | 'em_atendimento' | 'resolvido';

export type StockMovementType = 'entrada' | 'saida' | 'reserva' | 'ajuste';
export type StockItemCategory = 'material' | 'ferragem' | 'insumo' | 'ferramenta' | 'equipamento';
export type StockConsumableStatus = 'ok' | 'estoque_baixo' | 'em_falta' | 'reservado';
export type StockAssetStatus = 'disponivel' | 'em_uso' | 'em_manutencao' | 'danificado' | 'inativo';
export type InventorySessionStatus = 'em_andamento' | 'finalizado';

export interface Client {
  id: Id;
  fullName: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  instagram?: string;
  leadSource?: LeadSource;
  leadStage?: LeadStage;
  lastContactAt?: string;
  nextAction?: string;
  nextActionAt?: string;
  documentType?: string;
  documentNumber?: string;
  cpf?: string;
  birthDate?: string;
  issuer?: string;
  documentUf?: string;
  documentValidity?: string;
  ocrNotes?: string;
  address: string;
  neighborhood?: string;
  city: string;
  state: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Appointment {
  id: Id;
  clientId: Id;
  projectId?: Id;
  status: AppointmentStatus;
  scheduledAt: string;
  durationMinutes: number;
  address: string;
  contactName: string;
  contactPhone: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: Id;
  clientId: Id;
  title: string;
  description?: string;
  environment?: string;
  status: ProjectStatus;
  budgetStatus: BudgetStatus;
  budgetAmountCents?: number;
  budgetSentAt?: string;
  budgetApprovedAt?: string;
  estimatedDeliveryDate?: string;
  actualDeliveryDate?: string;
  deliveryTermSignedAt?: string;
  completionPhotoCount?: number;
  installationChecklist?: {
    onsiteAssembly: boolean;
    alignment: boolean;
    finishing: boolean;
    cleaning: boolean;
  };
  afterSalesCases?: {
    id: Id;
    openedAt: string;
    status: AfterSalesStatus;
    description: string;
  }[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockItem {
  id: Id;
  sku?: string;
  name: string;
  category?: StockItemCategory;
  subcategory?: string;
  unit: 'un' | 'm' | 'm2' | 'kit' | 'par';
  currentQuantity: number;
  minimumQuantity: number;
  averageCostCents?: number;
  location?: string;
  supplier?: string;
  notes?: string;
  consumableStatus?: StockConsumableStatus;
  brand?: string;
  model?: string;
  assetCode?: string;
  assetStatus?: StockAssetStatus;
  purchaseDate?: string;
  lastMaintenanceAt?: string;
  nextMaintenanceAt?: string;
  responsible?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: Id;
  itemId: Id;
  type: StockMovementType;
  quantity: number;
  unitCostCents?: number;
  projectId?: Id;
  clientId?: Id;
  supplier?: string;
  occurredAt: string;
  notes?: string;
  createdAt: string;
}

export interface InventoryCountItem {
  itemId: Id;
  countedQuantity: number;
  systemQuantity: number;
  difference: number;
  updatedAt: string;
}

export interface InventorySession {
  id: Id;
  name: string;
  category: StockItemCategory | 'todos';
  status: InventorySessionStatus;
  startedAt: string;
  finishedAt?: string;
  counts: InventoryCountItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DashboardMetrics {
  pendingBudgets: number;
  approvedBudgets: number;
  deliveriesThisWeek: number;
  lowStockItems: number;
}
