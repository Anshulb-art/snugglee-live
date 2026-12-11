/**
 * Pure allocation of already settled revenue, never a coin mint or payout API.
 * Callers must verify receipt provenance server-side; cashBacked is an assertion,
 * not proof of payment. Collected money excludes VAT; costs must not be deducted twice.
 */
export type SettlementInput = {
  netCollectedMinor: number;
  refundedMinor: number;
  paymentCostMinor: number;
  hostBasisPoints: number;
  agencyBasisPoints: number;
  cashBacked: boolean;
  currency: string;
};
function amount(value: number, name: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid ${name}`);
  return BigInt(value);
}
function rate(value: number, name: string): bigint {
  if (!Number.isInteger(value) || value < 0 || value > 10000) throw new Error(`Invalid ${name}`);
  return BigInt(value);
}
export function allocateSettledRevenue(input: SettlementInput) {
  if (input.cashBacked !== true) throw new Error('Promotional or unverified value cannot fund earnings');
  if (!/^[A-Z]{3}$/.test(input.currency)) throw new Error('A settlement currency is required');
  const collected = amount(input.netCollectedMinor, 'collected amount');
  const refunds = amount(input.refundedMinor, 'refund amount');
  const fees = amount(input.paymentCostMinor, 'payment costs');
  const hostRate = rate(input.hostBasisPoints, 'host rate');
  const agencyRate = rate(input.agencyBasisPoints, 'agency rate');
  if (hostRate + agencyRate > 10000n) throw new Error('Combined commissions exceed settled revenue');
  if (refunds + fees > collected) throw new Error('Loss exceeds collected revenue; record a separate debt');
  const eligible = collected - refunds - fees;
  const host = eligible * hostRate / 10000n;
  const agency = eligible * agencyRate / 10000n;
  const platform = eligible - host - agency;
  return {
    currency: input.currency,
    eligibleMinor: Number(eligible),
    hostMinor: Number(host),
    agencyMinor: Number(agency),
    platformMinor: Number(platform),
  };
}
