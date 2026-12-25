import {
  LayoutDashboard,
  BarChart3,
  Award,
  ClipboardList,
  Truck,
  Building2,
  Map,
  Settings,
  User,
  Users,
} from 'lucide-react';

export const WASTE_CATEGORIES = [
  'Plastic Waste',
  'Organic Waste',
  'Electronic Waste',
  'Construction Waste',
  'Hazardous Waste',
  'Mixed Waste',
  'Other',
];

export const ISSUE_CATEGORIES = [
  { id: 'overflowing_dustbin', label: 'Overflowing Dustbin', base: 'Mixed Waste' },
  { id: 'illegal_dumping', label: 'Illegal Waste Dumping', base: 'Other' },
  { id: 'recyclable_accumulation', label: 'Recyclable Waste Accumulation', base: 'Plastic Waste' },
  { id: 'organic_accumulation', label: 'Organic Waste Accumulation', base: 'Organic Waste' },
  { id: 'public_littering', label: 'Public Area Littering', base: 'Mixed Waste' },
  { id: 'hazardous_waste', label: 'Hazardous Waste', base: 'Hazardous Waste' },
];

export const REPORT_TIMELINE_STEPS = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'collected', label: 'Collected' },
  { key: 'resolved', label: 'Resolved' },
];

export const REPORT_STATUS_OPTIONS = [
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'collected', label: 'Collected' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'rejected', label: 'Rejected' },
];

export const PRIORITY_LEVEL_OPTIONS = [
  { value: 'low', label: 'Low', range: '0–29', markerColor: '#287a50' },
  { value: 'medium', label: 'Medium', range: '30–59', markerColor: '#ca8a04' },
  { value: 'high', label: 'High', range: '60–79', markerColor: '#ea580c' },
  { value: 'critical', label: 'Critical', range: '80–100', markerColor: '#dc2626' },
];

export const SEVERITY_OPTIONS = [
  { value: 'unassessed', label: 'Unassessed (0 pts)' },
  { value: 'low', label: 'Low severity (5 pts)' },
  { value: 'moderate', label: 'Moderate severity (12 pts)' },
  { value: 'high', label: 'High severity (20 pts)' },
  { value: 'severe', label: 'Severe hazard (25 pts)' },
];

export const formatReportStatus = (status) => {
  const match = REPORT_STATUS_OPTIONS.find((step) => step.value === status);
  if (match) return match.label;
  if (!status) return 'Submitted';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

export const formatPriorityLabel = (level) => {
  const match = PRIORITY_LEVEL_OPTIONS.find((item) => item.value === level);
  return match ? match.label : 'Low';
};

export const getPriorityBadgeClasses = (level) => {
  switch (level) {
    case 'critical':
      return 'bg-status-error-bg text-status-error ring-status-error/30';
    case 'high':
      return 'bg-status-warning-bg text-status-warning ring-status-warning/30';
    case 'medium':
      return 'bg-status-warning-bg text-status-warning ring-status-warning/30';
    case 'low':
    default:
      return 'bg-status-success-bg text-status-success ring-status-success/30';
  }
};

export const getStatusBadgeClasses = (status) => {
  switch (status) {
    case 'rejected':
      return 'bg-status-error-bg text-status-error ring-status-error/30';
    case 'resolved':
      return 'bg-status-success-bg text-status-success ring-status-success/30';
    case 'assigned':
      return 'bg-status-info-bg text-status-info ring-status-info/30';
    case 'under_review':
      return 'bg-status-warning-bg text-status-warning ring-status-warning/30';
    case 'collected':
      return 'bg-status-success-bg text-status-success ring-status-success/30';
    case 'submitted':
    default:
      return 'bg-surface-muted text-charcoal-700 ring-border-subtle';
  }
};

export const getPriorityMarkerColor = (level) => {
  const match = PRIORITY_LEVEL_OPTIONS.find((item) => item.value === level);
  return match ? match.markerColor : '#287a50';
};

export const CITIZEN_NAV_ITEMS = [
  {
    id: 'home',
    label: 'Home',
    description: 'Public waste collection and recycling information.',
    available: true,
  },
  {
    id: 'report',
    label: 'Report Waste',
    description: 'Submit a waste issue with a photograph and location.',
    available: true,
  },
  {
    id: 'my-reports',
    label: 'Reports',
    description: 'View the waste reports you have submitted and check their status.',
    available: true,
  },
  {
    id: 'rewards',
    label: 'Rewards',
    description: 'Review confirmed rewards, plant growth and community rankings.',
    available: true,
  },
  {
    id: 'companion',
    label: 'AR Companion',
    description: 'Identify waste and learn about responsible disposal in the Thulir companion.',
    available: true,
  },
  {
    id: 'facilities',
    label: 'Drop-off Sites',
    description: 'Find nearby recycling centers, compost hubs, and public drop-off points.',
    available: true,
  },
];

export const CITIZEN_SERVICES = [
  {
    id: 'report',
    title: 'Report a waste issue',
    description: 'Flag overflowing public bins, missed curbside pickups, or illegal dumping with a location and photo.',
    actionLabel: 'Report waste',
  },
  {
    id: 'my-reports',
    title: 'Follow pickup progress',
    description: 'View your submitted reports and track each stage from submission through resolution.',
    actionLabel: 'Reports',
  },
  {
    id: 'facilities',
    title: 'Find recycling drop-off sites',
    description: 'Locate approved centers for paper, glass, plastics, organic waste, and household electronics.',
    actionLabel: 'View sites',
  },
];

export const COLLECTOR_NAV_ITEMS = [
  {
    id: 'collector-overview',
    label: 'Overview',
    description: 'Summary of your field workspace.',
    icon: LayoutDashboard,
    note: 'Daily collection summaries will appear here once assignments are connected.',
  },
  {
    id: 'collector-assignments',
    label: 'My Tasks',
    description: 'Pickups assigned to you by dispatchers, including location and collection status.',
    icon: Truck,
    note: 'No assigned tasks are available yet. Assignment management will be enabled in a later update.',
  },
  {
    id: 'collector-account',
    label: 'Account',
    description: 'Your signed-in collector profile details.',
    icon: User,
    isAccount: true,
  },
];

export const ORGANIZATION_NAV_ITEMS = [
  { id: 'organization-requests', label: 'Incoming Requests', description: 'Review report requests sent to your organization.', icon: Building2 },
  { id: 'organization-account', label: 'Account', description: 'Your organization representative profile.', icon: User, isAccount: true },
];

export const ADMIN_NAV_ITEMS = [
  { id: 'admin-accounts', label: 'Admin Accounts', description: 'Review administrator registration requests and account status.', icon: Users },
  {
    id: 'admin-overview',
    label: 'Overview',
    description: 'Operational summary of citizen waste reports and collector workload.',
    icon: LayoutDashboard,
  },
  {
    id: 'admin-analytics',
    label: 'Analytics',
    description: 'Reporting trends, waste categories, priority distribution, hotspots, and collector metrics.',
    icon: BarChart3,
  },
  { id: 'admin-rewards', label: 'Reward Reviews', description: 'Review and correct reward events with an audit history.', icon: Award },
  {
    id: 'admin-reports',
    label: 'Reports',
    description: 'Search, review, verify, score priority, and assign incoming citizen waste reports.',
    icon: ClipboardList,
  },
  {
    id: 'admin-map',
    label: 'Report Map',
    description: 'Inspect reported waste locations by priority and status on the map.',
    icon: Map,
  },
  {
    id: 'admin-assignments',
    label: 'Assignments',
    description: 'View registered collectors, active workloads, and reports awaiting assignment.',
    icon: Truck,
  },
  { id: 'admin-workforce', label: 'Workforce Management', description: 'Manage teams, employees, coverage and workload.', icon: Users },
  { id: 'admin-dispatch', label: 'Dispatch Queue', description: 'Prioritize reports and coordinate team assignments.', icon: Truck },
  {
    id: 'admin-facilities',
    label: 'Facilities',
    description: 'Manage approved recycling centers, compost hubs, and drop-off locations.',
    icon: Building2,
    note: 'Facility records will be managed here in a later update.',
  },
  { id: 'admin-organizations', label: 'Organisations', description: 'Verify and manage municipal and NGO service areas.', icon: Building2 },
  {
    id: 'admin-settings',
    label: 'Account',
    description: 'Your signed-in administrator profile details.',
    icon: Settings,
    isAccount: true,
  },
];

export const getRoleNavigation = (role) => {
  if (role === 'admin') return ADMIN_NAV_ITEMS;
  if (role === 'organization') return ORGANIZATION_NAV_ITEMS;
  if (role === 'collector') return COLLECTOR_NAV_ITEMS;
  if (role === 'citizen') return CITIZEN_NAV_ITEMS;
  return [];
};
