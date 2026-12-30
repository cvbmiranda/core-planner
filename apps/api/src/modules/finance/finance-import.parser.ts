import { createHash } from 'node:crypto';
import type {
  FinanceCategorizationRule,
  ImportInvalidRow,
  Transaction,
  TransactionType,
} from '@core-planner/shared-types';
import { isValidCalendarDate } from '../habits/habits.service.js';

export const MAX_IMPORT_BYTES = 512 * 1024; // 500 KiB
export const MAX_IMPORT_ROWS = 500;

export interface ParsedStatementRow {
  rowIndex: number;
  occurred_at: string;
  type: TransactionType;
  description: string;
  amount_cents: number;
  dedup_hash: string;
}

/**
 * Parses a signed BRL/US monetary string (e.g. "-85,50", "1.234,56", "+1200.00", "R$ -42,5")
 * into exact signed integer cents using string manipulation only (never parseFloat).
 */
export function parseSignedMonetaryToCents(raw: string): number | null {
  let cleaned = raw
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return null;

  let sign = 1;
  if (cleaned.startsWith('-')) {
    sign = -1;
    cleaned = cleaned.slice(1).replace(/^R\$\s*/i, '');
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).replace(/^R\$\s*/i, '');
  }

  if (!cleaned || !/^[0-9.,]+$/.test(cleaned)) {
    return null;
  }

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let intPart = cleaned;
  let fracPart = '';

  if (lastComma !== -1 && lastDot !== -1) {
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    const splitIndex = Math.max(lastComma, lastDot);
    const rawInt = cleaned.slice(0, splitIndex);
    fracPart = cleaned.slice(splitIndex + 1);
    if (rawInt.includes(decimalSep) || !/^\d{1,2}$/.test(fracPart)) {
      return null;
    }
    const thousandsRegex = new RegExp(`^\\d{1,3}(\\${thousandsSep}\\d{3})*$`);
    if (!thousandsRegex.test(rawInt)) {
      return null;
    }
    intPart = rawInt.split(thousandsSep).join('');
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

  if (!/^\d+$/.test(intPart)) {
    return null;
  }

  const absCents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(absCents) || absCents <= 0) {
    return null;
  }

  return sign * absCents;
}

export function normalizeStatementDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return isValidCalendarDate(trimmed) ? trimmed : null;
  }
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const iso = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    return isValidCalendarDate(iso) ? iso : null;
  }
  const ofxMatch = /^(\d{4})(\d{2})(\d{2})/.exec(trimmed);
  if (ofxMatch) {
    const iso = `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;
    return isValidCalendarDate(iso) ? iso : null;
  }
  return null;
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function computeRowDedupHash(
  occurredAt: string,
  type: TransactionType,
  amountCents: number,
  description: string,
  seqCounters: Map<string, number>,
  fitId?: string | null
): string {
  if (fitId && fitId.trim().length > 0) {
    return sha256Hex(`ofx:${fitId.trim()}`);
  }
  const normalizedDesc = description.trim().toLowerCase().replace(/\s+/g, ' ');
  const baseKey = `row:${occurredAt}:${type}:${amountCents}:${normalizedDesc}`;
  const seq = (seqCounters.get(baseKey) ?? 0) + 1;
  seqCounters.set(baseKey, seq);
  return sha256Hex(`${baseKey}#${seq}`);
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function detectCsvDelimiter(headerLine: string): string {
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return semicolons > commas ? ';' : ',';
}

export function parseCsvStatement(content: string): {
  rows: ParsedStatementRow[];
  invalidRows: ImportInvalidRow[];
} {
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows: [], invalidRows: [] };
  }

  const delimiter = detectCsvDelimiter(lines[0]);
  const firstCols = splitCsvLine(lines[0], delimiter).map((c) => c.toLowerCase());

  const dateIdx = firstCols.findIndex((c) =>
    ['data', 'date', 'dt', 'occurred_at'].some((k) => c.includes(k))
  );
  const descIdx = firstCols.findIndex((c) =>
    ['descri', 'hist', 'memo', 'titulo', 'título', 'estabelecimento', 'name'].some((k) =>
      c.includes(k)
    )
  );
  const amountIdx = firstCols.findIndex((c) =>
    ['valor', 'amount', 'quantia', 'preco', 'preço'].some((k) => c.includes(k))
  );
  const typeIdx = firstCols.findIndex((c) => ['tipo', 'type'].includes(c));

  const hasHeader = dateIdx !== -1 && descIdx !== -1 && amountIdx !== -1;
  const colDate = hasHeader ? dateIdx : 0;
  const colDesc = hasHeader ? descIdx : 1;
  const colAmount = hasHeader ? amountIdx : 2;
  const colType = hasHeader ? typeIdx : -1;
  const startIdx = hasHeader ? 1 : 0;

  const rows: ParsedStatementRow[] = [];
  const invalidRows: ImportInvalidRow[] = [];
  const seqCounters = new Map<string, number>();

  for (let i = startIdx; i < lines.length; i += 1) {
    if (rows.length + invalidRows.length >= MAX_IMPORT_ROWS) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: lines[i].slice(0, 120),
        reason: `Limite máximo de ${MAX_IMPORT_ROWS} linhas por importação atingido.`,
      });
      break;
    }

    const cols = splitCsvLine(lines[i], delimiter);
    const rawDate = cols[colDate] ?? '';
    const rawDesc = cols[colDesc] ?? '';
    const rawAmount = cols[colAmount] ?? '';
    const rawType = colType !== -1 ? (cols[colType] ?? '').toLowerCase() : '';

    const occurredAt = normalizeStatementDate(rawDate);
    if (!occurredAt) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: lines[i].slice(0, 120),
        reason: 'Data inválida (use DD/MM/AAAA ou AAAA-MM-DD).',
      });
      continue;
    }

    const signedCents = parseSignedMonetaryToCents(rawAmount);
    if (signedCents === null) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: lines[i].slice(0, 120),
        reason: 'Valor monetário inválido ou zero.',
      });
      continue;
    }

    const description = rawDesc.trim().slice(0, 160);
    if (!description) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: lines[i].slice(0, 120),
        reason: 'Descrição vazia.',
      });
      continue;
    }

    let type: TransactionType;
    if (rawType === 'income' || rawType === 'receita' || rawType === 'credito') {
      type = 'income';
    } else if (rawType === 'expense' || rawType === 'despesa' || rawType === 'debito') {
      type = 'expense';
    } else {
      type = signedCents < 0 ? 'expense' : 'income';
    }

    const amountCents = Math.abs(signedCents);
    const dedupHash = computeRowDedupHash(
      occurredAt,
      type,
      amountCents,
      description,
      seqCounters
    );

    rows.push({
      rowIndex: i + 1,
      occurred_at: occurredAt,
      type,
      description,
      amount_cents: amountCents,
      dedup_hash: dedupHash,
    });
  }

  return { rows, invalidRows };
}

function extractOfxTag(block: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}>\\s*([^<\\r\\n]+)`, 'i');
  const match = regex.exec(block);
  return match ? match[1].trim() : null;
}

export function parseOfxStatement(content: string): {
  rows: ParsedStatementRow[];
  invalidRows: ImportInvalidRow[];
} {
  const blocks = content.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  const rows: ParsedStatementRow[] = [];
  const invalidRows: ImportInvalidRow[] = [];
  const seqCounters = new Map<string, number>();

  for (let i = 0; i < blocks.length; i += 1) {
    if (rows.length + invalidRows.length >= MAX_IMPORT_ROWS) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: '<STMTTRN>...',
        reason: `Limite máximo de ${MAX_IMPORT_ROWS} lançamentos por importação atingido.`,
      });
      break;
    }

    const block = blocks[i];
    const rawDate = extractOfxTag(block, 'DTPOSTED') ?? '';
    const rawAmt = extractOfxTag(block, 'TRNAMT') ?? '';
    const fitId = extractOfxTag(block, 'FITID');
    const name = extractOfxTag(block, 'NAME');
    const memo = extractOfxTag(block, 'MEMO');

    const occurredAt = normalizeStatementDate(rawDate);
    if (!occurredAt) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: rawDate || '<STMTTRN>',
        reason: 'DTPOSTED inválido no bloco OFX.',
      });
      continue;
    }

    const signedCents = parseSignedMonetaryToCents(rawAmt);
    if (signedCents === null) {
      invalidRows.push({
        rowIndex: i + 1,
        raw: rawAmt || '<STMTTRN>',
        reason: 'TRNAMT inválido ou zero no bloco OFX.',
      });
      continue;
    }

    const description = (memo || name || 'Lançamento OFX').trim().slice(0, 160);
    const type: TransactionType = signedCents < 0 ? 'expense' : 'income';
    const amountCents = Math.abs(signedCents);

    const dedupHash = computeRowDedupHash(
      occurredAt,
      type,
      amountCents,
      description,
      seqCounters,
      fitId
    );

    rows.push({
      rowIndex: i + 1,
      occurred_at: occurredAt,
      type,
      description,
      amount_cents: amountCents,
      dedup_hash: dedupHash,
    });
  }

  return { rows, invalidRows };
}

export function matchCategorizationRule(
  rules: FinanceCategorizationRule[],
  description: string,
  type: TransactionType
): { category: string; matchedRuleId: string | null } {
  const haystack = description.toLowerCase();
  for (const rule of rules) {
    if (!rule.active) continue;
    if (rule.direction !== 'any' && rule.direction !== type) continue;
    const needle = rule.pattern.trim().toLowerCase();
    if (needle && haystack.includes(needle)) {
      return { category: rule.category, matchedRuleId: rule.id };
    }
  }
  return { category: 'Outros', matchedRuleId: null };
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",;\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatReportCsv(transactions: Transaction[]): string {
  const header = ['Data', 'Tipo', 'Categoria', 'Descrição', 'Valor (BRL)'].join(';');
  const lines = transactions.map((tx) => {
    const sign = tx.type === 'expense' ? '-' : '';
    const reais = Math.floor(tx.amount_cents / 100);
    const centavos = String(tx.amount_cents % 100).padStart(2, '0');
    const formattedValue = `${sign}${reais},${centavos}`;
    return [
      escapeCsvCell(tx.occurred_at),
      escapeCsvCell(tx.type === 'income' ? 'Receita' : 'Despesa'),
      escapeCsvCell(tx.category),
      escapeCsvCell(tx.description),
      escapeCsvCell(formattedValue),
    ].join(';');
  });
  return [header, ...lines].join('\n');
}
