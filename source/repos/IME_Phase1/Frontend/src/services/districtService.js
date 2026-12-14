import api from '../utils/api';
import { toSafeServiceError } from '../utils/errorHandler';

export const districtService = {
  getByState: async (stateId) => {
    try {
      const response = await api.get(`/district/state/${stateId}`);
      return response.data;
    } catch (error) {
      return toSafeServiceError(error, { source: 'districtService' });
    }
  },
};
