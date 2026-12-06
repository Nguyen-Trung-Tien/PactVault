import { DomainError } from '../../../common/exceptions/domain.error';

export type RuleType =
  | 'REGEX_FORBIDDEN'
  | 'KEYWORD_AMBIGUOUS'
  | 'REQUIRED_METRIC'
  | 'TIMEZONE_MISSING'
  | 'ASYMMETRIC_PENALTY';

export type RuleSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ClauseRuleDefinition {
  id: string;
  code: string;
  ruleType: RuleType;
  severity: RuleSeverity;
  weight: number;
  pattern: string;
  targetField: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  suggestionVi: string;
  suggestionEn: string;
  isActive: boolean;
  version: number;
}

export interface PactTermsInput {
  objective?: string;
  evidenceSpec?: string;
  verificationMethod?: string;
  penaltyClause?: string;
  gracePeriodMinutes?: number;
  timezone?: string;
  [key: string]: unknown;
}

export interface ScanFinding {
  ruleCode: string;
  severity: RuleSeverity;
  weight: number;
  field: string;
  startOffset: number;
  endOffset: number;
  matchedText: string;
  titleVi: string;
  titleEn: string;
  messageKey: string;
  suggestedFix: {
    vi: string;
    en: string;
  };
}

export interface ScanAnalysisResult {
  pactScore: number;
  passed: boolean;
  passThreshold: number;
  findings: ScanFinding[];
}

const PASS_THRESHOLD = 80;
const MIN_LENGTH_PREFIX = 'MIN_LENGTH_';
const SENTINEL_PATTERNS = new Set(['IANA_TIMEZONE', 'GRACE_PERIOD_0_TO_180']);

export function isValidRulePattern(pattern: string): boolean {
  if (SENTINEL_PATTERNS.has(pattern)) {
    return true;
  }
  if (pattern.startsWith(MIN_LENGTH_PREFIX)) {
    const len = Number(pattern.slice(MIN_LENGTH_PREFIX.length));
    return Number.isInteger(len) && len > 0;
  }
  try {
    new RegExp(pattern, 'iu');
    return true;
  } catch {
    return false;
  }
}

export function assertValidRulePattern(pattern: string): void {
  if (!isValidRulePattern(pattern)) {
    throw new DomainError('RULE_INVALID_REGEX', 400, { pattern });
  }
}

export class ClauseScannerEngine {
  public analyze(terms: PactTermsInput, rules: ClauseRuleDefinition[]): ScanAnalysisResult {
    const activeRules = rules.filter((r) => r.isActive);
    const findings: ScanFinding[] = [];

    for (const rule of activeRules) {
      const finding = this.evaluateRule(rule, terms);
      if (finding) {
        findings.push(finding);
      }
    }

    const totalDeduction = findings.reduce((sum, f) => sum + f.weight, 0);
    const pactScore = Math.max(0, 100 - totalDeduction);
    const hasCritical = findings.some((f) => f.severity === 'CRITICAL');
    const passed = pactScore >= PASS_THRESHOLD && !hasCritical;

    return {
      pactScore,
      passed,
      passThreshold: PASS_THRESHOLD,
      findings,
    };
  }

  private evaluateRule(rule: ClauseRuleDefinition, terms: PactTermsInput): ScanFinding | null {
    const rawValue = terms[rule.targetField];

    if (rule.ruleType === 'TIMEZONE_MISSING' || rule.pattern === 'IANA_TIMEZONE') {
      const tz = typeof rawValue === 'string' ? rawValue.trim() : '';
      if (!tz || !this.isSupportedTimezone(tz)) {
        return this.buildFinding(rule, 0, tz.length, tz);
      }
      return null;
    }

    if (rule.pattern === 'GRACE_PERIOD_0_TO_180') {
      const grace = typeof rawValue === 'number' ? rawValue : Number(rawValue);
      if (!Number.isFinite(grace) || grace < 0 || grace > 180) {
        const text =
          typeof rawValue === 'number' || typeof rawValue === 'string' ? String(rawValue) : '';
        return this.buildFinding(rule, 0, text.length, text);
      }
      return null;
    }

    const text = typeof rawValue === 'string' ? rawValue : '';

    if (rule.pattern.startsWith(MIN_LENGTH_PREFIX)) {
      const minLen = Number(rule.pattern.slice(MIN_LENGTH_PREFIX.length));
      if (Number.isInteger(minLen) && text.trim().length < minLen) {
        return this.buildFinding(rule, 0, text.length, text);
      }
      return null;
    }

    let regex: RegExp;
    try {
      regex = new RegExp(rule.pattern, 'iu');
    } catch {
      throw new DomainError('RULE_INVALID_REGEX', 400, {
        ruleCode: rule.code,
        pattern: rule.pattern,
      });
    }

    const match = regex.exec(text);

    if (rule.ruleType === 'REQUIRED_METRIC') {
      if (!match) {
        return this.buildFinding(rule, 0, text.length, text);
      }
      return null;
    }

    // REGEX_FORBIDDEN, KEYWORD_AMBIGUOUS, ASYMMETRIC_PENALTY
    if (match) {
      const matchedText = match[0] ?? '';
      const startOffset = match.index ?? 0;
      const endOffset = startOffset + matchedText.length;
      return this.buildFinding(rule, startOffset, endOffset, matchedText);
    }

    return null;
  }

  private buildFinding(
    rule: ClauseRuleDefinition,
    startOffset: number,
    endOffset: number,
    matchedText: string,
  ): ScanFinding {
    return {
      ruleCode: rule.code,
      severity: rule.severity,
      weight: rule.weight,
      field: rule.targetField,
      startOffset,
      endOffset,
      matchedText,
      titleVi: rule.titleVi,
      titleEn: rule.titleEn,
      messageKey: `rules.${rule.code}`,
      suggestedFix: {
        vi: rule.suggestionVi,
        en: rule.suggestionEn,
      },
    };
  }

  private isSupportedTimezone(tz: string): boolean {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }
}
