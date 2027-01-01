import type {
  ReminderModule,
  TransactionType,
  UrgentTaskPriority,
} from '@core-planner/shared-types';
import { addLocalDays } from '../../shared/utils/date';

export type QuickCaptureKind = 'finance' | 'task' | 'habit' | 'reminder';

export interface ParsedFinanceCapture {
  kind: 'finance';
  transactionType: TransactionType;
  amount_cents: number;
  category: string;
  description: string;
  occurred_at: string;
}

export interface ParsedTaskCapture {
  kind: 'task';
  title: string;
  priority: UrgentTaskPriority;
  due_date: string | null;
}

export interface ParsedHabitCapture {
  kind: 'habit';
  title: string;
  days_mask: number;
  scheduleLabel: string;
}

export interface ParsedReminderCapture {
  kind: 'reminder';
  title: string;
  remind_date: string;
  remind_time: string | null;
  module: ReminderModule;
}

export type QuickCapturePreview =
  ParsedFinanceCapture | ParsedTaskCapture | ParsedHabitCapture | ParsedReminderCapture;

const EXPENSE_VERBS =
  /^(gastei|paguei|comprei|despesa|gasto|saida|saída|almocei|jantei|abasteci)\b/i;
const INCOME_VERBS =
  /^(recebi|ganhei|entrou|receita|salario|salário|freelance|pix recebido)\b/i;
const HABIT_PREFIX = /^(h[aá]bito|rotina|criar h[aá]bito)\s*[:\-–]?\s*/i;
const REMINDER_PREFIX =
  /^(lembrete|lembrar(?:\s+de)?|aviso|avisar(?:\s+de)?)\s*[:\-–]?\s*/i;
const TASK_PREFIX = /^(tarefa|fazer|pend[eê]ncia|urgente|to-?do)\s*[:\-–]?\s*/i;

const CATEGORY_KEYWORDS: Array<{ category: string; pattern: RegExp }> = [
  {
    category: 'Alimentação',
    pattern:
      /\b(mercado|supermercado|padaria|lanche|almo[cç]o|jantar|caf[eé]|restaurante|ifood|pizza|a[cç]ougue|feira)\b/i,
  },
  {
    category: 'Transporte',
    pattern:
      /\b(uber|99|gasolina|combust[ií]vel|estacionamento|[oô]nibus|metr[oô]|ped[aá]gio)\b/i,
  },
  {
    category: 'Moradia',
    pattern: /\b(aluguel|condom[ií]nio|iptu|reforma|m[oó]veis)\b/i,
  },
  {
    category: 'Contas',
    pattern: /\b(luz|energia|[aá]gua|internet|celular|telefone|fatura|boleto)\b/i,
  },
  {
    category: 'Saúde',
    pattern: /\b(farm[aá]cia|rem[eé]dio|m[eé]dico|consulta|exame|academia|dentista)\b/i,
  },
  {
    category: 'Educação',
    pattern: /\b(curso|livro|faculdade|escola|aula|mensalidade)\b/i,
  },
  {
    category: 'Lazer',
    pattern: /\b(cinema|streaming|netflix|spotify|jogo|viagem|show|bar)\b/i,
  },
  {
    category: 'Salário',
    pattern: /\b(sal[aá]rio|holerite|pagamento|13[oº])\b/i,
  },
  {
    category: 'Freelance',
    pattern: /\b(freelance|freela|projeto|cliente|consultoria)\b/i,
  },
];

/**
 * Parses a BRL positive monetary token into exact integer cents using string ops only.
 */
function parseMonetaryTokenToCents(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned || !/^[0-9.,]+$/.test(cleaned)) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  let intPart = cleaned;
  let fracPart = '';

  if (lastComma !== -1 && lastDot !== -1) {
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    const splitIdx = Math.max(lastComma, lastDot);
    intPart = cleaned.slice(0, splitIdx).split(thousandsSep).join('');
    fracPart = cleaned.slice(splitIdx + 1);
    if (!/^\d+$/.test(intPart) || !/^\d{1,2}$/.test(fracPart)) return null;
  } else if (lastComma !== -1) {
    const parts = cleaned.split(',');
    if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) {
      return null;
    }
    intPart = parts[0];
    fracPart = parts[1];
  } else if (lastDot !== -1) {
    const parts = cleaned.split('.');
    if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d{1,2}$/.test(parts[1])) {
      intPart = parts[0];
      fracPart = parts[1];
    } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      intPart = parts.join('');
    } else {
      return null;
    }
  }

  if (!/^\d+$/.test(intPart)) return null;
  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

function extractDateFromText(
  text: string,
  todayKey: string
): { date: string | null; cleaned: string } {
  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(text);
  if (isoMatch) {
    return {
      date: isoMatch[1],
      cleaned: text.replace(isoMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  const brMatch = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(text);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = brMatch[3] ? Number(brMatch[3]) : Number(todayKey.slice(0, 4));
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return {
        date,
        cleaned: text.replace(brMatch[0], ' ').replace(/\s+/g, ' ').trim(),
      };
    }
  }

  const amanhaRegex = /(?:^|\s)amanh[aã](?=\s|$|[.,!?;:])/i;
  if (amanhaRegex.test(text)) {
    return {
      date: addLocalDays(todayKey, 1),
      cleaned: text.replace(amanhaRegex, ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  if (/\bontem\b/i.test(text)) {
    return {
      date: addLocalDays(todayKey, -1),
      cleaned: text
        .replace(/\bontem\b/i, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    };
  }

  if (/\bhoje\b/i.test(text)) {
    return {
      date: todayKey,
      cleaned: text
        .replace(/\bhoje\b/i, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    };
  }

  return { date: null, cleaned: text };
}

function extractTimeFromText(text: string): { time: string | null; cleaned: string } {
  const colonMatch = /\b(?:[àa]s\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i.exec(text);
  if (colonMatch) {
    const hh = String(Number(colonMatch[1])).padStart(2, '0');
    const mm = colonMatch[2];
    return {
      time: `${hh}:${mm}`,
      cleaned: text.replace(colonMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  const hMatch = /\b(?:[àa]s\s+)?([01]?\d|2[0-3])h([0-5]\d)?\b/i.exec(text);
  if (hMatch) {
    const hh = String(Number(hMatch[1])).padStart(2, '0');
    const mm = hMatch[2] ?? '00';
    return {
      time: `${hh}:${mm}`,
      cleaned: text.replace(hMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  return { time: null, cleaned: text };
}

function extractHabitDaysMask(text: string): {
  days_mask: number;
  scheduleLabel: string;
  cleaned: string;
} {
  let cleaned = text;
  if (/\b(todos?\s+os?\s+dias?|todo\s+dia|diariamente|di[aá]rio)\b/i.test(cleaned)) {
    cleaned = cleaned
      .replace(/\b(todos?\s+os?\s+dias?|todo\s+dia|diariamente|di[aá]rio)\b/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { days_mask: 127, scheduleLabel: 'Todos os dias', cleaned };
  }

  if (/\b(dias\s+[uú]teis|seg\s+a\s+sex)\b/i.test(cleaned)) {
    cleaned = cleaned
      .replace(/\b(dias\s+[uú]teis|seg\s+a\s+sex)\b/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { days_mask: 62, scheduleLabel: 'Seg a Sex', cleaned };
  }

  if (/\b(fim\s+de\s+semana|finais\s+de\s+semana)\b/i.test(cleaned)) {
    cleaned = cleaned
      .replace(/\b(fim\s+de\s+semana|finais\s+de\s+semana)\b/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { days_mask: 65, scheduleLabel: 'Fim de semana', cleaned };
  }

  const dayDefs: Array<{ bit: number; label: string; regex: RegExp }> = [
    { bit: 1, label: 'Dom', regex: /\bdom(?:ingo)?\b/i },
    { bit: 2, label: 'Seg', regex: /\bseg(?:unda(?:-feira)?)?\b/i },
    { bit: 4, label: 'Ter', regex: /\bter(?:[cç]a(?:-feira)?)?\b/i },
    { bit: 8, label: 'Qua', regex: /\bqua(?:rta(?:-feira)?)?\b/i },
    { bit: 16, label: 'Qui', regex: /\bqui(?:nta(?:-feira)?)?\b/i },
    { bit: 32, label: 'Sex', regex: /\bsex(?:ta(?:-feira)?)?\b/i },
    { bit: 64, label: 'Sáb', regex: /\bs[aá]b(?:ado)?\b/i },
  ];

  let mask = 0;
  const labels: string[] = [];
  for (const d of dayDefs) {
    if (d.regex.test(cleaned)) {
      mask |= d.bit;
      labels.push(d.label);
      cleaned = cleaned.replace(d.regex, ' ');
    }
  }

  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  if (mask > 0) {
    return { days_mask: mask, scheduleLabel: labels.join(', '), cleaned };
  }

  return { days_mask: 127, scheduleLabel: 'Todos os dias', cleaned };
}

function detectCategory(text: string, type: TransactionType): string {
  for (const item of CATEGORY_KEYWORDS) {
    if (item.pattern.test(text)) {
      return item.category;
    }
  }
  return type === 'income' ? 'Salário' : 'Outros';
}

function detectReminderModule(text: string): ReminderModule {
  if (/\b(conta|fatura|boleto|pagar|aluguel|internet|luz)\b/i.test(text)) {
    return 'finances';
  }
  if (/\b(rem[eé]dio|vitamina|[aá]gua|treino|consulta)\b/i.test(text)) {
    return 'meals';
  }
  if (/\b(comprar|mercado|lista)\b/i.test(text)) {
    return 'shopping';
  }
  if (/\b(h[aá]bito|estudar|ler|meditar)\b/i.test(text)) {
    return 'habits';
  }
  return 'general';
}

/**
 * Deterministic local PT-BR parser for quick capture.
 * Returns a structured preview for explicit user confirmation (never persists directly).
 */
export function parseQuickCaptureInput(
  rawInput: string,
  todayKey: string
): QuickCapturePreview | null {
  const trimmed = rawInput.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) return null;

  // 1. Explicit Habit intent
  if (HABIT_PREFIX.test(trimmed)) {
    const withoutPrefix = trimmed.replace(HABIT_PREFIX, '').trim();
    const { days_mask, scheduleLabel, cleaned } = extractHabitDaysMask(withoutPrefix);
    const title = (cleaned || withoutPrefix).slice(0, 100).trim();
    if (!title) return null;
    return {
      kind: 'habit',
      title,
      days_mask,
      scheduleLabel,
    };
  }

  // 2. Explicit Reminder intent
  if (REMINDER_PREFIX.test(trimmed)) {
    const withoutPrefix = trimmed.replace(REMINDER_PREFIX, '').trim();
    const { date, cleaned: afterDate } = extractDateFromText(withoutPrefix, todayKey);
    const { time, cleaned: afterTime } = extractTimeFromText(afterDate);
    const title = (afterTime || withoutPrefix).slice(0, 120).trim();
    if (!title) return null;
    return {
      kind: 'reminder',
      title,
      remind_date: date ?? todayKey,
      remind_time: time,
      module: detectReminderModule(title),
    };
  }

  // 3. Explicit Task intent
  if (TASK_PREFIX.test(trimmed)) {
    const withoutPrefix = trimmed.replace(TASK_PREFIX, '').trim();
    const priority: UrgentTaskPriority =
      /\b(urgente|alta|cr[ií]tica|prioridade alta)\b/i.test(trimmed)
        ? 'high'
        : /\b(baixa|depois|sem pressa)\b/i.test(trimmed)
          ? 'low'
          : 'medium';
    const { date, cleaned: afterDate } = extractDateFromText(withoutPrefix, todayKey);
    const title = afterDate
      .replace(/\b(urgente|prioridade\s+(?:alta|m[eé]dia|baixa))\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    if (!title) return null;
    return {
      kind: 'task',
      title,
      priority,
      due_date: date,
    };
  }

  // 4. Finance intent (explicit verb or R$ / reais / numeric amount)
  const moneyRegex =
    /(?:R\$\s*)(\d+(?:[.,]\d{1,3})*(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,3})*(?:[.,]\d{1,2})?)\s*(?:reais|real|r\$)/i;
  const verbFinance = EXPENSE_VERBS.test(trimmed) || INCOME_VERBS.test(trimmed);
  const explicitMoneyMatch = moneyRegex.exec(trimmed);
  const looseNumberMatch = verbFinance ? /\b(\d+(?:[.,]\d{1,2})?)\b/.exec(trimmed) : null;

  const amountToken =
    explicitMoneyMatch?.[1] ?? explicitMoneyMatch?.[2] ?? looseNumberMatch?.[1] ?? null;

  if (amountToken) {
    const amountCents = parseMonetaryTokenToCents(amountToken);
    if (amountCents !== null) {
      const txType: TransactionType = INCOME_VERBS.test(trimmed) ? 'income' : 'expense';
      const { date, cleaned: afterDate } = extractDateFromText(trimmed, todayKey);
      const rawMatched = explicitMoneyMatch?.[0] ?? looseNumberMatch?.[0] ?? '';
      let desc = afterDate
        .replace(rawMatched, ' ')
        .replace(EXPENSE_VERBS, ' ')
        .replace(INCOME_VERBS, ' ')
        .replace(/\b(de|no|na|nos|nas|com|em|para|pro|pra|por)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const category = detectCategory(trimmed, txType);
      if (!desc) {
        desc = category;
      }
      desc = desc.charAt(0).toUpperCase() + desc.slice(1);

      return {
        kind: 'finance',
        transactionType: txType,
        amount_cents: amountCents,
        category,
        description: desc.slice(0, 160),
        occurred_at: date ?? todayKey,
      };
    }
  }

  // 5. Fallback: if text has an explicit time (e.g. "Reunião amanhã 15h"), treat as reminder; otherwise task
  const { date, cleaned: afterDate } = extractDateFromText(trimmed, todayKey);
  const { time, cleaned: afterTime } = extractTimeFromText(afterDate);
  if (time) {
    const title = (afterTime || trimmed).slice(0, 120).trim();
    return {
      kind: 'reminder',
      title,
      remind_date: date ?? todayKey,
      remind_time: time,
      module: detectReminderModule(title),
    };
  }

  const priority: UrgentTaskPriority = /\b(urgente|hoje|agora|importante)\b/i.test(
    trimmed
  )
    ? 'high'
    : 'medium';
  const title = (afterDate || trimmed).slice(0, 140).trim();
  if (!title) return null;

  return {
    kind: 'task',
    title,
    priority,
    due_date: date,
  };
}
