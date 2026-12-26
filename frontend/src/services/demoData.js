export const DEMO_CITIZEN_REPORTS = [
  { id: 'D-1042', issueCategory: 'illegal_dumping', category: 'plastic', status: 'in_progress', createdAt: '2026-12-18T09:30:00Z', latitude: 13.0827, longitude: 80.2707, isDemo: true },
  { id: 'D-1031', issueCategory: 'overflowing_bin', category: 'organic', status: 'resolved', createdAt: '2026-12-11T07:15:00Z', latitude: 13.0674, longitude: 80.2376, isDemo: true },
  { id: 'D-1018', issueCategory: 'littering', category: 'mixed', status: 'submitted', createdAt: '2026-12-04T12:05:00Z', latitude: 13.0524, longitude: 80.2511, isDemo: true },
];

export const DEMO_CITIZEN_REWARDS = {
  confirmedPoints: 120,
  confirmedEvents: 3,
  activeDays: 5,
  pendingRewards: 1,
  achievements: [
    { key: 'first_report', unlocked: true, progress: 1, threshold: 1 },
    { key: 'community_helper', unlocked: true, progress: 3, threshold: 3 },
    { key: 'green_streak', unlocked: false, progress: 5, threshold: 7 },
  ],
};

export const DEMO_ADMIN_DASHBOARD = {
  summary: { totalReports: 128, awaitingReview: 14, assignedReports: 32, resolvedReports: 82, highPriorityCount: 6, verifiedAwaitingAssignment: 9, rejectedReports: 3 },
  recentReports: [
    { id: 'D-1042', category: 'Illegal dumping', status: 'verified', priority: 'high', created_at: '2026-12-25T09:30:00Z' },
    { id: 'D-1041', category: 'Overflowing bin', status: 'submitted', priority: 'medium', created_at: '2026-12-24T14:10:00Z' },
    { id: 'D-1039', category: 'Street litter', status: 'assigned', priority: 'low', created_at: '2026-12-23T08:45:00Z' },
  ],
  highPriorityReports: [], awaitingAssignmentReports: [], collectors: [],
  facilityOperations: { available: 8, temporarilyClosed: 1, unknownCapacity: 0, unknownAvailability: 1, limitedCapacity: 2 },
  pendingReceiptConfirmations: 4, receiptQuantities: { receivedKg: 840, processedKg: 615 },
};

export const DEMO_PENDING_REWARDS = [
  { id: 'DR-17', category: 'Plastic recycling', source: 'report_resolution', created_at: '2026-12-24T11:00:00Z', report_id: 'D-1038' },
];

const DAY = 24 * 60 * 60 * 1000;
const dateAt = (daysAgo, hour = 9) => new Date(Date.now() - daysAgo * DAY + hour * 60 * 60 * 1000).toISOString();

export const createDemoAdminData = () => ({
  reports: [
    { id: 'TH-2408', title: 'Illegal dumping near canal', issueCategory: 'illegal_dumping', category: 'Plastic Waste', status: 'under_review', priority: 'critical', zone: 'Adyar · Ward 142', latitude: 13.0067, longitude: 80.2572, createdAt: dateAt(0, 8), resident: 'Meera Krishnan', address: 'Canal Bank Road, Adyar', description: 'Mixed household waste has accumulated beside the storm-water canal.', assignedCollectorId: null },
    { id: 'TH-2407', title: 'Overflowing community bin', issueCategory: 'overflowing_dustbin', category: 'Organic Waste', status: 'assigned', priority: 'high', zone: 'Anna Nagar · Ward 102', latitude: 13.085, longitude: 80.2101, createdAt: dateAt(1, 12), resident: 'Arun Prakash', address: '2nd Avenue, Anna Nagar', description: 'The public bin has been overflowing since yesterday evening.', assignedCollectorId: 'COL-02' },
    { id: 'TH-2406', title: 'Broken glass at bus stop', issueCategory: 'public_littering', category: 'Mixed Waste', status: 'under_review', priority: 'high', zone: 'T. Nagar · Ward 133', latitude: 13.0418, longitude: 80.2337, createdAt: dateAt(2, 7), resident: 'Nisha R', address: 'Usman Road bus stop, T. Nagar', description: 'Broken bottles are scattered across the pedestrian waiting area.', assignedCollectorId: null },
    { id: 'TH-2405', title: 'E-waste left beside park', issueCategory: 'recyclable_accumulation', category: 'Electronic Waste', status: 'assigned', priority: 'medium', zone: 'Velachery · Ward 178', latitude: 12.975, longitude: 80.2212, createdAt: dateAt(3, 10), resident: 'S. Karthik', address: 'Gandhi Road, Velachery', description: 'Several small appliances need a safe e-waste pickup.', assignedCollectorId: 'COL-01' },
    { id: 'TH-2404', title: 'Construction debris on footpath', issueCategory: 'illegal_dumping', category: 'Construction Waste', status: 'collected', priority: 'medium', zone: 'Mylapore · Ward 126', latitude: 13.0339, longitude: 80.2691, createdAt: dateAt(4, 11), resident: 'Divya S', address: 'Luz Church Road, Mylapore', description: 'Rubble is blocking part of the footpath.', assignedCollectorId: 'COL-03' },
    { id: 'TH-2403', title: 'Uncollected market waste', issueCategory: 'organic_accumulation', category: 'Organic Waste', status: 'resolved', priority: 'low', zone: 'Royapettah · Ward 115', latitude: 13.0524, longitude: 80.2642, createdAt: dateAt(5, 9), resident: 'Mohammed Iqbal', address: 'Market Lane, Royapettah', description: 'Vegetable waste was left after market closing.', assignedCollectorId: 'COL-02' },
    { id: 'TH-2402', title: 'Hazardous container reported', issueCategory: 'hazardous_waste', category: 'Hazardous Waste', status: 'under_review', priority: 'critical', zone: 'Guindy · Ward 170', latitude: 13.0067, longitude: 80.2206, createdAt: dateAt(6, 15), resident: 'Priya Menon', address: 'Industrial Estate Road, Guindy', description: 'An unlabelled container was found beside the service road.', assignedCollectorId: null },
    { id: 'TH-2401', title: 'Litter around lake entrance', issueCategory: 'public_littering', category: 'Mixed Waste', status: 'submitted', priority: 'low', zone: 'Nungambakkam · Ward 110', latitude: 13.0604, longitude: 80.2428, createdAt: dateAt(8, 6), resident: 'Vijay Anand', address: 'Lake View Road, Nungambakkam', description: 'Small litter hotspot near the walking path entrance.', assignedCollectorId: null },
  ],
  collectors: [
    { id: 'COL-01', fullName: 'Ravi Subramanian', email: 'ravi.demo@thulir.local', availability: 'available', activeAssignments: 1, zone: 'Velachery', team: 'South Green Team', phone: '+91 90000 10001' },
    { id: 'COL-02', fullName: 'Lakshmi Narayanan', email: 'lakshmi.demo@thulir.local', availability: 'busy', activeAssignments: 2, zone: 'Central Chennai', team: 'Central Care Team', phone: '+91 90000 10002' },
    { id: 'COL-03', fullName: 'Suresh Babu', email: 'suresh.demo@thulir.local', availability: 'available', activeAssignments: 1, zone: 'Mylapore', team: 'South Green Team', phone: '+91 90000 10003' },
    { id: 'COL-04', fullName: 'Fathima Begum', email: 'fathima.demo@thulir.local', availability: 'high_load', activeAssignments: 4, zone: 'North Chennai', team: 'North Neighbourhood Team', phone: '+91 90000 10004' },
  ],
  rewards: [
    { id: 'RW-082', display_name: 'Meera K.', category: 'Plastic recycling', source: 'report_resolution', status: 'pending', points: 40, created_at: dateAt(0), report_id: 'TH-2408', review_note: '' },
    { id: 'RW-079', display_name: 'Arun P.', category: 'Organic composting', source: 'facility_dropoff', status: 'pending', points: 25, created_at: dateAt(2), report_id: 'TH-2407', review_note: '' },
    { id: 'RW-074', display_name: 'Nisha R.', category: 'Community cleanup', source: 'report_resolution', status: 'confirmed', points: 30, created_at: dateAt(5), report_id: 'TH-2406', review_note: 'Photo evidence verified by demo reviewer.' },
    { id: 'RW-071', display_name: 'Karthik S.', category: 'E-waste drop-off', source: 'facility_dropoff', status: 'rejected', points: 20, created_at: dateAt(7), report_id: 'TH-2405', review_note: 'Receipt image was not readable.' },
  ],
  facilities: [
    { id: 'FAC-01', name: 'Adyar Material Recovery Centre', type: 'Material recovery', zone: 'Adyar', address: 'LB Road, Adyar', status: 'available', capacity: 82, latitude: 13.0067, longitude: 80.2572, accepted: 'Paper, plastic, metal' },
    { id: 'FAC-02', name: 'Anna Nagar Compost Hub', type: 'Compost hub', zone: 'Anna Nagar', address: 'Shanthi Colony, Anna Nagar', status: 'available', capacity: 64, latitude: 13.085, longitude: 80.2101, accepted: 'Food and garden waste' },
    { id: 'FAC-03', name: 'Guindy E-Waste Point', type: 'E-waste collection', zone: 'Guindy', address: 'Industrial Estate, Guindy', status: 'limited', capacity: 91, latitude: 13.0067, longitude: 80.2206, accepted: 'Small electronics, batteries' },
    { id: 'FAC-04', name: 'Mylapore Reuse Centre', type: 'Reuse centre', zone: 'Mylapore', address: 'Kutchery Road, Mylapore', status: 'maintenance', capacity: 0, latitude: 13.0339, longitude: 80.2691, accepted: 'Clothing, household items' },
  ],
  organizations: [
    { id: 'ORG-01', name: 'Greater Chennai Civic Services', type: 'Municipal', zone: 'Chennai Central', contact: 'operations@civic.demo.local', status: 'verified', wards: 24 },
    { id: 'ORG-02', name: 'Coastal Clean Communities', type: 'Community NGO', zone: 'Adyar · Besant Nagar', contact: 'hello@coastal.demo.local', status: 'verified', wards: 8 },
    { id: 'ORG-03', name: 'Northside Resource Network', type: 'Recycling partner', zone: 'North Chennai', contact: 'team@northside.demo.local', status: 'review', wards: 11 },
  ],
  reviewHistory: [],
  assignments: [
    { id: 'AS-601', reportId: 'TH-2407', collectorId: 'COL-02', assignedAt: dateAt(1), status: 'accepted' },
    { id: 'AS-600', reportId: 'TH-2405', collectorId: 'COL-01', assignedAt: dateAt(3), status: 'in_progress' },
    { id: 'AS-599', reportId: 'TH-2404', collectorId: 'COL-03', assignedAt: dateAt(4), status: 'completed' },
    { id: 'AS-598', reportId: 'TH-2403', collectorId: 'COL-02', assignedAt: dateAt(5), status: 'completed' },
  ],
});

const DEMO_DATA_KEY = 'thulir-demo-admin-data-v1';
export const loadDemoAdminData = () => {
  try {
    const value = JSON.parse(window.localStorage.getItem(DEMO_DATA_KEY) || 'null');
    if (value?.reports && value?.collectors && value?.rewards) return value;
  } catch { /* Recover with a clean local fixture if storage is invalid. */ }
  const fresh = createDemoAdminData();
  try { window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(fresh)); } catch { /* Session can still run in memory. */ }
  return fresh;
};
export const saveDemoAdminData = (value) => {
  try { window.localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(value)); } catch { /* Keep the active view usable if storage is unavailable. */ }
};
export const resetDemoAdminData = () => {
  const fresh = createDemoAdminData();
  saveDemoAdminData(fresh);
  return fresh;
};

export const assignDemoCollector = (data, reportId, collectorId) => {
  const report = data.reports.find((item) => item.id === reportId);
  if (!report || !data.collectors.some((item) => item.id === collectorId)) return data;
  return {
    ...data,
    reports: data.reports.map((item) => item.id === reportId ? { ...item, assignedCollectorId: collectorId, status: 'assigned' } : item),
    assignments: [{ id: `AS-${Date.now()}`, reportId, collectorId, assignedAt: new Date().toISOString(), status: 'accepted' }, ...data.assignments.filter((item) => item.reportId !== reportId || item.status === 'completed')],
  };
};

export const updateDemoReportStatus = (data, reportId, status) => ({
  ...data,
  reports: data.reports.map((report) => report.id === reportId ? { ...report, status } : report),
});

export const reviewDemoReward = (data, eventId, decision, note = '') => {
  const now = new Date().toISOString();
  const event = data.rewards.find((item) => item.id === eventId);
  if (!event || event.status !== 'pending' || !['confirm', 'reject'].includes(decision)) return data;
  const nextEvent = { ...event, status: decision === 'confirm' ? 'confirmed' : 'rejected', review_note: note.trim() || 'Reviewed in the Thulir college demo.', reviewedAt: now };
  return {
    ...data,
    rewards: data.rewards.map((item) => item.id === eventId ? nextEvent : item),
    reviewHistory: [{ id: `RH-${Date.now()}`, eventId, decision, note: nextEvent.review_note, createdAt: now }, ...data.reviewHistory],
  };
};
