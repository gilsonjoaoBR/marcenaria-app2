import type { BudgetLineItem } from '@/types/business';

type BudgetTemplate = {
  label: string;
  title: string;
  items: { description: string; amountCents: number }[];
};

function normalizeText(value?: string) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const BUDGET_TEMPLATES: Record<string, BudgetTemplate> = {
  cozinha: {
    label: 'Modelo cozinha',
    title: 'Projeto de cozinha planejada',
    items: [
      { description: 'Projeto executivo e detalhamento', amountCents: 18000 },
      { description: 'Marcenaria sob medida', amountCents: 72000 },
      { description: 'Ferragens e instalacao', amountCents: 30000 },
    ],
  },
  quarto: {
    label: 'Modelo quarto',
    title: 'Projeto de dormitorio planejado',
    items: [
      { description: 'Projeto executivo e medicao', amountCents: 12000 },
      { description: 'Guarda-roupa e modulo principal', amountCents: 38000 },
      { description: 'Montagem e regulagem final', amountCents: 15000 },
    ],
  },
  banheiro: {
    label: 'Modelo banheiro',
    title: 'Projeto de banheiro planejado',
    items: [
      { description: 'Projeto e levantamento tecnico', amountCents: 9000 },
      { description: 'Gabinete e armario sob medida', amountCents: 24000 },
      { description: 'Instalacao e acabamento', amountCents: 12000 },
    ],
  },
  homeoffice: {
    label: 'Modelo home office',
    title: 'Projeto de home office planejado',
    items: [
      { description: 'Projeto tecnico e ergonomia', amountCents: 14000 },
      { description: 'Bancada e armarios planejados', amountCents: 28000 },
      { description: 'Passagem tecnica e instalacao', amountCents: 13000 },
    ],
  },
};

function mapToDraftItems(items: BudgetTemplate['items']): BudgetLineItem[] {
  return items.map((item, index) => ({
    id: `budget-item-${Date.now()}-${index + 1}`,
    description: item.description,
    amountCents: item.amountCents,
  }));
}

export function suggestBudgetCompositionByEnvironment(environment?: string) {
  const normalized = normalizeText(environment);
  if (!normalized) return null;
  if (normalized.includes('cozinha')) {
    const template = BUDGET_TEMPLATES.cozinha;
    return {
      ...template,
      items: mapToDraftItems(template.items),
    };
  }
  if (normalized.includes('quarto')) {
    const template = BUDGET_TEMPLATES.quarto;
    return {
      ...template,
      items: mapToDraftItems(template.items),
    };
  }
  if (normalized.includes('banheiro')) {
    const template = BUDGET_TEMPLATES.banheiro;
    return {
      ...template,
      items: mapToDraftItems(template.items),
    };
  }
  if (normalized.includes('home') || normalized.includes('escritorio')) {
    const template = BUDGET_TEMPLATES.homeoffice;
    return {
      ...template,
      items: mapToDraftItems(template.items),
    };
  }
  return null;
}

export function sumBudgetItems(items: Pick<BudgetLineItem, 'amountCents'>[]) {
  return items.reduce((total, item) => total + item.amountCents, 0);
}
