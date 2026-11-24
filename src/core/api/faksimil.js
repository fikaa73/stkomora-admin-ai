/**
 * Faksimil API — spisak promjena faksimila doktora (broj + datum).
 *
 * Komora je 24.11.2026. izričito rekla da faksimil ne traži dokument.
 * Trenutni (posljednji) broj server drži na članu (`fax_nbr`).
 */
import apiClient from './client';

export const faksimilApi = {
  getList: (memberId) => apiClient.get(`/member/${memberId}/faksimil`),
  create: (memberId, data) => apiClient.post(`/member/${memberId}/faksimil`, data),
  update: (memberId, id, data) => apiClient.put(`/member/${memberId}/faksimil/${id}`, data),
  remove: (memberId, id) => apiClient.delete(`/member/${memberId}/faksimil/${id}`),
};
