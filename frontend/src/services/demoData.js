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
