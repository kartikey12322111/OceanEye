const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

/**
 * Coordinates a single in-flight refresh so that a burst of concurrent 401s
 * triggers exactly one /auth/refresh call rather than a stampede.
 */
let refreshPromise: Promise<boolean> | null = null;

/** In-memory TTL cache for idempotent GETs (see api.getCached). */
const getCache = new Map<string, { at: number; promise: Promise<any> }>();

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return false;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        localStorage.setItem('token', data.token);
        if (data.refreshToken) localStorage.setItem('refreshToken', data.refreshToken);
        if (data.user) localStorage.setItem('user', JSON.stringify(data.user));
        return true;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

/** Clear the session and bounce to login (called when refresh ultimately fails). */
function forceLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  if (window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

export const api = {
  async request<T>(
    endpoint: string,
    options: RequestInit = {},
    _isRetry = false
  ): Promise<T> {
    const token = localStorage.getItem('token');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    // Access token expired? Transparently refresh once and replay the request.
    if (response.status === 401 && !_isRetry && localStorage.getItem('refreshToken')) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return this.request<T>(endpoint, options, true);
      }
      forceLogout();
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'An error occurred' }));
      throw new Error(error.message || `HTTP error! status: ${response.status}`);
    }

    return response.json();
  },

  async get<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET' });
  },

  /**
   * GET with a short-lived in-memory cache. Concurrent callers within the TTL
   * share a single network request (deduping), and repeat reads are served from
   * memory — cutting redundant calls for read-heavy data (analytics, alerts).
   */
  async getCached<T>(endpoint: string, ttlMs = 60_000): Promise<T> {
    const now = Date.now();
    const hit = getCache.get(endpoint);
    if (hit && now - hit.at < ttlMs) {
      return hit.promise as Promise<T>;
    }
    const promise = this.request<T>(endpoint, { method: 'GET' }).catch((err) => {
      // Don't cache failures — drop the entry so the next call retries.
      getCache.delete(endpoint);
      throw err;
    });
    getCache.set(endpoint, { at: now, promise });
    return promise;
  },

  /** Invalidate cached GETs (all, or those whose endpoint includes `match`). */
  clearCache(match?: string) {
    if (!match) return getCache.clear();
    for (const key of getCache.keys()) {
      if (key.includes(match)) getCache.delete(key);
    }
  },

  async post<T>(endpoint: string, data?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
  },

  async put<T>(endpoint: string, data?: any): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
  },

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  },

  async login(email: string, password: string) {
    return this.request<{ token: string; refreshToken: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async signup(name: string, email: string, password: string) {
    return this.request<{ token: string; refreshToken: string; user: any }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
  },

  async logout() {
    const refreshToken = localStorage.getItem('refreshToken');
    try {
      // Best-effort server-side revocation; ignore failures so logout never hangs.
      await this.request<{ message: string }>('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      /* ignore */
    }
  },

  async forgotPassword(email: string) {
    return this.request<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword(token: string, password: string) {
    return this.request<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
  },

  async verifyEmail(token: string) {
    return this.request<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  async resendVerification() {
    return this.request<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
    });
  },

  async getHazardReports(params?: { type?: string; verified?: boolean; limit?: number; skip?: number; userId?: string }) {
    const queryParams = new URLSearchParams();
    if (params?.type) queryParams.append('type', params.type);
    if (params?.verified !== undefined) queryParams.append('verified', String(params.verified));
    if (params?.limit) queryParams.append('limit', String(params.limit));
    if (params?.skip) queryParams.append('skip', String(params.skip));
    if (params?.userId) queryParams.append('userId', params.userId);
    
    const query = queryParams.toString();
    return this.request<{ data: any[]; total: number }>(`/hazards${query ? `?${query}` : ''}`);
  },

  async getHazardById(id: string) {
    return this.request<{ data: any }>(`/hazards/${id}`);
  },

  async getNearbyReports(lat: number, lng: number, params?: { radius?: number; type?: string; limit?: number }) {
    const queryParams = new URLSearchParams();
    queryParams.append('lat', String(lat));
    queryParams.append('lng', String(lng));
    if (params?.radius) queryParams.append('radius', String(params.radius));
    if (params?.type) queryParams.append('type', params.type);
    if (params?.limit) queryParams.append('limit', String(params.limit));

    return this.request<{ data: any[]; count: number; radiusKm: number }>(
      `/hazards/nearby?${queryParams.toString()}`
    );
  },

  async createHazardReport(data: {
    type: string;
    location: { lat: number; lng: number };
    severity: number;
    description?: string;
    imageUrl?: string;
    imageFile?: File;
  }) {
    const token = localStorage.getItem('token');
    
    if (data.imageFile) {
      const formData = new FormData();
      formData.append('type', data.type);
      formData.append('location', JSON.stringify(data.location));
      formData.append('severity', data.severity.toString());
      if (data.description) {
        formData.append('description', data.description);
      }
      formData.append('image', data.imageFile);

      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`${API_BASE_URL}/hazards`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'An error occurred' }));
        throw new Error(error.message || `HTTP error! status: ${response.status}`);
      }

      return response.json();
    } else {
      return this.request<{ message: string; data: any }>('/hazards', {
        method: 'POST',
        body: JSON.stringify({
          type: data.type,
          location: data.location,
          severity: data.severity,
          description: data.description,
          imageUrl: data.imageUrl,
        }),
      });
    }
  },

  async updateReportStatus(reportId: string, status: string, note?: string) {
    return this.request<{ message: string; report: any }>(`/admin/reports/${reportId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, note: note || '' }),
    });
  },

  async getBookmarks() {
    return this.request<{ bookmarks: any[]; ids: string[] }>('/user/bookmarks');
  },

  async addBookmark(reportId: string) {
    return this.request<{ message: string; reportId: string }>(`/user/bookmarks/${reportId}`, {
      method: 'POST',
    });
  },

  async removeBookmark(reportId: string) {
    return this.request<{ message: string; reportId: string }>(`/user/bookmarks/${reportId}`, {
      method: 'DELETE',
    });
  },

  async getNewsArticles(params?: { category?: string; source?: string; verificationStatus?: string; limit?: number; skip?: number; sortBy?: string }) {
    const queryParams = new URLSearchParams();
    if (params?.category) queryParams.append('category', params.category);
    if (params?.source) queryParams.append('source', params.source);
    if (params?.verificationStatus) queryParams.append('verificationStatus', params.verificationStatus);
    if (params?.limit) queryParams.append('limit', String(params.limit));
    if (params?.skip) queryParams.append('skip', String(params.skip));
    if (params?.sortBy) queryParams.append('sortBy', params.sortBy);
    
    const query = queryParams.toString();
    return this.request<{ data: any[]; total: number }>(`/news${query ? `?${query}` : ''}`);
  },

  async syncRSSFeeds() {
    return this.request<{ message: string; data: { success: number; failed: number } }>('/news/sync-rss', {
      method: 'POST',
    });
  },

  async getAnalytics() {
    // Analytics is recomputed-heavy and changes slowly: cache for 60s.
    return this.getCached<{ data: any }>('/analytics', 60_000);
  },

  async getUserProfile() {
    return this.request<{ user: any; reports: any[]; stats: any; contribution?: any }>('/user/profile');
  },

  async getRecentActivity(limit = 30) {
    return this.request<{
      data: Array<{
        kind: 'reported' | 'status';
        at: string;
        reportId: string;
        reportType: string;
        severity: number;
        status?: string;
        note?: string;
        by?: string;
      }>;
    }>(`/activity?limit=${limit}`);
  },

  async getLeaderboard(period: 'all' | 'month' = 'all', limit = 20) {
    return this.request<{
      period: string;
      totalContributors: number;
      pointsRules: { base: number; verified: number; resolved: number };
      data: Array<{
        rank: number;
        userId: string;
        name: string;
        points: number;
        reports: number;
        verified: number;
        resolved: number;
        acknowledged: number;
      }>;
    }>(`/contributions/leaderboard?period=${period}&limit=${limit}`);
  },

  async updateUserProfile(data: { name?: string; email?: string; phone?: string; location?: any }) {
    return this.request<{ user: any }>('/user/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async updateSettings(prefs: { emailAlerts?: boolean; browserAlerts?: boolean; proximityRadiusKm?: number }) {
    return this.request<{ message: string; preferences: { emailAlerts: boolean; browserAlerts: boolean; proximityRadiusKm: number } }>('/user/settings', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
  },

  async changePassword(currentPassword: string, newPassword: string) {
    return this.request<{ message: string }>('/user/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async getSocialMediaAnalytics(hazardsOnly: boolean = false) {
    const query = hazardsOnly ? '?hazardsOnly=true' : '';
    return this.request<{
      mentionVolumeData: Array<{ name: string; mentions: number }>;
      mentionsByPlatform: Array<{ name: string; value: number }>;
      topKeywords: string[];
      highImpactPosts: Array<{
        platform: string;
        text: string;
        engagement: string;
        url: string;
        imageUrl: string;
      }>;
      sentimentData: Array<{ name: string; value: number; fill: string }>;
      emergingThreats: Array<{
        term: string;
        growth: string;
        description: string;
      }>;
      topInfluencers: Array<{
        name: string;
        handle: string;
        avatar: string;
        followers: string;
      }>;
    }>(`/social-media/analytics${query}`);
  },

  async getGovernmentAlerts() {
    // Upstream gov feeds refresh on the order of minutes; cache for 2 min.
    return this.getCached<{
      data: any[];
      summary: {
        total: number;
        weather: number;
        tsunami: number;
        earthquake: number;
      };
      lastUpdated: string;
    }>('/government/alerts', 120_000);
  },

  async getOceanWeather(lat: number, lng: number) {
    return this.request<{
      data: any;
    }>(`/government/weather?lat=${lat}&lng=${lng}`);
  },

  async getMarineForecast(lat: number, lng: number) {
    return this.request<{
      data: any;
    }>(`/government/forecast?lat=${lat}&lng=${lng}`);
  },
  
  async verifyHazard(reportId: string) {
    return this.request<{ message: string; data: any }>(`/hazards/${reportId}/verify`, {
      method: 'POST',
    });
  },

  async flagHazard(reportId: string, reason: string) {
    return this.request<{ message: string; data: any }>(`/hazards/${reportId}/flag`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async createGovernmentAlert(data: {
    title: string;
    type: 'weather' | 'tsunami' | 'earthquake';
    severity: string;
    description: string;
    location: string;
    expiresAt?: string;
    instruction?: string;
  }) {
    return this.request<{ message: string; alert: any }>('/admin/alerts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async deleteGovernmentAlert(id: string) {
    return this.request<{ message: string }>(`/admin/alerts/${id}`, {
      method: 'DELETE',
    });
  },
};
