import { z } from 'zod';

export const pactStudioSchema = z.object({
  title: z.string().trim().min(3).max(200),
  pactType: z.enum(['SOLO', 'BILATERAL', 'GROUP']),
  stakeAmountVnd: z.coerce.number().int().min(10_000),
  timezone: z.string().trim().min(2).max(64),
  checkinFrequencyHours: z.coerce.number().int().min(1),
  maxMissedCheckins: z.coerce.number().int().min(0),
  startsAt: z.string().min(1),
  endsAt: z.string().min(1),
  objective: z.string().trim().min(1),
  evidenceSpec: z.string().trim(),
  penaltyClause: z.string().trim(),
  gracePeriodMinutes: z.coerce.number().int().min(0).max(720),
});

export type PactStudioFormValues = z.infer<typeof pactStudioSchema>;
