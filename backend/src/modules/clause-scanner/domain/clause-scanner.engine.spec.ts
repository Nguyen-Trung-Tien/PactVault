import { describe, expect, it } from 'vitest';
import {
  assertValidRulePattern,
  type ClauseRuleDefinition,
  ClauseScannerEngine,
  type PactTermsInput,
} from './clause-scanner.engine';

function makeRule(overrides: Partial<ClauseRuleDefinition>): ClauseRuleDefinition {
  return {
    id: 'rule-1',
    code: 'RULE_TEST',
    ruleType: 'REGEX_FORBIDDEN',
    severity: 'MEDIUM',
    weight: 10,
    pattern: 'forbidden',
    targetField: 'objective',
    titleVi: 'Vi',
    titleEn: 'En',
    descriptionVi: 'Desc Vi',
    descriptionEn: 'Desc En',
    suggestionVi: 'Fix Vi',
    suggestionEn: 'Fix En',
    isActive: true,
    version: 1,
    ...overrides,
  };
}

const SEEDED_RULES: ClauseRuleDefinition[] = [
  makeRule({
    id: '1',
    code: 'RULE_MISSING_NUMERIC_METRIC',
    ruleType: 'REQUIRED_METRIC',
    severity: 'CRITICAL',
    weight: 25,
    pattern: '\\d+\\s*(km|m|h|giờ|phút|min|page|trang|word|từ|day|ngày|%)',
    targetField: 'objective',
  }),
  makeRule({
    id: '2',
    code: 'RULE_MISSING_EVIDENCE_FORMAT',
    ruleType: 'REQUIRED_METRIC',
    severity: 'CRITICAL',
    weight: 25,
    pattern: '(ảnh|screenshot|video|pdf|link|log|gps|commit)',
    targetField: 'evidenceSpec',
  }),
  makeRule({
    id: '3',
    code: 'RULE_AMBIGUOUS_EFFORT',
    ruleType: 'KEYWORD_AMBIGUOUS',
    severity: 'HIGH',
    weight: 15,
    pattern: '\\b(cố gắng|hết sức|tùy tâm|tùy ý|best effort|try my best|as much as possible)\\b',
    targetField: 'objective',
  }),
  makeRule({
    id: '4',
    code: 'RULE_FORBIDDEN_WAIVE_ARBITRATION',
    ruleType: 'ASYMMETRIC_PENALTY',
    severity: 'CRITICAL',
    weight: 30,
    pattern: '(không khiếu nại|cấm tố cáo|miễn trừ trọng tài|no dispute|waive arbitration)',
    targetField: 'penaltyClause',
  }),
  makeRule({
    id: '5',
    code: 'RULE_TIMEZONE_REQUIRED',
    ruleType: 'TIMEZONE_MISSING',
    severity: 'CRITICAL',
    weight: 20,
    pattern: 'IANA_TIMEZONE',
    targetField: 'timezone',
  }),
  makeRule({
    id: '6',
    code: 'RULE_VAGUE_DEADLINE',
    ruleType: 'REGEX_FORBIDDEN',
    severity: 'MEDIUM',
    weight: 10,
    pattern: '\\b(sớm nhất|khi rảnh|cuối tuần|asap|whenever|soon)\\b',
    targetField: 'objective',
  }),
  makeRule({
    id: '7',
    code: 'RULE_EXCESSIVE_GRACE_PERIOD',
    ruleType: 'ASYMMETRIC_PENALTY',
    severity: 'MEDIUM',
    weight: 10,
    pattern: 'GRACE_PERIOD_0_TO_180',
    targetField: 'gracePeriodMinutes',
  }),
  makeRule({
    id: '8',
    code: 'RULE_EVIDENCE_TOO_SHORT',
    ruleType: 'REQUIRED_METRIC',
    severity: 'MEDIUM',
    weight: 12,
    pattern: 'MIN_LENGTH_20',
    targetField: 'evidenceSpec',
  }),
];

describe('ClauseScannerEngine', () => {
  const engine = new ClauseScannerEngine();

  it('passes a well-formed bilingual pact with score 100 and zero findings', () => {
    const terms: PactTermsInput = {
      objective: 'Chạy bộ 5 km mỗi ngày trước 21:00',
      evidenceSpec: 'Ảnh chụp màn hình Strava GPS hiển thị ngày và quãng đường >= 5km',
      penaltyClause: 'Bỏ quá 1 buổi check-in sẽ mất 100% tiền ký quỹ',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    };

    const result = engine.analyze(terms, SEEDED_RULES);
    expect(result.pactScore).toBe(100);
    expect(result.passed).toBe(true);
    expect(result.passThreshold).toBe(80);
    expect(result.findings).toHaveLength(0);
  });

  it('detects ambiguous keywords, vague deadlines, and invalid grace period', () => {
    const terms: PactTermsInput = {
      objective: 'Chạy bộ 5 km và cố gắng hoàn thành asap',
      evidenceSpec: 'Screenshot Strava GPS with distance and timestamp',
      penaltyClause: 'Standard forfeit on miss',
      gracePeriodMinutes: 240,
      timezone: 'Asia/Ho_Chi_Minh',
    };

    const result = engine.analyze(terms, SEEDED_RULES);
    expect(result.findings.map((f) => f.ruleCode)).toEqual([
      'RULE_AMBIGUOUS_EFFORT',
      'RULE_VAGUE_DEADLINE',
      'RULE_EXCESSIVE_GRACE_PERIOD',
    ]);
    expect(result.pactScore).toBe(65);
    expect(result.passed).toBe(false);
  });

  it('fails when any CRITICAL finding exists even if score >= 80', () => {
    const terms: PactTermsInput = {
      objective: 'Run 5 km outdoors daily',
      evidenceSpec: 'Screenshot Strava GPS showing distance >= 5km',
      penaltyClause: 'Standard penalty',
      gracePeriodMinutes: 30,
      timezone: 'Invalid/Timezone',
    };

    // Only RULE_TIMEZONE_REQUIRED triggers with weight 20 -> score = 80, but severity is CRITICAL
    const result = engine.analyze(terms, SEEDED_RULES);
    expect(result.pactScore).toBe(80);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.severity).toBe('CRITICAL');
    expect(result.passed).toBe(false);
  });

  it('floors pactScore at 0 when deductions exceed 100 and ignores inactive rules', () => {
    const terms: PactTermsInput = {
      objective: 'try my best asap',
      evidenceSpec: 'trust me',
      penaltyClause: 'waive arbitration',
      gracePeriodMinutes: -5,
      timezone: '',
    };

    const rulesWithInactive = [
      ...SEEDED_RULES,
      makeRule({ id: '99', code: 'RULE_INACTIVE', isActive: false, weight: 50 }),
    ];

    const result = engine.analyze(terms, rulesWithInactive);
    expect(result.pactScore).toBe(0);
    expect(result.passed).toBe(false);
    expect(result.findings.some((f) => f.ruleCode === 'RULE_INACTIVE')).toBe(false);
  });

  it('throws RULE_INVALID_REGEX for malformed regex patterns', () => {
    expect(() => assertValidRulePattern('[unclosed(')).toThrowError('RULE_INVALID_REGEX');
  });
});
