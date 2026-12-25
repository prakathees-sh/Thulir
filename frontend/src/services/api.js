const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Thulir';

const buildUrl = (path) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
};

export const resolveAssetUrl = (path) => {
  if (!path) return '';
  if (/^https:\/\/[^/]+\.private\.blob\.vercel-storage\.com\//i.test(path)) {
    return buildUrl(`/api/media?url=${encodeURIComponent(path)}`);
  }
  if (/^https?:\/\//i.test(path)) return path;
  return buildUrl(path);
};

const requestJson = async (path, options = {}) => {
  const { method = 'GET', body, signal } = options;
  const isFormData = body instanceof FormData;

  const response = await fetch(buildUrl(path), {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(!isFormData && body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(data?.message || `Request failed with status ${response.status}.`);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }

  return data;
};

export const checkApiHealth = async (signal) => {
  const startedAt = performance.now();
  const data = await requestJson('/api/health', { signal });
  return {
    ...data,
    latencyMs: Math.round(performance.now() - startedAt),
    endpoint: buildUrl('/api/health'),
  };
};

export const registerCitizen = (payload) =>
  requestJson('/api/auth/register', { method: 'POST', body: payload });

export const loginUser = (payload) =>
  requestJson('/api/auth/login', { method: 'POST', body: payload });
export const loginAdmin = (payload) => requestJson('/api/auth/admin-login', { method: 'POST', body: payload });
export const requestAdminAccount = (payload) => requestJson('/api/auth/admin-requests', { method: 'POST', body: payload });
export const fetchAdminAccounts = (signal) => requestJson('/api/admin/accounts', { signal });
export const decideAdminAccountRequest = (id, decision) => requestJson(`/api/admin/accounts/requests/${id}/decision`, { method: 'POST', body: { decision } });

export const logoutUser = () =>
  requestJson('/api/auth/logout', { method: 'POST' });

export const fetchCurrentUser = (signal) =>
  requestJson('/api/auth/me', { signal });

export const createReport = (formData) =>
  requestJson('/api/reports', { method: 'POST', body: formData, signal: AbortSignal.timeout(90000) });
export const fetchImageAnalysisInfo = (signal) => requestJson('/api/reports/image-analysis-info', { signal });

export const fetchMyReports = (signal) =>
  requestJson('/api/reports/mine', { signal });

export const fetchMyRewards = (signal) =>
  requestJson('/api/rewards/me', { signal });

export const fetchRewardLeaderboard = (period = 'weekly', signal) =>
  requestJson(`/api/rewards/leaderboard?period=${encodeURIComponent(period)}`, { signal });

export const updateRewardSettings = (settings) =>
  requestJson('/api/rewards/settings', { method: 'PATCH', body: settings });

export const fetchReportById = (reportId, signal) =>
  requestJson(`/api/reports/${reportId}`, { signal });

export const disputeReportCollection = (reportId, reason) =>
  requestJson(`/api/reports/${reportId}/dispute-collection`, { method: 'POST', body: { reason } });

// Admin M3 APIs
export const fetchAdminDashboard = (signal) =>
  requestJson('/api/admin/dashboard', { signal });
export const fetchAdminPendingRewardReviews = (signal) => requestJson('/api/admin/rewards/pending', { signal });
export const fetchAdminRewardHistory = (signal) => requestJson('/api/admin/rewards/events', { signal });
export const reviewAdminRewardEvent = (eventId, action, note) =>
  requestJson(`/api/admin/rewards/events/${eventId}/review`, { method: 'POST', body: { action, note } });

export const fetchAdminAnalytics = (trend = 'daily', signal, filters={}) => {
  const qs=new URLSearchParams({trend,...Object.fromEntries(Object.entries(filters).filter(([,v])=>v))});
  return requestJson(`/api/admin/analytics?${qs}`, { signal });
};
export const fetchAdminFacilityProcessing = (signal) => requestJson('/api/admin/facility-processing', { signal });
export const recordAdminFacilityProcessing = (receiptId, actualWeightKg, clientEventId, note = '') => requestJson(`/api/admin/facility-receipts/${receiptId}/process`, { method: 'POST', body: { actualWeightKg, clientEventId, note } });

export const fetchAdminReports = (params = {}, signal) => {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      qs.set(key, String(value));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson(`/api/admin/reports${suffix}`, { signal });
};

export const fetchAdminReportById = (reportId, signal) =>
  requestJson(`/api/admin/reports/${reportId}`, { signal });
export const fetchAdminImageReview = (reportId, signal) => requestJson(`/api/admin/reports/${reportId}/image-review`, { signal });
export const completeAdminImageReview = (reportId, decision, notes) =>
  requestJson(`/api/admin/reports/${reportId}/image-review/complete`, { method: 'POST', body: { decision, notes } });

export const fetchAdminRecommendations = (reportId, radius = 25, signal) =>
  requestJson(`/api/admin/reports/${reportId}/recommendations?radius=${radius}`, { signal });
export const fetchNearbyReportFacilities = (reportId, radius = 25, signal) =>
  requestJson(`/api/reports/${reportId}/nearby-facilities?radius=${radius}`, { signal });
export const fetchAdminOrganizations = (signal) => requestJson('/api/admin/organizations', { signal });
export const createAdminOrganization = (organization) => requestJson('/api/admin/organizations', { method: 'POST', body: organization });
export const updateAdminOrganization = (id, organization) => requestJson(`/api/admin/organizations/${id}`, { method: 'PATCH', body: organization });
export const sendOrganizationRequests = (reportId, organizationIds, message) =>
  requestJson(`/api/admin/reports/${reportId}/organization-requests`, { method: 'POST', body: { organizationIds, message } });
export const fetchOrganizationRequests = (signal) => requestJson('/api/organization/requests', { signal });
export const updateOrganizationRequest = (id, status, responseNote = '') =>
  requestJson(`/api/organization/requests/${id}`, { method: 'PATCH', body: { status, responseNote } });
export const fetchOrganizationDispatches = (signal) => requestJson('/api/organization/dispatches',{signal});
export const respondOrganizationDispatch = (id,status,reason='') => requestJson(`/api/organization/dispatches/${id}/respond`,{method:'POST',body:{status,reason}});

export const fetchAdminCollectors = (signal) =>
  requestJson('/api/admin/collectors', { signal });
export const fetchAdminWorkforce = (signal) => requestJson('/api/admin/workforce', { signal });
export const fetchWorkforceSummary = (signal) => requestJson('/api/admin/workforce/summary', { signal });
export const fetchAdminTeams = (filters = {}, signal) => { const qs=new URLSearchParams(Object.entries(filters).filter(([,v])=>v));return requestJson(`/api/admin/workforce/teams${qs.size?`?${qs}`:''}`,{signal}); };
export const createAdminTeam = (team) => requestJson('/api/admin/workforce/teams',{method:'POST',body:team});
export const updateAdminTeam = (id,team) => requestJson(`/api/admin/workforce/teams/${id}`,{method:'PATCH',body:team});
export const fetchTeamAssignmentHistory = (id,signal) => requestJson(`/api/admin/workforce/teams/${id}/history`,{signal});
export const fetchAdminTeamCoverageMap = (signal) => requestJson('/api/admin/workforce/coverage-map',{signal});
export const createAdminWorker = (worker) => requestJson('/api/admin/workers',{method:'POST',body:worker});
export const fetchAdminDispatchQueue = (status='',signal) => requestJson(`/api/admin/dispatch-queue${status?`?status=${encodeURIComponent(status)}`:''}`,{signal});
export const dispatchAdminReportToTeam = (id,payload) => requestJson(`/api/admin/reports/${id}/dispatch`,{method:'POST',body:payload});
export const fetchAdminWorkers = (filters={},signal) => { const qs=new URLSearchParams(Object.entries(filters).filter(([,v])=>v));return requestJson(`/api/admin/workers${qs.size?`?${qs}`:''}`,{signal}); };
export const updateAdminWorker = (id,worker) => requestJson(`/api/admin/workers/${id}`,{method:'PATCH',body:worker});
export const fetchAdminShifts = (filters={},signal) => {const qs=new URLSearchParams(Object.entries(filters).filter(([,v])=>v));return requestJson(`/api/admin/shifts${qs.size?`?${qs}`:''}`,{signal});};
export const createAdminShift = (shift) => requestJson('/api/admin/shifts',{method:'POST',body:shift});
export const updateAdminShift = (id,shift) => requestJson(`/api/admin/shifts/${id}`,{method:'PATCH',body:shift});
export const fetchCollectorSchedule = (signal) => requestJson('/api/collector/schedule',{signal});
export const fetchPotentialDuplicates = (id,signal) => requestJson(`/api/admin/reports/${id}/duplicates`,{signal});
export const updateReportRelationship = (id,relatedId,action,relationshipType='duplicate') => requestJson(`/api/admin/reports/${id}/duplicates/${relatedId}`,{method:'POST',body:{action,relationshipType}});

export const startAdminReportReview = (reportId, note = '') =>
  requestJson(`/api/admin/reports/${reportId}/review`, {
    method: 'POST',
    body: note ? { note } : {},
  });

export const verifyAdminReport = (reportId, payload = {}) =>
  requestJson(`/api/admin/reports/${reportId}/verify`, {
    method: 'POST',
    body: payload,
  });

export const rejectAdminReport = (reportId, reason) =>
  requestJson(`/api/admin/reports/${reportId}/reject`, {
    method: 'POST',
    body: { reason },
  });

export const updateAdminReportPriority = (reportId, payload) =>
  requestJson(`/api/admin/reports/${reportId}/priority`, {
    method: 'PATCH',
    body: payload,
  });

export const overrideAdminReportPriority = (reportId, payload) =>
  requestJson(`/api/admin/reports/${reportId}/priority/override`, {
    method: 'POST',
    body: payload,
  });

export const assignAdminReportCollector = (reportId, payload) =>
  requestJson(`/api/admin/reports/${reportId}/assign`, {
    method: 'POST',
    body: payload,
  });

export const resolveAdminReport = (reportId, notes = '') =>
  requestJson(`/api/admin/reports/${reportId}/resolve`, {
    method: 'POST',
    body: notes ? { notes } : {},
  });

export const requestAdminRecollection = (reportId, reason) =>
  requestJson(`/api/admin/reports/${reportId}/request-recollection`, {
    method: 'POST',
    body: { reason },
  });

export const reopenAdminReport = (reportId, reason) =>
  requestJson(`/api/admin/reports/${reportId}/reopen`, { method: 'POST', body: { reason } });

// Drop-off Sites / Facilities (M5.1)
export const fetchFacilities = (params = {}, signal) => {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.material && params.material !== 'all') qs.set('material', params.material);
  if (params.district && params.district !== 'all') qs.set('district', params.district);
  if (params.regionZone && params.regionZone !== 'all') qs.set('regionZone', params.regionZone);
  if (params.demoMode) qs.set('demo', 'true');
  if (params.latitude !== undefined) qs.set('latitude', params.latitude);
  if (params.longitude !== undefined) qs.set('longitude', params.longitude);
  if (params.radius !== undefined) qs.set('radius', params.radius);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson(`/api/facilities${suffix}`, { signal });
};

export const fetchAdminFacilities = (signal) =>
  requestJson('/api/admin/facilities', { signal });

export const createAdminFacility = (payload) =>
  requestJson('/api/admin/facilities', { method: 'POST', body: payload });

export const updateAdminFacility = (facilityId, payload) =>
  requestJson(`/api/admin/facilities/${facilityId}`, { method: 'PATCH', body: payload });

export const deactivateAdminFacility = (facilityId) =>
  requestJson(`/api/admin/facilities/${facilityId}/deactivate`, { method: 'POST' });

export const fetchFacilityOperations = (signal) => requestJson('/api/admin/facility-operations', { signal });
export const recordFacilityReceipt = (reportId, payload) =>
  requestJson(`/api/admin/reports/${reportId}/facility-receipt`, { method: 'POST', body: payload });

// Collector M3/M4 APIs
export const fetchCollectorDashboard = (signal) =>
  requestJson('/api/collector/dashboard', { signal });

export const fetchCollectorAssignments = (signal) =>
  requestJson('/api/collector/assignments', { signal });

export const fetchCollectorTaskById = (reportId, signal) =>
  requestJson(`/api/collector/tasks/${reportId}`, { signal });
export const respondCollectorDispatch = (reportId,status,reason='') => requestJson(`/api/collector/tasks/${reportId}/respond`,{method:'POST',body:{status,reason}});

export const verifyCollectorReference = (reportId, reference) =>
  requestJson(`/api/collector/tasks/${reportId}/verify-reference`, {
    method: 'POST',
    body: { reference },
  });

export const startCollectorTask = (reportId) =>
  requestJson(`/api/collector/tasks/${reportId}/start`, {
    method: 'POST',
  });

export const submitCollectorProof = (reportId, formData) =>
  requestJson(`/api/collector/tasks/${reportId}/collect`, {
    method: 'POST',
    body: formData,
  });

export const markCollectorTaskBlocked = (reportId, reason) =>
  requestJson(`/api/collector/tasks/${reportId}/blocked`, { method: 'POST', body: { reason } });

export const reportCollectorOperationalIssue = (reportId, kind, reason) =>
  requestJson(`/api/collector/tasks/${reportId}/operational-issue`, { method: 'POST', body: { kind, reason } });
