export type StarterTemplateId =
  'habits-starter' | 'finance-limits-starter' | 'meals-starter';

export interface StarterTemplateSummary {
  id: StarterTemplateId;
  module: 'habits' | 'finances' | 'meals';
  title: string;
  description: string;
  item_count: number;
}

export interface ApplyTemplateResponse {
  templateId: StarterTemplateId;
  createdCount: number;
  skippedCount: number;
}
