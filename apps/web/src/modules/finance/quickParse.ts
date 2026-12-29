import type {
  CreateTransactionRequest,
  TransactionType,
} from '@core-planner/shared-types';
import { addLocalDays, getLocalTodayKey } from '../../shared/utils/date';
import { parseCurrencyToCents } from './finance.api';

const EXPENSE_KEYWORDS: Array<{ category: string; terms: string[] }> = [
  {
    category: 'Alimentação',
    terms: [
      'mercado',
      'supermercado',
      'almoço',
      'almoco',
      'jantar',
      'café',
      'cafe',
      'padaria',
      'ifood',
      'lanche',
      'restaurante',
      'pizza',
      'feira',
    ],
  },
  {
    category: 'Transporte',
    terms: [
      'uber',
      '99',
      'gasolina',
      'combustível',
      'combustivel',
      'ônibus',
      'onibus',
      'metrô',
      'metro',
      'estacionamento',
      'pedágio',
      'pedagio',
    ],
  },
  {
    category: 'Moradia',
    terms: ['aluguel', 'condomínio', 'condominio', 'iptu', 'reforma', 'móveis', 'moveis'],
  },
  {
    category: 'Contas',
    terms: [
      'luz',
      'energia',
      'água',
      'agua',
      'internet',
      'celular',
      'telefone',
      'gás',
      'gas',
      'fatura',
    ],
  },
  {
    category: 'Saúde',
    terms: [
      'farmácia',
      'farmacia',
      'remédio',
      'remedio',
      'médico',
      'medico',
      'consulta',
      'dentista',
      'academia',
      'exame',
    ],
  },
  {
    category: 'Educação',
    terms: ['curso', 'livro', 'faculdade', 'escola', 'aula', 'mensalidade'],
  },
  {
    category: 'Lazer',
    terms: ['cinema', 'netflix', 'spotify', 'viagem', 'show', 'bar', 'jogo', 'ingresso'],
  },
];

const INCOME_KEYWORDS: Array<{ category: string; terms: string[] }> = [
  { category: 'Salário', terms: ['salário', 'salario', 'holerite', 'pagamento', '13o'] },
  {
    category: 'Freelance',
    terms: ['freela', 'freelance', 'projeto', 'serviço', 'servico'],
  },
  {
    category: 'Investimentos',
    terms: ['dividendo', 'dividendos', 'rendimento', 'juros', 'resgate'],
  },
];

function inferCategory(type: TransactionType, normalizedText: string): string {
  const list = type === 'income' ? INCOME_KEYWORDS : EXPENSE_KEYWORDS;
  for (const entry of list) {
    if (entry.terms.some((term) => normalizedText.includes(term))) {
      return entry.category;
    }
  }
  return 'Outros';
}

/**
 * Deterministically parses a short pt-BR phrase into a CreateTransactionRequest.
 * Examples:
 *  - "Mercado 85,50" -> expense, Alimentação, 8550, today
 *  - "+Freela 1200" -> income, Freelance, 120000, today
 *  - "Tênis 300 3x" -> expense, Outros, 30000, today, installments: 3
 *  - "Uber 32 ontem" -> expense, Transporte, 3200, yesterday
 */
export function parseQuickTransactionPhrase(
  rawInput: string
): CreateTransactionRequest | null {
  let working = rawInput.trim();
  if (!working) return null;

  let type: TransactionType = 'expense';
  if (working.startsWith('+')) {
    type = 'income';
    working = working.slice(1).trim();
  } else if (working.startsWith('-')) {
    type = 'expense';
    working = working.slice(1).trim();
  } else if (/^(recebi|receita|sal[áa]rio|freela|dividendo)/i.test(working)) {
    type = 'income';
  }

  let occurredAt = getLocalTodayKey();
  if (/\bontem\b/i.test(working)) {
    occurredAt = addLocalDays(occurredAt, -1);
    working = working.replace(/\bontem\b/gi, ' ').trim();
  } else if (/\bhoje\b/i.test(working)) {
    working = working.replace(/\bhoje\b/gi, ' ').trim();
  }

  let installments: number | undefined;
  const installmentMatch = working.match(/\b(\d{1,2})\s*x\b/i);
  if (installmentMatch) {
    const parsedInst = Number(installmentMatch[1]);
    if (parsedInst >= 2 && parsedInst <= 36) {
      installments = parsedInst;
      working = working.replace(installmentMatch[0], ' ').trim();
    }
  }

  // Extract amount token (supports optional "R$" prefix and BRL/US decimal formats)
  const amountRegex =
    /(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/g;
  let lastAmountMatch: RegExpExecArray | null = null;
  let current: RegExpExecArray | null = amountRegex.exec(working);
  while (current !== null) {
    lastAmountMatch = current;
    current = amountRegex.exec(working);
  }

  if (!lastAmountMatch) {
    return null;
  }

  const amountCents = parseCurrencyToCents(lastAmountMatch[1]);
  if (amountCents === null) {
    return null;
  }

  const description = (
    working.slice(0, lastAmountMatch.index) +
    ' ' +
    working.slice(lastAmountMatch.index + lastAmountMatch[0].length)
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (!description) {
    return null;
  }

  const category = inferCategory(type, description.toLowerCase());

  return {
    type,
    category,
    description: description.slice(0, 160),
    amount_cents: amountCents,
    occurred_at: occurredAt,
    ...(installments ? { installments } : {}),
  };
}
