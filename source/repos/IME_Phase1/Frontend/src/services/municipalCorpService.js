import { logError } from '../utils/errorHandler';
import api from '../utils/api';
import { toSafeServiceError } from '../utils/errorHandler';

export const municipalCorpService = {
  getDistricts: async (stateId) => {
    try {
      const response = await api.get(`/MunicipalCorp/districts/${stateId}`);
      return response.data;
    } catch (error) {
      logError('Get districts error:', error);
      return toSafeServiceError(error, { source: 'municipalCorpService' });
    }
  },

  getCorpsByDistrict: async (districtId) => {
    try {
      const response = await api.get(`/MunicipalCorp/corps/district/${districtId}`);
      return response.data;
    } catch (error) {
      logError('Get corps by district error:', error);
      return toSafeServiceError(error, { source: 'municipalCorpService' });
    }
  },

  getCorpsByState: async (stateId) => {
    try {
      const response = await api.get(`/MunicipalCorp/corps/state/${stateId}`);
      return response.data;
    } catch (error) {
      logError('Get corps by state error:', error);
      return toSafeServiceError(error, { source: 'municipalCorpService' });
    }
  },

  getCorpById: async (corpId) => {
    try {
      const response = await api.get(`/MunicipalCorp/corps/${corpId}`);
      return response.data;
    } catch (error) {
      logError('Get corp by id error:', error);
      return toSafeServiceError(error, { source: 'municipalCorpService' });
    }
  },
};

