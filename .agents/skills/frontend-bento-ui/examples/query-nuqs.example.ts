// Example TanStack Query + nuqs hook pattern
import { useQuery } from '@tanstack/react-query';
import { useQueryState, parseAsInteger } from 'nuqs';

export function useWalletLedgerQuery() {
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1));
  const query = useQuery({
    queryKey: ['wallet', 'ledger', { page }],
    queryFn: async () => {
      // Typed fetch via schema.d.ts
      return { items: [], total: 0 };
    },
  });
  return { ...query, page, setPage };
}
