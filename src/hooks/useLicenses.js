/**
 * React Query hooks za licence.
 *
 * Izmjena licence mijenja i karticu člana (broj licence i istek na njemu
 * prate važeću licencu), pa svaka mutacija osvježava i `members` upite —
 * bez toga bi spisak članova prikazivao stari broj do ponovnog učitavanja.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { licensesApi } from '../core/api/licenses';

const LICENSES_QUERY_KEY = ['licenses'];
const MEMBERS_QUERY_KEY = ['members'];

export function useLicenses(memberId = null, userId = null) {
  // `memberId` je stari naziv parametra, zadržan zbog postojećih poziva.
  const filterId = userId || memberId;
  return useQuery({
    queryKey: filterId ? [...LICENSES_QUERY_KEY, filterId] : LICENSES_QUERY_KEY,
    queryFn: async () => {
      const params = {};
      if (filterId) {
        params.user_id = filterId;
      }
      const { data } = await licensesApi.getList(Object.keys(params).length > 0 ? params : undefined);
      return data;
    },
  });
}

export function useLicense(id) {
  return useQuery({
    queryKey: [...LICENSES_QUERY_KEY, id],
    queryFn: async () => {
      const { data } = await licensesApi.getById(id);
      return data;
    },
    enabled: !!id,
  });
}

function useLicenseMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LICENSES_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: MEMBERS_QUERY_KEY });
    },
  });
}

export function useAddLicense() {
  return useLicenseMutation((license) => licensesApi.create(license));
}

export function useUpdateLicense() {
  return useLicenseMutation(({ id, ...data }) => licensesApi.update(id, data));
}

/** Storniranje pogrešno evidentiranog zapisa — zapis ostaje u istorijatu. */
export function useVoidLicense() {
  return useLicenseMutation(({ id, reason }) => licensesApi.void(id, reason));
}

export function useUnvoidLicense() {
  return useLicenseMutation((id) => licensesApi.unvoid(id));
}

export function useRemoveLicenseDocument() {
  return useLicenseMutation((id) => licensesApi.removeDocument(id));
}
