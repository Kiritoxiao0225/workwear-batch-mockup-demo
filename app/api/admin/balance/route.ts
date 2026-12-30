import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { catalogError, catalogJson } from '@/lib/server/catalog-http';
import { adminScope } from '@/lib/server/admin-guard';
import { setCreditBalances, topUpCreditBalances } from '@/lib/server/credits';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const amount = z.number().int().min(0).max(100_000_000);
const dailyCap = amount.nullable().optional();

const topUpInput = z.object({
  mode: z.literal('topup'),
  tenantId: z.uuid(),
  balanceDeltaCents: amount.optional(),
  expressDeltaCents: amount.optional(),
  dailyCapCents: dailyCap,
  reason: z.string().max(200).optional(),
}).strict().refine(
  v => (v.balanceDeltaCents ?? 0) > 0 || (v.expressDeltaCents ?? 0) > 0 || v.dailyCapCents !== undefined,
  '请填写至少一个通道的充值额或每日消费上限',
).refine(
  v => ((v.balanceDeltaCents ?? 0) === 0 && (v.expressDeltaCents ?? 0) === 0) || Boolean(v.reason?.trim()),
  '请填写充值原因',
);

const setInput = z.object({
  mode: z.literal('set').optional(),
  tenantId: z.uuid(),
  balanceCents: amount.optional(),
  expressBalanceCents: amount.optional(),
  dailyCapCents: dailyCap,
  reason: z.string().max(200).optional(),
}).strict().refine(
  v => v.balanceCents !== undefined || v.expressBalanceCents !== undefined || v.dailyCapCents !== undefined,
  '请填写至少一个通道的目标余额或每日消费上限',
);

const input = z.union([topUpInput, setInput]);

/**
 * Atomically top up (by delta) or set standard/express balances, optionally updating daily spend cap
 * in the same database transaction.
 */
export async function POST(request: NextRequest) {
  try {
    const { user } = await adminScope(request, true);
    const body = input.parse(await catalogJson(request));
    const result = body.mode === 'topup'
      ? await topUpCreditBalances(body.tenantId, {
        balanceDeltaCents: body.balanceDeltaCents,
        expressDeltaCents: body.expressDeltaCents,
        dailyCapCents: body.dailyCapCents,
      }, body.reason ?? '', user.id)
      : await setCreditBalances(body.tenantId, {
        balanceCents: body.balanceCents,
        expressBalanceCents: body.expressBalanceCents,
        dailyCapCents: body.dailyCapCents,
      }, body.reason ?? '', user.id);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return catalogError(error); }
}
