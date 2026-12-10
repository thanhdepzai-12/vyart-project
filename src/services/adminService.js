/**
 * Centralized RESTful API client for MYFCam Admin Dashboard (Phase 8):
 * Real-DB Analytics, Catalog Metadata, Staff RBAC Permissions, Audit Logs,
 * System Settings, and Backend Excel Reports.
 */
import { ApiError, apiRequest as adminRequest, buildQuery, getApiBaseUrl } from './apiClient';

export const adminService = {
  // === Real-DB Dashboard Analytics ===
  async getDashboardOverview(period = 'month', { signal } = {}) {
    const res = await adminRequest(`/admin/dashboard/overview${buildQuery({ period })}`, { signal });
    return res?.data || null;
  },

  // === Staff & Permissions ===
  async getPermissions({ signal } = {}) {
    const res = await adminRequest('/admin/permissions', { signal });
    return res?.data || [];
  },

  async getStaffList({ signal } = {}) {
    const res = await adminRequest('/admin/staff', { signal });
    return res?.data || [];
  },

  async createStaff(payload) {
    const res = await adminRequest('/admin/staff', { method: 'POST', body: payload });
    return res?.data || null;
  },

  async updateStaffPermissions(userId, payload) {
    const res = await adminRequest(`/admin/staff/${encodeURIComponent(userId)}/permissions`, {
      method: 'PUT',
      body: payload,
    });
    return res?.data || null;
  },

  async grantAdmin(userId) {
    const res = await adminRequest(`/admin/users/${encodeURIComponent(userId)}/admin`, {
      method: 'PUT',
    });
    return res.data;
  },

  // === Catalog Metadata (Categories & Brands) ===
  async getCatalogCategories({ signal } = {}) {
    const res = await adminRequest('/admin/catalog/categories', { signal });
    return res?.data || [];
  },

  async createCatalogCategory(payload) {
    const res = await adminRequest('/admin/catalog/categories', { method: 'POST', body: payload });
    return res?.data || null;
  },

  async updateCatalogCategory(id, payload) {
    const res = await adminRequest(`/admin/catalog/categories/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res?.data || null;
  },

  async deleteCatalogCategory(id) {
    await adminRequest(`/admin/catalog/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async getCatalogBrands({ signal } = {}) {
    const res = await adminRequest('/admin/catalog/brands', { signal });
    return res?.data || [];
  },

  async createCatalogBrand(payload) {
    const res = await adminRequest('/admin/catalog/brands', { method: 'POST', body: payload });
    return res?.data || null;
  },

  async updateCatalogBrand(id, payload) {
    const res = await adminRequest(`/admin/catalog/brands/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res?.data || null;
  },

  async deleteCatalogBrand(id) {
    await adminRequest(`/admin/catalog/brands/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // === Audit Logs ===
  async getAuditLogs(params = {}, { signal } = {}) {
    const res = await adminRequest(`/admin/audit-logs${buildQuery(params)}`, { signal });
    return { items: res?.data || [], meta: res?.meta || null };
  },

  // === System Settings ===
  async getSettings() {
    const res = await adminRequest('/admin/settings');
    return res?.data || [];
  },

  async updateSettings(settingsArray) {
    const res = await adminRequest('/admin/settings', {
      method: 'PUT',
      body: { settings: settingsArray },
    });
    return res?.data || [];
  },

  // === Backend Reports & Excel Export ===
  async getReportPreview(type, params = {}, { signal } = {}) {
    const res = await adminRequest(
      `/admin/reports/${encodeURIComponent(type)}${buildQuery(params)}`,
      { signal },
    );
    return res?.data || null;
  },

  async downloadReportExcel(type, params = {}) {
    const response = await fetch(
      `${getApiBaseUrl()}/admin/reports/${encodeURIComponent(type)}/export${buildQuery(params)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/json',
        },
      },
    );

    if (response.status === 401) {
      window.dispatchEvent(new Event('myfcam:session-expired'));
      throw new ApiError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', { status: 401 });
    }
    if (!response.ok) {
      let message = `Không thể xuất báo cáo Excel (HTTP ${response.status}).`;
      try {
        const errJson = await response.json();
        if (errJson?.message) message = errJson.message;
      } catch {
        // Non-JSON response
      }
      throw new ApiError(message, { status: response.status });
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || `myfcam-report-${type}.xlsx`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  },
};
