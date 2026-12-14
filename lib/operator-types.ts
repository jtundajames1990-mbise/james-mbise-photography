import type {
  BookingStatus,
  CostUnit,
  ItineraryStatus,
  LibraryKind,
  QuoteResult,
  QuoteSettings,
  QuoteWarning,
  Role,
  TravelStyle,
  CostCategory,
} from "./operator-engine";
import type { CostInput } from "./operator-engine";

export type OperatorSettings = {
  currency: string;
  defaultCountry: string;
  defaultLanguage: string;
  proposalValidDays: number;
  depositDueDays: number;
  balanceDueDaysBeforeStart: number;
  autoConfirmOnAccept: boolean;
  requireDepositToConfirm: boolean;
  requestTravelerInfo: boolean;
  taxLabel: string;
  pricing: QuoteSettings;
};

export type Operator = {
  id: string;
  ownerEmail: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  country: string;
  logoUrl: string;
  brandColor: string;
  footerNote: string;
  settings: OperatorSettings;
  createdAt: string;
  updatedAt: string;
};

export type RolePermissions = {
  role: Role;
  view: boolean;
  write: boolean;
  issue: boolean;
  delete: boolean;
  manageMoney: boolean;
  manageTeam: boolean;
  manageSettings: boolean;
  manageLibrary: boolean;
};

export type Session = {
  signedIn: boolean;
  needsSetup: boolean;
  needsVerification?: boolean;
  identity: { email: string; name: string; emailVerified: boolean };
  operator?: Operator;
  membership?: { role: Role; memberId: string | null };
  permissions?: RolePermissions;
};

export type Member = {
  id: string;
  operatorId: string;
  uid: string | null;
  email: string;
  role: Role;
  status: "invited" | "active" | "revoked";
  createdAt: string;
  acceptedAt: string | null;
  updatedAt: string;
};

export type Client = {
  id: string;
  operatorId: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Activity = {
  id: string;
  title: string;
  description: string;
  startTime: string;
  durationMin: number;
  libraryItemId: string | null;
  optional: boolean;
  notes: string;
};

export type Day = {
  id: string;
  date: string;
  kind: "arrival" | "departure" | "explore" | "transfer" | "rest" | "custom";
  title: string;
  destination: string;
  route: string;
  from: string;
  to: string;
  description: string;
  startTime: string;
  endTime: string;
  accommodation: {
    name: string;
    type: string;
    roomType: string;
    mealPlan: string;
    libraryItemId: string | null;
  };
  meals: { breakfast: boolean; lunch: boolean; dinner: boolean; packedLunch: boolean };
  transport: {
    vehicle: string;
    vehicleLibraryId: string | null;
    guide: string;
    guideLibraryId: string | null;
    distanceKm: number;
    durationMin: number;
    notes: string;
  };
  activities: Activity[];
  optionalActivities: Activity[];
  parkVisits: string[];
  included: string[];
  excluded: string[];
  images: string[];
  travelerNotes: string;
  internalNotes: string;
};

export type CostItem = CostInput & {
  id: string;
  category: CostCategory;
  label: string;
  unit: CostUnit;
  qty: number;
  unitPrice: number;
  optional: boolean;
  supplier: string;
  notes: string;
  taxable: boolean;
  dayId: string | null;
};

export type ItineraryInclusions = {
  included: string[];
  excluded: string[];
  accommodation: string;
  transport: string;
  parkFees: string;
  activities: string;
};

export type ItineraryPolicies = {
  bookingConditions: string;
  paymentSchedule: string;
  cancellationPolicy: string;
  childPolicy: string;
  luggageGuidance: string;
  clothingGuidance: string;
  healthPreparation: string;
  importantNotes: string;
  emergencyContact: string;
};

export type OptionalActivity = {
  id: string;
  title: string;
  description: string;
  price: number;
};

export type Itinerary = {
  id: string;
  operatorId: string;
  reference: string;
  title: string;
  status: ItineraryStatus;
  clientId: string | null;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  adults: number;
  children: number;
  childrenAges: number[];
  startDate: string;
  endDate: string;
  daysCount: number;
  nightsCount: number;
  country: string;
  regions: string[];
  destinations: string[];
  travelStyle: TravelStyle;
  language: string;
  currency: string;
  introduction: string;
  internalNotes: string;
  highlights: string[];
  heroImage: string;
  rooms: number;
  singleRooms: number;
  vehicles: number;
  autoDates: boolean;
  requiresTravelerInfo: boolean;
  days: Day[];
  costs: CostItem[];
  pricing: QuoteSettings;
  inclusions: ItineraryInclusions;
  policies: ItineraryPolicies;
  optionalActivities: OptionalActivity[];
  quote: QuoteResult;
  summary: { clientTotal: number; costTotal: number; marginBp: number; deposit: number; balance: number; currency: string };
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  archived: boolean;
  issuedVersion: number | null;
  lastIssuedAt: string | null;
  acceptedAt: string | null;
  bookingId: string | null;
};

export type ItinerarySummary = {
  id: string;
  reference: string;
  title: string;
  status: ItineraryStatus;
  clientName: string;
  clientEmail: string;
  startDate: string;
  endDate: string;
  daysCount: number;
  nightsCount: number;
  adults: number;
  children: number;
  currency: string;
  destinations: string[];
  travelStyle: TravelStyle;
  clientTotal: number;
  costTotal: number;
  marginBp: number;
  deposit: number;
  balance: number;
  issuedVersion: number | null;
  updatedAt: string;
  createdAt: string;
  archived: boolean;
  bookingId: string | null;
};

export type LibraryItem = {
  id: string;
  operatorId: string;
  kind: LibraryKind;
  name: string;
  category: string;
  description: string;
  location: string;
  country: string;
  region: string;
  images: string[];
  durationMin: number;
  price: number;
  currency: string;
  supplier: string;
  included: string[];
  notes: string;
  availability: string;
  latitude: number | null;
  longitude: number | null;
  active: boolean;
  visibility: "private" | "marketplace";
  sourceItemId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Template = {
  id: string;
  operatorId: string;
  name: string;
  description: string;
  durationDays: number;
  travelStyle: TravelStyle;
  currency: string;
  days: Day[];
  costs: CostItem[];
  pricing: QuoteSettings;
  inclusions: ItineraryInclusions;
  policies: ItineraryPolicies;
  highlights: string[];
  heroImage: string;
  visibility: "private" | "marketplace";
  active: boolean;
  sourceItineraryId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProposalVersion = {
  id: string;
  operatorId: string;
  itineraryId: string;
  version: number;
  status: "issued" | "superseded" | "accepted" | "declined";
  totals: { currency: string; total: number; perPerson: number; deposit: number; balance: number };
  internal?: {
    costSubtotal: number;
    grossProfit: number;
    marginBp: number;
    costs: unknown[];
    settings: unknown;
  };
  validUntil: string;
  notes: string;
  createdAt: string;
  createdBy: string;
  acceptedAt: string | null;
  acceptedBy: string | null;
  declinedAt: string | null;
  declinedBy: string | null;
  snapshot?: PublicSnapshot;
};

export type ProposalLink = {
  id: string;
  versionId: string;
  tokenHint: string;
  expiresAt: string;
  revokedAt: string | null;
  status: "active" | "expired" | "revoked";
  viewCount: number;
  lastViewedAt: string | null;
  createdAt: string;
};

export type ProposalEvent = {
  id: string;
  type: "view" | "comment" | "change_requested" | "accepted" | "declined" | "travelers";
  versionId: string;
  actorName: string;
  message: string;
  createdAt: string;
};

export type Booking = {
  id: string;
  operatorId: string;
  itineraryId: string;
  versionId: string | null;
  reference: string;
  clientName: string;
  clientEmail: string;
  startDate: string;
  endDate: string;
  currency: string;
  total: number;
  deposit: number;
  balance: number;
  paidTotal: number;
  paymentStatus: "unpaid" | "deposit_due" | "part_paid" | "paid" | "refunded";
  status: BookingStatus;
  depositDueDate: string;
  balanceDueDate: string;
  confirmedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  history: Array<{ status: string; at: string; by: string; note: string }>;
  createdAt: string;
  updatedAt: string;
  itinerary?: {
    id: string;
    reference: string;
    title: string;
    startDate: string;
    endDate: string;
    daysCount: number;
    currency: string;
    destinations: string[];
    heroImage: string;
  } | null;
};

export type Payment = {
  id: string;
  bookingId: string;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  note: string;
  paidAt: string;
  status: "recorded" | "void";
  provider: string | null;
  createdBy: string;
  createdAt: string;
  voidReason?: string;
  voidedAt?: string;
};

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  referenceType: string | null;
  referenceId: string | null;
  status: "ready" | "read";
  createdAt: string;
  readAt: string | null;
};

export type DashboardData = {
  counts: {
    itineraries: number;
    drafts: number;
    ready: number;
    proposalsSent: number;
    clientApproved: number;
    confirmedBookings: number;
    upcoming: number;
    pendingPayments: number;
    quotedRevenue: number;
    conversion: number;
  };
  recent: ItinerarySummary[];
  currency: string;
};

export type PublicSnapshot = {
  version: number;
  reference: string;
  title: string;
  introduction: string;
  highlights: string[];
  travelStyle: string;
  language: string;
  country: string;
  regions: string[];
  heroImage: string;
  client: { name: string };
  adults: number;
  children: number;
  childrenAges: number[];
  startDate: string;
  endDate: string;
  daysCount: number;
  nightsCount: number;
  days: Array<{
    date: string;
    kind: string;
    title: string;
    destination: string;
    route: string;
    from: string;
    to: string;
    description: string;
    startTime: string;
    endTime: string;
    accommodation: { name: string; type: string; roomType: string; mealPlan: string };
    meals: { breakfast: boolean; lunch: boolean; dinner: boolean; packedLunch: boolean };
    transport: { vehicle: string; guide: string; distanceKm: number; durationMin: number; notes: string };
    activities: Array<{ title: string; description: string; startTime: string; durationMin: number; optional: boolean }>;
    optionalActivities: Array<{ title: string; description: string; startTime: string; durationMin: number; optional: boolean }>;
    parkVisits: string[];
    included: string[];
    excluded: string[];
    images: string[];
    travelerNotes: string;
  }>;
  optionalActivities: Array<{ title: string; description: string; price: number }>;
  inclusions: ItineraryInclusions;
  policies: ItineraryPolicies;
  pricing: {
    currency: string;
    total: number;
    perPerson: number;
    deposit: number;
    balance: number;
    taxes: QuoteSettings["taxes"];
    taxMode: "inclusive" | "exclusive";
    optionalServices: QuoteResult["optionalServices"];
    schedule: Array<{ label: string; amount: number; dueDate: string }>;
    conversion: QuoteResult["conversion"];
  };
  operator: {
    companyName: string;
    email: string;
    phone: string;
    website: string;
    address: string;
    logoUrl: string;
    brandColor: string;
    footerNote: string;
  };
  issuedAt: string;
  expiresAt: string;
  requiresTravelerInfo: boolean;
  paymentSettings: { depositDueDays: number; balanceDueDaysBeforeStart: number };
};

export type PublicProposal = {
  state: "active" | "accepted" | "declined" | "superseded" | "revoked";
  proposal: PublicSnapshot;
  version: number;
  expiresAt: string;
  requiresTravelerInfo: boolean;
  travelerInfoSubmitted: boolean;
  events: ProposalEvent[];
  booking: {
    id: string;
    status: BookingStatus;
    paymentStatus: string;
    total: number;
    currency: string;
    deposit: number;
    balance: number;
    depositDueDate: string;
    balanceDueDate: string;
    createdAt: string;
    confirmedAt: string | null;
    cancelledAt: string | null;
  } | null;
  acceptedAt: string | null;
  declinedAt: string | null;
};

export type ItineraryDetail = {
  itinerary: Itinerary;
  quote: QuoteResult;
  versions: ProposalVersion[];
  links: ProposalLink[];
  events: ProposalEvent[];
  booking: Booking | null;
};

export type BuilderWarnings = { warnings: QuoteWarning[] | Array<{ code: string; day?: number; message: string }> };
