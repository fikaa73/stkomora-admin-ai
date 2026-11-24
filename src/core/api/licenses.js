/**
 * Licenses API — istorijat licenci.
 *
 * Zapis se ne briše nego stornira (`void`); brisanje server odbija sa 422.
 * PDF nije na javnom disku, pa se preuzima kao blob kroz zaštićenu rutu.
 */
import apiClient from './client';

/** Polja koja server prima; šalje se FormData samo kad ima dokumenta. */
function telo(data) {
  const { document, ...ostalo } = data || {};
  if (!document) return ostalo;

  const formData = new FormData();
  Object.entries(ostalo).forEach(([kljuc, vrijednost]) => {
    if (vrijednost !== null && vrijednost !== undefined && vrijednost !== '') {
      formData.append(kljuc, vrijednost);
    }
  });
  formData.append('document', document instanceof File ? document : document.originFileObj || document);
  return formData;
}

export const licensesApi = {
  getList: (params) => apiClient.get('/licenses', { params }),
  getById: (id) => apiClient.get(`/licenses/${id}`),
  create: (data) => apiClient.post('/licenses', telo(data)),
  update: (id, data) => {
    const payload = telo(data);
    // POST radi i za izmjenu — potrebno kad se uz podatke šalje i PDF.
    return payload instanceof FormData
      ? apiClient.post(`/licenses/${id}`, payload)
      : apiClient.put(`/licenses/${id}`, payload);
  },
  void: (id, reason) => apiClient.post(`/licenses/${id}/void`, { void_reason: reason }),
  unvoid: (id) => apiClient.post(`/licenses/${id}/unvoid`),
  removeDocument: (id) => apiClient.delete(`/licenses/${id}/document`),
  fetchDocumentBlob: async (id) => {
    const { data } = await apiClient.get(`/licenses/${id}/document`, { responseType: 'blob' });
    return data;
  },
};
