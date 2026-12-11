import { apiRequest, getApiBaseUrl } from './apiClient';

export const authService = {
  profile: () => apiRequest('/profile'),
  updateProfile: (body) => apiRequest('/profile', { method: 'PATCH', body }),
  register: (body) => apiRequest('/auth/register', { method: 'POST', body }),
  login: (body) => apiRequest('/auth/login', { method: 'POST', body }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  forgotPassword: (body) => apiRequest('/auth/forgot-password', { method: 'POST', body }),
  verifyPasswordResetCode: (body) =>
    apiRequest('/auth/verify-password-reset-code', { method: 'POST', body }),
  resetPassword: (body) => apiRequest('/auth/reset-password', { method: 'POST', body }),
  updatePassword: (body) => apiRequest('/auth/password', { method: 'PUT', body }),
  googleUrl: () => getApiBaseUrl() + '/auth/google/redirect',
};
