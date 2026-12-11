import { apiRequest, buildQuery, requestPublicResource } from './apiClient';

export { ApiError, getApiBaseUrl } from './apiClient';

export const framesPath = (params) => `/photobooth/frames${buildQuery(params)}`;

export const photoboothService = {
  // === Public storefront endpoints ===
  async getCategories() {
    const res = await requestPublicResource('/photobooth/categories');
    return res?.data || [];
  },

  async getFrames(params = {}) {
    const res = await requestPublicResource(framesPath(params));
    return {
      items: res?.data || [],
      meta: res?.meta || null,
    };
  },

  async getFrameBySlug(slug) {
    const res = await requestPublicResource(`/photobooth/frames/${encodeURIComponent(slug)}`);
    return res?.data || null;
  },

  async startSession(frameId) {
    const res = await apiRequest('/photobooth/sessions', {
      method: 'POST',
      body: { frame_id: frameId },
    });
    return res?.data || null;
  },

  async completeSession(sessionId, sessionToken) {
    const res = await apiRequest(`/photobooth/sessions/${encodeURIComponent(sessionId)}/complete`, {
      method: 'PATCH',
      body: sessionToken ? { session_token: sessionToken } : {},
    });
    return res?.data || null;
  },

  // === Customer authenticated endpoints ===
  async saveSessionPhoto(sessionId, { blob, mimeType = 'image/png', width, height, sessionToken }) {
    const formData = new FormData();
    const ext = mimeType === 'image/jpeg' ? 'jpg' : 'png';
    formData.append('photo', blob, `myfcam-photobooth.${ext}`);
    if (width) formData.append('width', String(width));
    if (height) formData.append('height', String(height));
    if (sessionToken) formData.append('session_token', sessionToken);

    const res = await apiRequest(`/photobooth/sessions/${encodeURIComponent(sessionId)}/photos`, {
      method: 'POST',
      body: formData,
      isFormData: true,
    });
    return res?.data || null;
  },

  async getProfilePhotos(params = {}, { signal } = {}) {
    const res = await apiRequest(`/profile/photos${buildQuery(params)}`, { signal });
    return {
      items: res?.data || [],
      meta: res?.meta || null,
    };
  },

  async getProfilePhoto(photoId) {
    const res = await apiRequest(`/profile/photos/${encodeURIComponent(photoId)}`);
    return res?.data || null;
  },

  async getProfilePhotoDownloadUrl(photoId, format = 'png') {
    const res = await apiRequest(`/profile/photos/${encodeURIComponent(photoId)}/download?format=${format}`);
    return res?.data || null;
  },

  async deleteProfilePhoto(photoId) {
    await apiRequest(`/profile/photos/${encodeURIComponent(photoId)}`, {
      method: 'DELETE',
    });
  },

  // === Admin Frame & Category Management endpoints ===
  async getAdminFrames(params = {}, { signal } = {}) {
    const res = await apiRequest(`/admin/photobooth/frames${buildQuery(params)}`, { signal });
    return {
      items: res?.data || [],
      meta: res?.meta || null,
    };
  },

  async getAdminFrame(id) {
    const res = await apiRequest(`/admin/photobooth/frames/${encodeURIComponent(id)}`);
    return res?.data || null;
  },

  async createAdminFrame(formData) {
    const res = await apiRequest('/admin/photobooth/frames', {
      method: 'POST',
      body: formData,
      isFormData: true,
    });
    return res?.data || null;
  },

  async updateAdminFrame(id, formData) {
    // Use POST + _method=PUT for reliable multipart file uploads in Laravel
    if (formData instanceof FormData) {
      formData.set('_method', 'PUT');
      const res = await apiRequest(`/admin/photobooth/frames/${encodeURIComponent(id)}`, {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      return res?.data || null;
    }
    const res = await apiRequest(`/admin/photobooth/frames/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    });
    return res?.data || null;
  },

  async deleteAdminFrame(id) {
    await apiRequest(`/admin/photobooth/frames/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async toggleAdminFrameStatus(id, isActive) {
    const res = await apiRequest(`/admin/photobooth/frames/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { is_active: Boolean(isActive) },
    });
    return res?.data || null;
  },

  async duplicateAdminFrame(id) {
    const res = await apiRequest(`/admin/photobooth/frames/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    });
    return res?.data || null;
  },

  async getAdminCategories(params = {}, { signal } = {}) {
    const res = await apiRequest(`/admin/photobooth/categories${buildQuery(params)}`, { signal });
    return res?.data || [];
  },

  async createAdminCategory(payload) {
    const res = await apiRequest('/admin/photobooth/categories', {
      method: 'POST',
      body: payload,
    });
    return res?.data || null;
  },

  async updateAdminCategory(id, payload) {
    const res = await apiRequest(`/admin/photobooth/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res?.data || null;
  },

  async deleteAdminCategory(id) {
    await apiRequest(`/admin/photobooth/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getAdminStatistics(params = {}, { signal } = {}) {
    const res = await apiRequest(`/admin/photobooth/statistics${buildQuery(params)}`, { signal });
    return res?.data || null;
  },

  async getAdminSettings() {
    const res = await apiRequest('/admin/photobooth/settings');
    return res?.data || null;
  },

  async updateAdminSettings(payload) {
    const res = await apiRequest('/admin/photobooth/settings', {
      method: 'PUT',
      body: payload,
    });
    return res?.data || null;
  },
};
