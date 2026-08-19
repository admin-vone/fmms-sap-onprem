import type { StockTransaction } from '@/types/stock-transaction';

/**
 * The stock-transaction search. Pure: rows in, rows out.
 *
 * Moved verbatim from `stores/stock-transactions-store.ts`. Note this is a CLIENT-side search over
 * the current page only — the server filters are the `filters` object, which is a separate thing.
 */
export function filterTransactions(
  transactions: StockTransaction[],
  searchTerm: string
): StockTransaction[] {
  const term = searchTerm.toLowerCase();

  if (!term) return [...transactions];

  return transactions.filter(
    (transaction) =>
      transaction.transactionNumber.toLowerCase().includes(term) ||
      transaction.description.toLowerCase().includes(term) ||
      transaction.referenceNumber?.toLowerCase().includes(term) ||
      transaction.recipient?.toLowerCase().includes(term) ||
      transaction.supplier?.toLowerCase().includes(term) ||
      transaction.assetName?.toLowerCase().includes(term) ||
      transaction.workOrderNumber?.toLowerCase().includes(term) ||
      transaction.items.some(
        (item) =>
          item.partNumber.toLowerCase().includes(term) ||
          item.partName.toLowerCase().includes(term)
      )
  );
}
