import type {
  ApplyTemplateResponse,
  StarterTemplateId,
  StarterTemplateSummary,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';

export async function fetchStarterTemplates(
  token: string
): Promise<StarterTemplateSummary[]> {
  const data = await apiRequest<{ templates: StarterTemplateSummary[] }>('/templates', {
    token,
  });
  return data.templates;
}

export async function applyStarterTemplateApi(
  token: string,
  templateId: StarterTemplateId
): Promise<ApplyTemplateResponse> {
  const result = await apiRequest<ApplyTemplateResponse>(
    `/templates/${encodeURIComponent(templateId)}/apply`,
    {
      method: 'POST',
      token,
    }
  );

  invalidateCachePrefix('dashboard:');
  if (templateId === 'habits-starter') {
    invalidateCachePrefix('habits:');
  } else if (templateId === 'finance-limits-starter') {
    invalidateCachePrefix('finance:');
  } else if (templateId === 'meals-starter') {
    invalidateCachePrefix('meals:');
  }

  return result;
}
