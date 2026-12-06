import 'dotenv/config';
import argon2 from 'argon2';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const SYSTEM_ACCOUNTS = [
  'SYSTEM_FAUCET_POOL',
  'SYSTEM_ESCROW_HOLD',
  'SYSTEM_FORFEIT_POOL',
  'SYSTEM_ROUNDING_POOL',
] as const;

const SEED_USERS = [
  {
    email: 'user@pactvault.local',
    fullName: 'Nguyen Minh User',
    role: 'USER' as const,
    initialBalanceVnd: 10_000_000,
  },
  {
    email: 'arbitrator@pactvault.local',
    fullName: 'Tran Bao Arbitrator',
    role: 'ARBITRATOR' as const,
    initialBalanceVnd: 5_000_000,
  },
  {
    email: 'admin@pactvault.local',
    fullName: 'Le Hoang Super Admin',
    role: 'SUPER_ADMIN' as const,
    initialBalanceVnd: 5_000_000,
  },
];

const SEED_CLAUSE_RULES: Array<typeof schema.clauseRules.$inferInsert> = [
  {
    code: 'RULE_MISSING_NUMERIC_METRIC',
    ruleType: 'REQUIRED_METRIC',
    severity: 'CRITICAL',
    weight: 25,
    pattern: '\\d+\\s*(km|m|h|giờ|phút|min|page|trang|word|từ|day|ngày|%)',
    targetField: 'objective',
    titleVi: 'Thiếu chỉ số định lượng trong mục tiêu',
    titleEn: 'Missing quantifiable metric in objective',
    descriptionVi: 'Mục tiêu cam kết phải chứa con số và đơn vị đo lường cụ thể để có thể kiểm chứng.',
    descriptionEn: 'Pact objective must include a concrete number and measurable unit.',
    suggestionVi: 'Thêm số lượng và đơn vị rõ ràng, ví dụ: "Chạy bộ 5 km mỗi ngày".',
    suggestionEn: 'Add a concrete number and unit, e.g., "Run 5 km per day".',
  },
  {
    code: 'RULE_MISSING_EVIDENCE_FORMAT',
    ruleType: 'REQUIRED_METRIC',
    severity: 'CRITICAL',
    weight: 25,
    pattern: '(ảnh|screenshot|video|pdf|link|log|gps|commit)',
    targetField: 'evidenceSpec',
    titleVi: 'Thiếu định dạng bằng chứng cụ thể',
    titleEn: 'Missing concrete evidence format',
    descriptionVi: 'Đặc tả bằng chứng phải nêu rõ loại tệp hoặc dữ liệu kiểm chứng.',
    descriptionEn: 'Evidence specification must state a concrete proof format.',
    suggestionVi: 'Chỉ rõ bằng chứng như: "Ảnh chụp màn hình Strava có GPS và ngày giờ".',
    suggestionEn: 'Specify proof format such as: "Strava GPS screenshot with date and distance".',
  },
  {
    code: 'RULE_AMBIGUOUS_EFFORT',
    ruleType: 'KEYWORD_AMBIGUOUS',
    severity: 'HIGH',
    weight: 15,
    pattern: '\\b(cố gắng|hết sức|tùy tâm|tùy ý|best effort|try my best|as much as possible)\\b',
    targetField: 'objective',
    titleVi: 'Ngôn từ nỗ lực mơ hồ không thể đo lường',
    titleEn: 'Ambiguous effort phrasing',
    descriptionVi: 'Các cụm từ như "cố gắng", "tùy tâm", "best effort" không thể dùng để phân xử.',
    descriptionEn: 'Phrases like "best effort" or "try my best" cannot be objectively arbitrated.',
    suggestionVi: 'Thay thế bằng ngưỡng hoàn thành tối thiểu có thể đếm được.',
    suggestionEn: 'Replace with a measurable minimum completion threshold.',
  },
  {
    code: 'RULE_AMBIGUOUS_QUALITY',
    ruleType: 'KEYWORD_AMBIGUOUS',
    severity: 'HIGH',
    weight: 15,
    pattern: '\\b(đẹp|tốt|chuẩn|hợp lý|good enough|reasonable|decent|clean)\\b',
    targetField: 'objective',
    titleVi: 'Tiêu chí chất lượng mang tính chủ quan',
    titleEn: 'Subjective quality criteria',
    descriptionVi: 'Từ ngữ cảm tính như "đẹp", "hợp lý", "good enough" dễ gây tranh chấp.',
    descriptionEn: 'Subjective adjectives like "reasonable" or "good enough" cause disputes.',
    suggestionVi: 'Định nghĩa tiêu chí nghiệm thu bằng danh sách kiểm tra hoặc chỉ số cụ thể.',
    suggestionEn: 'Define acceptance criteria using an objective checklist or metric.',
  },
  {
    code: 'RULE_FORBIDDEN_WAIVE_ARBITRATION',
    ruleType: 'ASYMMETRIC_PENALTY',
    severity: 'CRITICAL',
    weight: 30,
    pattern: '(không khiếu nại|cấm tố cáo|miễn trừ trọng tài|no dispute|waive arbitration)',
    targetField: 'penaltyClause',
    titleVi: 'Điều khoản tước quyền khiếu nại hoặc trọng tài',
    titleEn: 'Clause waives dispute or arbitration rights',
    descriptionVi: 'Mọi cam kết trên PactVault đều phải cho phép quy trình tranh chấp và trọng tài.',
    descriptionEn: 'All PactVault pacts must preserve participant dispute and arbitration rights.',
    suggestionVi: 'Xóa nội dung cấm khiếu nại và áp dụng quy trình trọng tài chuẩn của hệ thống.',
    suggestionEn: 'Remove any arbitration waiver and rely on standard platform arbitration.',
  },
  {
    code: 'RULE_FORBIDDEN_NO_REFUND_ON_PASS',
    ruleType: 'ASYMMETRIC_PENALTY',
    severity: 'CRITICAL',
    weight: 30,
    pattern: '(hoàn thành vẫn mất|no refund even if completed|forfeit regardless)',
    targetField: 'penaltyClause',
    titleVi: 'Điều khoản phạt bất đối xứng dù đã hoàn thành',
    titleEn: 'Asymmetric penalty forfeiting completed participants',
    descriptionVi: 'Không được phép tịch thu tiền ký quỹ của người đã hoàn thành đúng cam kết.',
    descriptionEn: 'Clauses cannot forfeit stake when the participant fulfills all obligations.',
    suggestionVi: 'Quy định rõ hoàn trả 100% tiền ký quỹ khi hoàn thành đủ check-in.',
    suggestionEn: 'State that 100% of stake is refunded upon meeting all check-in requirements.',
  },
  {
    code: 'RULE_TIMEZONE_REQUIRED',
    ruleType: 'TIMEZONE_MISSING',
    severity: 'CRITICAL',
    weight: 20,
    pattern: 'IANA_TIMEZONE',
    targetField: 'timezone',
    titleVi: 'Thiếu múi giờ IANA hợp lệ',
    titleEn: 'Valid IANA timezone required',
    descriptionVi: 'Cam kết phải chỉ định múi giờ IANA chuẩn (ví dụ: Asia/Ho_Chi_Minh).',
    descriptionEn: 'Pact must specify a valid IANA timezone (e.g., Asia/Ho_Chi_Minh).',
    suggestionVi: 'Chọn múi giờ chuẩn IANA như Asia/Ho_Chi_Minh.',
    suggestionEn: 'Set a valid IANA timezone such as Asia/Ho_Chi_Minh.',
  },
  {
    code: 'RULE_VAGUE_DEADLINE',
    ruleType: 'REGEX_FORBIDDEN',
    severity: 'MEDIUM',
    weight: 10,
    pattern: '\\b(sớm nhất|khi rảnh|cuối tuần|asap|whenever|soon)\\b',
    targetField: 'objective',
    titleVi: 'Mốc thời gian không xác định',
    titleEn: 'Vague deadline wording',
    descriptionVi: 'Các từ như "sớm nhất", "asap", "khi rảnh" không xác định được hạn chót.',
    descriptionEn: 'Terms such as "asap" or "whenever" do not establish a verifiable deadline.',
    suggestionVi: 'Nêu rõ giờ hoặc chu kỳ cụ thể trước khi hết hạn check-in.',
    suggestionEn: 'Specify an exact cutoff hour or cadence for check-ins.',
  },
  {
    code: 'RULE_EXCESSIVE_GRACE_PERIOD',
    ruleType: 'ASYMMETRIC_PENALTY',
    severity: 'MEDIUM',
    weight: 10,
    pattern: 'GRACE_PERIOD_0_TO_180',
    targetField: 'gracePeriodMinutes',
    titleVi: 'Thời gian ân hạn vượt giới hạn cho phép',
    titleEn: 'Grace period outside allowed 0-180 minutes range',
    descriptionVi: 'Thời gian ân hạn phải nằm trong khoảng từ 0 đến 180 phút.',
    descriptionEn: 'Grace period must be between 0 and 180 minutes.',
    suggestionVi: 'Đặt gracePeriodMinutes trong khoảng 0 đến 180 phút (khuyến nghị 30 phút).',
    suggestionEn: 'Set gracePeriodMinutes between 0 and 180 minutes (recommended: 30).',
  },
  {
    code: 'RULE_EVIDENCE_TOO_SHORT',
    ruleType: 'REQUIRED_METRIC',
    severity: 'MEDIUM',
    weight: 12,
    pattern: 'MIN_LENGTH_20',
    targetField: 'evidenceSpec',
    titleVi: 'Mô tả bằng chứng quá ngắn',
    titleEn: 'Evidence specification is too short',
    descriptionVi: 'Đặc tả bằng chứng cần ít nhất 20 ký tự để mô tả đầy đủ tiêu chí xác minh.',
    descriptionEn: 'Evidence specification must be at least 20 characters to be verifiable.',
    suggestionVi: 'Bổ sung chi tiết trường thông tin bắt buộc có trong bằng chứng.',
    suggestionEn: 'Add required fields or timestamps that must appear in the submitted proof.',
  },
  {
    code: 'RULE_OBJECTIVE_TOO_SHORT',
    ruleType: 'REQUIRED_METRIC',
    severity: 'HIGH',
    weight: 15,
    pattern: 'MIN_LENGTH_15',
    targetField: 'objective',
    titleVi: 'Mục tiêu cam kết quá ngắn',
    titleEn: 'Objective description is too short',
    descriptionVi: 'Mục tiêu cần tối thiểu 15 ký tự để diễn đạt rõ hành động và kết quả.',
    descriptionEn: 'Objective must be at least 15 characters to clearly state the commitment.',
    suggestionVi: 'Mô tả rõ hành động, tần suất và khối lượng công việc cần đạt.',
    suggestionEn: 'Describe the specific action, frequency, and target volume.',
  },
  {
    code: 'RULE_SELF_ATTESTATION_ONLY',
    ruleType: 'KEYWORD_AMBIGUOUS',
    severity: 'HIGH',
    weight: 15,
    pattern: '\\b(tự xác nhận|lời hứa|tin tưởng|self report|trust me|honor system)\\b',
    targetField: 'evidenceSpec',
    titleVi: 'Chỉ dựa vào tự xác nhận không có bằng chứng',
    titleEn: 'Relies purely on self-attestation',
    descriptionVi: 'Hệ thống không chấp nhận hình thức tự hứa hoặc tin tưởng mà thiếu dữ liệu đính kèm.',
    descriptionEn: 'Self-attestation or honor-system claims cannot be audited in disputes.',
    suggestionVi: 'Yêu cầu ảnh chụp, liên kết commit hoặc nhật ký có dấu thời gian.',
    suggestionEn: 'Require timestamped screenshots, commit links, or exported activity logs.',
  },
];

const SEED_TEMPLATES: Array<typeof schema.pactTemplates.$inferInsert> = [
  {
    slug: 'daily-5km-running-challenge',
    category: 'FITNESS',
    titleVi: 'Thử thách chạy bộ 5km mỗi ngày',
    titleEn: 'Daily 5km Running Challenge',
    descriptionVi: 'Duy trì thói quen chạy bộ tối thiểu 5km/ngày với bằng chứng GPS từ Strava.',
    descriptionEn: 'Build a daily 5km outdoor running habit verified via Strava GPS screenshots.',
    defaultTermsJson: {
      objective: 'Run at least 5 km outdoors every 24 hours without skipping more than 1 check-in',
      evidenceSpec: 'Upload a Strava GPS screenshot showing date, distance >= 5.0 km, and elapsed time',
      verificationMethod: 'PEER_AND_EXIF_CHECK',
      penaltyClause: 'Missing more than 1 check-in forfeits 100% of stake; full completion refunds 100%',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    },
    recommendedStakeVnd: 500_000,
    defaultFrequencyHours: 24,
  },
  {
    slug: 'deep-work-study-sprint',
    category: 'LEARNING',
    titleVi: 'Cam kết học tập chuyên sâu 2 giờ/ngày',
    titleEn: '2-Hour Daily Deep Study Sprint',
    descriptionVi: 'Hoàn thành 2 giờ học tập tập trung mỗi ngày kèm nhật ký tóm tắt kiến thức.',
    descriptionEn: 'Complete 2 hours of focused study daily with timestamped notes or commit logs.',
    defaultTermsJson: {
      objective: 'Complete at least 120 min of focused study every 24 hours',
      evidenceSpec: 'Upload a timestamped PDF summary or GitHub commit log screenshot with study notes',
      verificationMethod: 'PEER_AND_EXIF_CHECK',
      penaltyClause: 'Fulfilling all check-ins refunds 100% of stake; failing forfeits to completers',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    },
    recommendedStakeVnd: 300_000,
    defaultFrequencyHours: 24,
  },
  {
    slug: 'freelance-milestone-delivery',
    category: 'FREELANCE',
    titleVi: 'Bàn giao cột mốc dự án Freelance đúng hạn',
    titleEn: 'Freelance Milestone Delivery Pact',
    descriptionVi: 'Cam kết bàn giao pull request hoặc bản dựng kiểm thử đúng chu kỳ 72 giờ.',
    descriptionEn: 'Deliver verifiable pull requests or staging builds on a 72-hour milestone cadence.',
    defaultTermsJson: {
      objective: 'Deliver 1 verified feature module every 72 hours with passing unit tests',
      evidenceSpec: 'Submit GitHub PR link and screenshot of passing CI test log in PNG or PDF format',
      verificationMethod: 'PEER_AND_EXIF_CHECK',
      penaltyClause: 'On-time delivery refunds 100% stake; missed milestone forfeits stake after arbitration',
      gracePeriodMinutes: 60,
      timezone: 'Asia/Ho_Chi_Minh',
    },
    recommendedStakeVnd: 2_000_000,
    defaultFrequencyHours: 72,
  },
  {
    slug: 'reading-30-pages-habit',
    category: 'HABIT',
    titleVi: 'Thói quen đọc 30 trang sách mỗi ngày',
    titleEn: '30-Page Daily Reading Habit',
    descriptionVi: 'Đọc tối thiểu 30 trang sách chuyên môn hoặc kỹ năng mỗi ngày trong 14 ngày.',
    descriptionEn: 'Read at least 30 pages daily with photo proof of reading notes.',
    defaultTermsJson: {
      objective: 'Read at least 30 pages of non-fiction every 24 hours',
      evidenceSpec: 'Upload a clear photo or screenshot of handwritten reading notes with page numbers',
      verificationMethod: 'PEER_AND_EXIF_CHECK',
      penaltyClause: 'Completing the reading schedule refunds 100% stake; missing forfeits stake',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    },
    recommendedStakeVnd: 200_000,
    defaultFrequencyHours: 24,
  },
];

async function runSeed(): Promise<void> {
  const databaseUrl = process.env['DATABASE_URL'];
  const seedPassword = process.env['SEED_DEFAULT_PASSWORD'];

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run db:seed');
  }
  if (!seedPassword || seedPassword.length < 8) {
    throw new Error('SEED_DEFAULT_PASSWORD (min 8 chars) is required in .env to run db:seed');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });

  try {
    // 1. Seed System Ledger Accounts (idempotent)
    for (const accountType of SYSTEM_ACCOUNTS) {
      await db
        .insert(schema.ledgerAccounts)
        .values({
          userId: null,
          accountType,
          balanceVnd: 0,
        })
        .onConflictDoNothing();
    }

    const passwordHash = await argon2.hash(seedPassword, { type: argon2.argon2id });

    // 2. Seed Users, User Ledger Accounts & Initial Double-Entry Faucet Top-Up
    for (const u of SEED_USERS) {
      await db
        .insert(schema.users)
        .values({
          email: u.email,
          passwordHash,
          fullName: u.fullName,
          role: u.role,
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi',
        })
        .onConflictDoNothing({ target: schema.users.email });

      const [userRow] = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, u.email))
        .limit(1);

      if (!userRow) {
        throw new Error(`Failed to resolve seeded user: ${u.email}`);
      }

      for (const accType of ['USER_AVAILABLE', 'USER_ESCROW', 'USER_DISPUTE_HOLD'] as const) {
        await db
          .insert(schema.ledgerAccounts)
          .values({
            userId: userRow.id,
            accountType: accType,
            balanceVnd: 0,
          })
          .onConflictDoNothing();
      }

      const idempotencyKey = `seed-faucet-topup-${u.email}`;
      const [existingTx] = await db
        .select()
        .from(schema.ledgerTransactions)
        .where(eq(schema.ledgerTransactions.idempotencyKey, idempotencyKey))
        .limit(1);

      if (!existingTx) {
        await db.transaction(async (tx) => {
          const [faucetAcc] = await tx
            .select()
            .from(schema.ledgerAccounts)
            .where(
              and(
                isNull(schema.ledgerAccounts.userId),
                eq(schema.ledgerAccounts.accountType, 'SYSTEM_FAUCET_POOL'),
              ),
            )
            .limit(1);

          const [userAvailableAcc] = await tx
            .select()
            .from(schema.ledgerAccounts)
            .where(
              and(
                eq(schema.ledgerAccounts.userId, userRow.id),
                eq(schema.ledgerAccounts.accountType, 'USER_AVAILABLE'),
              ),
            )
            .limit(1);

          if (!faucetAcc || !userAvailableAcc) {
            throw new Error('Required ledger accounts missing during seed');
          }

          // Deadlock-free ascending ID lock
          const accountIds = [faucetAcc.id, userAvailableAcc.id].sort();
          const lockedRows = await tx
            .select()
            .from(schema.ledgerAccounts)
            .where(inArray(schema.ledgerAccounts.id, accountIds))
            .orderBy(asc(schema.ledgerAccounts.id))
            .for('update');

          const lockedFaucet = lockedRows.find((r) => r.id === faucetAcc.id);
          const lockedUserAvailable = lockedRows.find((r) => r.id === userAvailableAcc.id);
          if (!lockedFaucet || !lockedUserAvailable) {
            throw new Error('Failed to lock ledger accounts during seed');
          }

          const newFaucetBalance = lockedFaucet.balanceVnd - u.initialBalanceVnd;
          const newUserBalance = lockedUserAvailable.balanceVnd + u.initialBalanceVnd;

          const [txRow] = await tx
            .insert(schema.ledgerTransactions)
            .values({
              idempotencyKey,
              txType: 'FAUCET_TOPUP',
              status: 'POSTED',
              referenceType: 'SEED_USER',
              referenceId: userRow.id,
              metadata: { source: 'db:seed' },
            })
            .returning();

          if (!txRow) {
            throw new Error('Failed to insert seed ledger transaction');
          }

          await tx.insert(schema.ledgerEntries).values([
            {
              transactionId: txRow.id,
              accountId: lockedFaucet.id,
              direction: 'DEBIT',
              amountVnd: u.initialBalanceVnd,
              balanceAfterVnd: newFaucetBalance,
            },
            {
              transactionId: txRow.id,
              accountId: lockedUserAvailable.id,
              direction: 'CREDIT',
              amountVnd: u.initialBalanceVnd,
              balanceAfterVnd: newUserBalance,
            },
          ]);

          await tx
            .update(schema.ledgerAccounts)
            .set({ balanceVnd: newFaucetBalance, version: sql`${schema.ledgerAccounts.version} + 1` })
            .where(eq(schema.ledgerAccounts.id, lockedFaucet.id));

          await tx
            .update(schema.ledgerAccounts)
            .set({ balanceVnd: newUserBalance, version: sql`${schema.ledgerAccounts.version} + 1` })
            .where(eq(schema.ledgerAccounts.id, lockedUserAvailable.id));
        });
      }
    }

    // 3. Seed 12 Bilingual Clause Rules
    await db
      .insert(schema.clauseRules)
      .values(SEED_CLAUSE_RULES)
      .onConflictDoNothing({ target: schema.clauseRules.code });

    // 4. Seed 4 Bilingual Pact Templates
    await db
      .insert(schema.pactTemplates)
      .values(SEED_TEMPLATES)
      .onConflictDoNothing({ target: schema.pactTemplates.slug });

    console.log('Seed completed successfully (system accounts, 3 users, 12 rules, 4 templates).');
  } finally {
    await pool.end();
  }
}

runSeed().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
