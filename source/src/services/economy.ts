export type Balance = { paidCoins: number; bonusCoins: number; unlimitedSystemSpend: boolean };

export function displayBalance(balance: Balance) {
  return balance.unlimitedSystemSpend ? '∞' : String(balance.paidCoins + balance.bonusCoins);
}

export function canSpend(balance: Balance, amount: number) {
  if (balance.unlimitedSystemSpend) return true;
  return balance.paidCoins + balance.bonusCoins >= amount;
}

/** Owner/system gifts must be recorded with monetary_value = 0 on the server. */
export function classifySpend(unlimitedSystemSpend: boolean) {
  return unlimitedSystemSpend ? 'system_non_withdrawable' : 'user_paid_or_bonus';
}
