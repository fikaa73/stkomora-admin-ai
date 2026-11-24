/**
 * React Query hooks za spisak promjena faksimila.
 *
 * Promjena mijenja i trenutni broj na članu (`fax_nbr`), pa se osvježava i
 * `members` upit.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { faksimilApi } from '../core/api/faksimil';

const FAKSIMIL_QUERY_KEY = ['faksimil'];
const MEMBERS_QUERY_KEY = ['members'];

export function useFaksimil(memberId) {
  return useQuery({
    queryKey: [...FAKSIMIL_QUERY_KEY, memberId],
    queryFn: async () => {
      const { data } = await faksimilApi.getList(memberId);
      return data;
    },
    enabled: !!memberId,
  });
}

function useFaksimilMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FAKSIMIL_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
    },
  });
}

export function useAddFaksimil() {
  return useFaksimilMutation(({ memberId, ...data }) => faksimilApi.create(memberId, data));
}

export function useUpdateFaksimil() {
  return useFaksimilMutation(({ memberId, id, ...data }) => faksimilApi.update(memberId, id, data));
}

export function useRemoveFaksimil() {
  return useFaksimilMutation(({ memberId, id }) => faksimilApi.remove(memberId, id));
}
