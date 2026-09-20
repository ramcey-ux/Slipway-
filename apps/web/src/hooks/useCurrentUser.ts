import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';

export function useCurrentUser() {
  const setUser = useAuthStore((s) => s.setUser);
  const setStatus = useAuthStore((s) => s.setStatus);

  const query = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const { data } = await api.get('/auth/me');
      return data.user;
    },
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (query.isSuccess) {
      setUser(query.data);
      setStatus('authenticated');
    } else if (query.isError) {
      setUser(null);
      setStatus('unauthenticated');
    } else if (query.isLoading) {
      setStatus('loading');
    }
  }, [query.isSuccess, query.isError, query.isLoading, query.data, setUser, setStatus]);

  return query;
}
