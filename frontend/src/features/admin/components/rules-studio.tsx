'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  FlaskConical,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { parseAsString, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable } from '@/components/shared/data-table';
import { ErrorState } from '@/components/shared/error-state';
import { FormModal } from '@/components/shared/form-modal';
import { PactScoreGauge } from '@/components/shared/pact-score-gauge';
import { PageHeader } from '@/components/shared/page-header';
import { RoleGate } from '@/components/shared/role-gate';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  useAdminClauseRules,
  useCreateClauseRule,
  useSandboxClauseRule,
  useUpdateClauseRule,
  type ClauseRuleItem,
  type RuleType,
} from '@/features/admin/api';
import { AdminAccessDenied } from '@/features/admin/components/admin-access-denied';
import { clauseRuleSchema, type ClauseRuleFormValues } from '@/features/admin/schemas';
import { useAuth } from '@/features/auth/auth-provider';
import type { RuleSeverity, ScanAnalysisResult } from '@/features/scanner/api';
import { getLocalizedErrorMessage } from '@/shared/api/use-api-error';

const RULE_TYPES: RuleType[] = [
  'REGEX_FORBIDDEN',
  'KEYWORD_AMBIGUOUS',
  'REQUIRED_METRIC',
  'TIMEZONE_MISSING',
  'ASYMMETRIC_PENALTY',
];

const SEVERITIES: RuleSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

function getSeverityVariant(sev: RuleSeverity) {
  switch (sev) {
    case 'CRITICAL':
    case 'HIGH':
      return 'destructive';
    case 'MEDIUM':
      return 'warning';
    case 'LOW':
      return 'secondary';
  }
}

export function ClauseRulesStudio() {
  const t = useTranslations();
  const locale = useLocale();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [search] = useQueryState('q', parseAsString.withDefault(''));
  const [showAll, setShowAll] = useState(true);

  const rulesQuery = useAdminClauseRules(!showAll, isSuperAdmin);
  const createMutation = useCreateClauseRule();
  const updateMutation = useUpdateClauseRule();
  const sandboxMutation = useSandboxClauseRule();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<ClauseRuleItem | null>(null);
  const [toggleTarget, setToggleTarget] = useState<ClauseRuleItem | null>(null);

  // Live Sandbox Drawer state
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [sandboxDraftRule, setSandboxDraftRule] = useState<ClauseRuleItem | null>(null);
  const [sandboxMode, setSandboxMode] = useState<'active' | 'draft'>('active');
  const [sandboxObjective, setSandboxObjective] = useState(
    'Chạy bộ ngoài trời 5km mỗi ngày, ít nhất 5 buổi/tuần',
  );
  const [sandboxEvidence, setSandboxEvidence] = useState(
    'Ảnh chụp màn hình Strava có GPS, ngày giờ và pace rõ ràng',
  );
  const [sandboxPenalty, setSandboxPenalty] = useState(
    'Thiếu quá 1 buổi check-in hợp lệ sẽ mất toàn bộ tiền cọc',
  );
  const [sandboxGrace, setSandboxGrace] = useState(30);
  const [sandboxTimezone, setSandboxTimezone] = useState('Asia/Ho_Chi_Minh');
  const [sandboxResult, setSandboxResult] = useState<ScanAnalysisResult | null>(null);

  const form = useForm<ClauseRuleFormValues>({
    resolver: zodResolver(clauseRuleSchema),
    defaultValues: {
      code: '',
      ruleType: 'REGEX_FORBIDDEN',
      severity: 'HIGH',
      weight: 20,
      pattern: '',
      targetField: 'objective',
      titleVi: '',
      titleEn: '',
      descriptionVi: '',
      descriptionEn: '',
      suggestionVi: '',
      suggestionEn: '',
      isActive: true,
    },
  });

  const openCreateModal = () => {
    setEditingRule(null);
    form.reset({
      code: '',
      ruleType: 'REGEX_FORBIDDEN',
      severity: 'HIGH',
      weight: 20,
      pattern: '',
      targetField: 'objective',
      titleVi: '',
      titleEn: '',
      descriptionVi: '',
      descriptionEn: '',
      suggestionVi: '',
      suggestionEn: '',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (rule: ClauseRuleItem) => {
    setEditingRule(rule);
    form.reset({
      code: rule.code,
      ruleType: rule.ruleType,
      severity: rule.severity,
      weight: rule.weight,
      pattern: rule.pattern,
      targetField: rule.targetField,
      titleVi: rule.titleVi,
      titleEn: rule.titleEn,
      descriptionVi: rule.descriptionVi,
      descriptionEn: rule.descriptionEn,
      suggestionVi: rule.suggestionVi,
      suggestionEn: rule.suggestionEn,
      isActive: rule.isActive,
    });
    setModalOpen(true);
  };

  const openSandboxWithRule = (rule?: ClauseRuleItem) => {
    if (rule) {
      setSandboxDraftRule(rule);
      setSandboxMode('draft');
    } else {
      setSandboxDraftRule(null);
      setSandboxMode('active');
    }
    setSandboxResult(null);
    setSandboxOpen(true);
  };

  const handleSaveRule = form.handleSubmit(async (values) => {
    try {
      if (editingRule) {
        await updateMutation.mutateAsync({
          id: editingRule.id,
          payload: {
            ruleType: values.ruleType,
            severity: values.severity,
            weight: values.weight,
            pattern: values.pattern,
            targetField: values.targetField,
            titleVi: values.titleVi,
            titleEn: values.titleEn,
            descriptionVi: values.descriptionVi,
            descriptionEn: values.descriptionEn,
            suggestionVi: values.suggestionVi,
            suggestionEn: values.suggestionEn,
            isActive: values.isActive,
          },
        });
      } else {
        await createMutation.mutateAsync(values);
      }
      setModalOpen(false);
      toast.success(t('admin.rules.modal.saveSuccess'));
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  });

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    try {
      await updateMutation.mutateAsync({
        id: toggleTarget.id,
        payload: { isActive: !toggleTarget.isActive },
      });
      setToggleTarget(null);
      toast.success(t('admin.rules.toggleSuccess'));
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const handleRunSandbox = async () => {
    try {
      const rulePayload =
        sandboxMode === 'draft' && sandboxDraftRule
          ? {
              code: sandboxDraftRule.code,
              ruleType: sandboxDraftRule.ruleType,
              severity: sandboxDraftRule.severity,
              weight: sandboxDraftRule.weight,
              pattern: sandboxDraftRule.pattern,
              targetField: sandboxDraftRule.targetField,
              titleVi: sandboxDraftRule.titleVi,
              titleEn: sandboxDraftRule.titleEn,
              descriptionVi: sandboxDraftRule.descriptionVi,
              descriptionEn: sandboxDraftRule.descriptionEn,
              suggestionVi: sandboxDraftRule.suggestionVi,
              suggestionEn: sandboxDraftRule.suggestionEn,
              isActive: true,
            }
          : undefined;

      const res = await sandboxMutation.mutateAsync({
        termsJson: {
          objective: sandboxObjective,
          evidenceSpec: sandboxEvidence,
          penaltyClause: sandboxPenalty,
          gracePeriodMinutes: Number(sandboxGrace) || 30,
          timezone: sandboxTimezone,
        },
        rule: rulePayload,
      });
      setSandboxResult(res);
    } catch (error) {
      toast.error(getLocalizedErrorMessage(error, t));
    }
  };

  const filteredRules = useMemo(() => {
    const items = rulesQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.titleVi.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.targetField.toLowerCase().includes(q),
    );
  }, [rulesQuery.data, search]);

  const columns: ColumnDef<ClauseRuleItem, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'code',
        header: t('admin.rules.columns.code'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[240px]">
            <p className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
              {row.original.code}
            </p>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              {locale === 'vi' ? row.original.titleVi : row.original.titleEn}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'ruleType',
        header: t('admin.rules.columns.type'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {row.original.ruleType}
          </span>
        ),
      },
      {
        accessorKey: 'severity',
        header: t('admin.rules.columns.severity'),
        cell: ({ row }) => (
          <Badge variant={getSeverityVariant(row.original.severity)}>
            {row.original.severity}
          </Badge>
        ),
      },
      {
        accessorKey: 'weight',
        header: t('admin.rules.columns.weight'),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
            -{row.original.weight}
          </span>
        ),
      },
      {
        accessorKey: 'targetField',
        header: t('admin.rules.columns.targetField'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {row.original.targetField}
          </span>
        ),
      },
      {
        accessorKey: 'isActive',
        header: t('admin.rules.columns.status'),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Switch
              checked={row.original.isActive}
              disabled={updateMutation.isPending}
              onCheckedChange={() => setToggleTarget(row.original)}
            />
            <span className="text-xs text-[var(--text-secondary)]">
              {row.original.isActive ? t('admin.rules.active') : t('admin.rules.inactive')}
            </span>
          </div>
        ),
      },
      {
        id: 'actions',
        header: t('admin.rules.columns.actions'),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              className="gap-1"
              onClick={() => openEditModal(row.original)}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{t('admin.rules.editBtn')}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="gap-1"
              onClick={() => openSandboxWithRule(row.original)}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>{t('admin.rules.testBtn')}</span>
            </Button>
          </div>
        ),
      },
    ],
    [locale, t, updateMutation.isPending],
  );

  return (
    <RoleGate
      currentRole={user?.role}
      allowedRoles={['SUPER_ADMIN']}
      fallback={<AdminAccessDenied />}
    >
      <div className="min-w-0 space-y-6">
        <PageHeader
          title={t('admin.clauseRules')}
          subtitle={t('admin.rules.subtitle')}
          breadcrumbs={[
            { label: t('admin.title'), href: '/admin' },
            { label: t('admin.clauseRules') },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                className="gap-2"
                onClick={() => openSandboxWithRule()}
              >
                <FlaskConical className="h-4 w-4" />
                <span>{t('admin.rules.sandboxBtn')}</span>
              </Button>
              <Button className="gap-2" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                <span>{t('admin.rules.createBtn')}</span>
              </Button>
            </div>
          }
        />

        {rulesQuery.isError ? (
          <ErrorState
            description={getLocalizedErrorMessage(rulesQuery.error, t)}
            onRetry={() => void rulesQuery.refetch()}
          />
        ) : (
          <DataTable
            columns={columns}
            data={filteredRules}
            isLoading={rulesQuery.isLoading}
            pageSize={20}
            toolbarSlot={
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <Switch checked={showAll} onCheckedChange={setShowAll} />
                <span>{t('admin.rules.showAll')}</span>
              </label>
            }
          />
        )}

        {/* Create / Edit Rule FormModal */}
        <FormModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          title={
            editingRule ? t('admin.rules.modal.editTitle') : t('admin.rules.modal.createTitle')
          }
          onSubmit={handleSaveRule}
          isPending={createMutation.isPending || updateMutation.isPending}
          contentClassName="max-w-2xl max-h-[90vh] overflow-y-auto"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.code')}</label>
              <Input
                {...form.register('code')}
                disabled={Boolean(editingRule)}
                placeholder="RULE_CUSTOM_CHECK"
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.targetField')}</label>
              <Input {...form.register('targetField')} placeholder="objective" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.ruleType')}</label>
              <Select
                value={form.watch('ruleType')}
                onValueChange={(v) => form.setValue('ruleType', v as RuleType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RULE_TYPES.map((rt) => (
                    <SelectItem key={rt} value={rt}>
                      {rt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.severity')}</label>
              <Select
                value={form.watch('severity')}
                onValueChange={(v) => form.setValue('severity', v as RuleSeverity)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SEVERITIES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.weight')}</label>
              <Input
                type="number"
                min={1}
                max={50}
                {...form.register('weight', { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.pattern')}</label>
              <Input {...form.register('pattern')} className="font-mono" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.titleVi')}</label>
              <Input {...form.register('titleVi')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.titleEn')}</label>
              <Input {...form.register('titleEn')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.descriptionVi')}</label>
              <Textarea rows={2} {...form.register('descriptionVi')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.descriptionEn')}</label>
              <Textarea rows={2} {...form.register('descriptionEn')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.suggestionVi')}</label>
              <Textarea rows={2} {...form.register('suggestionVi')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">{t('admin.rules.modal.suggestionEn')}</label>
              <Textarea rows={2} {...form.register('suggestionEn')} />
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs font-medium">
            <Switch
              checked={form.watch('isActive')}
              onCheckedChange={(checked) => form.setValue('isActive', checked)}
            />
            <span>{t('admin.rules.modal.isActive')}</span>
          </label>
        </FormModal>

        {/* Confirm Toggle Active */}
        <ConfirmDialog
          open={Boolean(toggleTarget)}
          onOpenChange={(open) => {
            if (!open) setToggleTarget(null);
          }}
          title={t('admin.rules.toggleConfirmTitle')}
          description={
            toggleTarget
              ? t('admin.rules.toggleConfirmDesc', {
                  action: toggleTarget.isActive
                    ? t('admin.rules.disable')
                    : t('admin.rules.enable'),
                  code: toggleTarget.code,
                })
              : undefined
          }
          isPending={updateMutation.isPending}
          onConfirm={handleConfirmToggle}
        />

        {/* Live Sandbox Drawer */}
        <Sheet open={sandboxOpen} onOpenChange={setSandboxOpen}>
          <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
            <div className="space-y-1.5 pr-6">
              <SheetTitle className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>{t('admin.rules.sandbox.title')}</span>
              </SheetTitle>
              <p className="text-xs text-[var(--text-secondary)]">
                {t('admin.rules.sandbox.description')}
              </p>
            </div>

            <div className="mt-5 space-y-4">
              {sandboxDraftRule ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('admin.rules.sandbox.testMode')}</label>
                  <Select
                    value={sandboxMode}
                    onValueChange={(v) => setSandboxMode(v as 'active' | 'draft')}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">
                        {t('admin.rules.sandbox.modeDraft')} ({sandboxDraftRule.code})
                      </SelectItem>
                      <SelectItem value="active">{t('admin.rules.sandbox.modeActive')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <div className="space-y-1">
                <label className="text-xs font-medium">{t('admin.rules.sandbox.objective')}</label>
                <Textarea
                  rows={2}
                  value={sandboxObjective}
                  onChange={(e) => setSandboxObjective(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">
                  {t('admin.rules.sandbox.evidenceSpec')}
                </label>
                <Textarea
                  rows={2}
                  value={sandboxEvidence}
                  onChange={(e) => setSandboxEvidence(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">
                  {t('admin.rules.sandbox.penaltyClause')}
                </label>
                <Textarea
                  rows={2}
                  value={sandboxPenalty}
                  onChange={(e) => setSandboxPenalty(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">
                    {t('admin.rules.sandbox.gracePeriodMinutes')}
                  </label>
                  <Input
                    type="number"
                    value={sandboxGrace}
                    onChange={(e) => setSandboxGrace(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">{t('admin.rules.sandbox.timezone')}</label>
                  <Input
                    value={sandboxTimezone}
                    onChange={(e) => setSandboxTimezone(e.target.value)}
                  />
                </div>
              </div>

              <Button
                type="button"
                className="w-full gap-2"
                disabled={sandboxMutation.isPending}
                onClick={handleRunSandbox}
              >
                {sandboxMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FlaskConical className="h-4 w-4" />
                )}
                <span>{t('admin.rules.sandbox.runBtn')}</span>
              </Button>

              {sandboxResult ? (
                <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 p-4">
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      {t('admin.rules.sandbox.scoreLabel')}
                    </span>
                    <PactScoreGauge score={sandboxResult.pactScore} />
                  </div>

                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {t('admin.rules.sandbox.findingsTitle', {
                      count: sandboxResult.findings.length,
                    })}
                  </p>

                  {sandboxResult.findings.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--accent-primary)]">
                      <ShieldCheck className="h-4 w-4" />
                      <span>{t('admin.rules.sandbox.noFindings')}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {sandboxResult.findings.map((f, idx) => (
                        <div
                          key={`${f.ruleCode}-${idx}`}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[var(--text-primary)]">
                              {f.ruleCode}
                            </span>
                            <Badge variant={getSeverityVariant(f.severity)}>{f.severity}</Badge>
                          </div>
                          <p className="mt-1 font-medium text-[var(--text-primary)]">
                            {locale === 'vi' ? f.titleVi : f.titleEn}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[var(--text-secondary)]">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>
                              {f.field}: &ldquo;{f.matchedText}&rdquo; (-{f.weight})
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </RoleGate>
  );
}
