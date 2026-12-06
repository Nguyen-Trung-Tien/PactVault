import { z } from 'zod';

export const clauseRuleSchema = z.object({
  code: z.string().trim().min(3).max(64),
  ruleType: z.enum([
    'REGEX_FORBIDDEN',
    'KEYWORD_AMBIGUOUS',
    'REQUIRED_METRIC',
    'TIMEZONE_MISSING',
    'ASYMMETRIC_PENALTY',
  ]),
  severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  weight: z.number().int().min(1).max(50),
  pattern: z.string().trim().min(1),
  targetField: z.string().trim().min(1).max(64),
  titleVi: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().min(2).max(200),
  descriptionVi: z.string().trim().min(2),
  descriptionEn: z.string().trim().min(2),
  suggestionVi: z.string().trim().min(2),
  suggestionEn: z.string().trim().min(2),
  isActive: z.boolean(),
});

export type ClauseRuleFormValues = z.infer<typeof clauseRuleSchema>;
