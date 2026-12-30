import type {
  CreateCategorizationRuleRequest,
  FinanceCategorizationRule,
  FinancePeriodReport,
  ImportCommitItem,
  ImportCommitResponse,
  ImportPreviewRequest,
  ImportPreviewResponse,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';

export async function fetchCategorizationRules(
  token: string
): Promise<FinanceCategorizationRule[]> {
  const data = await apiRequest<{ rules: FinanceCategorizationRule[] }>(
    '/finance/rules',
    {
      token,
    }
  );
  return data.rules;
}

export async function createCategorizationRuleApi(
  token: string,
  input: CreateCategorizationRuleRequest
): Promise<FinanceCategorizationRule> {
  const data = await apiRequest<{ rule: FinanceCategorizationRule }>('/finance/rules', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.rule;
}

export async function deleteCategorizationRuleApi(
  token: string,
  ruleId: string
): Promise<void> {
  await apiRequest<void>(`/finance/rules/${ruleId}`, {
    method: 'DELETE',
    token,
  });
}

export async function previewStatementImportApi(
  token: string,
  input: ImportPreviewRequest
): Promise<ImportPreviewResponse> {
  const data = await apiRequest<{ preview: ImportPreviewResponse }>(
    '/finance/import/preview',
    {
      method: 'POST',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.preview;
}

export async function commitStatementImportApi(
  token: string,
  items: ImportCommitItem[]
): Promise<ImportCommitResponse> {
  const result = await apiRequest<ImportCommitResponse>('/finance/import/commit', {
    method: 'POST',
    token,
    body: JSON.stringify({ items }),
  });
  invalidateCachePrefix('finance:');
  invalidateCachePrefix('dashboard:');
  return result;
}

export async function fetchFinancePeriodReport(
  token: string,
  from: string,
  to: string
): Promise<FinancePeriodReport> {
  const params = new URLSearchParams({ from, to, format: 'json' });
  const data = await apiRequest<{ report: FinancePeriodReport }>(
    `/finance/report?${params.toString()}`,
    { token }
  );
  return data.report;
}
