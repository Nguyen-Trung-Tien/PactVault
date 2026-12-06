export interface PactTemplateEntity {
  id: string;
  slug: string;
  category: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  defaultTermsJson: Record<string, unknown>;
  recommendedStakeVnd: number;
  defaultFrequencyHours: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
