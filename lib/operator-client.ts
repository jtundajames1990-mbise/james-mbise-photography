import { authPatchJson, authPostJson, authRequestJson, postJson, requestJson } from "./api";
import { firebaseIdToken } from "./firebase";
import type {
  Booking,
  Client,
  DashboardData,
  Itinerary,
  ItineraryDetail,
  ItinerarySummary,
  LibraryItem,
  Member,
  Notification,
  Operator,
  Payment,
  ProposalLink,
  ProposalVersion,
  PublicProposal,
  Session,
  Template,
} from "./operator-types";
import type { QuoteResult, QuoteWarning } from "./operator-engine";

type Json = Record<string, unknown>;

export async function readSession(): Promise<Session | null> {
  const token = await firebaseIdToken();
  if (!token) return null;
  const data = await authRequestJson("/api/operator/session");
  return data as unknown as Session;
}

export function createWorkspace(payload: {
  companyName: string;
  contactName?: string;
  phone?: string;
  website?: string;
  address?: string;
  country?: string;
  currency?: string;
}) {
  return authPostJson("/api/operator/setup", payload) as Promise<Json & Session>;
}

export function updateProfile(payload: Partial<Operator>) {
  return authPatchJson("/api/operator/profile", payload) as Promise<Json & { operator: Operator }>;
}

export function updateSettings(payload: Partial<Operator["settings"]>) {
  return authPatchJson("/api/operator/settings", payload) as Promise<Json & { operator: Operator }>;
}

export function loadDashboard() {
  return authRequestJson("/api/operator/dashboard") as Promise<Json & DashboardData>;
}

export function loadNotifications() {
  return authRequestJson("/api/operator/notifications") as Promise<Json & { notifications: Notification[]; unread: number }>;
}

export function markNotificationRead(id: string) {
  return authPatchJson(`/api/operator/notifications/${id}`, {}) as Promise<Json>;
}

export function markAllNotificationsRead() {
  return authPostJson("/api/operator/notifications/read-all", {}) as Promise<Json>;
}

export function loadClients(query = "") {
  return authRequestJson(`/api/operator/clients${query ? `?q=${encodeURIComponent(query)}` : ""}`) as Promise<Json & { clients: Client[] }>;
}

export function createClient(payload: Partial<Client>) {
  return authPostJson("/api/operator/clients", payload) as Promise<Json & { client: Client }>;
}

export function updateClient(id: string, payload: Partial<Client>) {
  return authPatchJson(`/api/operator/clients/${id}`, payload) as Promise<Json & { client: Client }>;
}

export type ItineraryFilters = {
  q?: string;
  status?: string;
  destination?: string;
  from?: string;
  to?: string;
  min?: string;
  max?: string;
  sort?: string;
  page?: number;
  limit?: number;
};

export function loadItineraries(filters: ItineraryFilters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== "") params.set(key, String(value));
  });
  const query = params.toString();
  return authRequestJson(`/api/operator/itineraries${query ? `?${query}` : ""}`) as Promise<Json & {
    itineraries: ItinerarySummary[];
    total: number;
    page: number;
    pages: number;
    limit: number;
  }>;
}

export function createItinerary(payload: Partial<Itinerary>) {
  return authPostJson("/api/operator/itineraries", payload) as Promise<Json & {
    itinerary: Itinerary;
    quote: QuoteResult;
    warnings: QuoteWarning[];
  }>;
}

export function loadItinerary(id: string) {
  return authRequestJson(`/api/operator/itineraries/${id}`) as Promise<Json & ItineraryDetail>;
}

export function updateItinerary(id: string, payload: Partial<Itinerary> & { days?: unknown[]; costs?: unknown[] }) {
  return authPatchJson(`/api/operator/itineraries/${id}`, payload) as Promise<Json & {
    itinerary: Itinerary;
    quote: QuoteResult;
    warnings: QuoteWarning[];
  }>;
}

export function duplicateItinerary(id: string) {
  return authPostJson(`/api/operator/itineraries/${id}/duplicate`, {}) as Promise<Json & { itinerary: Itinerary }>;
}

export function archiveItinerary(id: string) {
  return authRequestJson(`/api/operator/itineraries/${id}`, { method: "DELETE" }) as Promise<Json>;
}

export function saveAsTemplate(id: string, payload: { name: string; description?: string; visibility?: string }) {
  return authPostJson(`/api/operator/itineraries/${id}/save-template`, payload) as Promise<Json & { template: Template }>;
}

export function issueProposal(id: string, payload: { validDays?: number; message?: string }) {
  return authPostJson(`/api/operator/itineraries/${id}/issue`, payload) as Promise<Json & {
    version: ProposalVersion;
    link: { id: string; url: string; expiresAt: string; tokenHint: string };
    token: string;
  }>;
}

export function loadProposalVersion(id: string, versionId: string) {
  return authRequestJson(`/api/operator/itineraries/${id}/proposals/${versionId}`) as Promise<Json & {
    version: ProposalVersion;
    links: ProposalLink[];
    events: import("./operator-types").ProposalEvent[];
  }>;
}

export function reissueProposalLink(id: string, versionId: string, validDays: number) {
  return authPostJson(`/api/operator/itineraries/${id}/proposals/${versionId}/link`, { validDays }) as Promise<Json & {
    link: { id: string; url: string; expiresAt: string; tokenHint: string };
    token: string;
  }>;
}

export function revokeProposalLink(id: string) {
  return authPostJson(`/api/operator/links/${id}/revoke`, {}) as Promise<Json>;
}

export function logDocument(id: string, payload: { kind: string; mode?: string; versionId?: string | null }) {
  return authPostJson(`/api/operator/itineraries/${id}/documents`, payload) as Promise<Json>;
}

export function loadLibrary(query = "", kind = "") {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (kind) params.set("kind", kind);
  const suffix = params.toString();
  return authRequestJson(`/api/operator/library${suffix ? `?${suffix}` : ""}`) as Promise<Json & {
    items: LibraryItem[];
    marketplace: LibraryItem[];
  }>;
}

export function createLibraryItem(payload: Partial<LibraryItem>) {
  return authPostJson("/api/operator/library", payload) as Promise<Json & { item: LibraryItem }>;
}

export function updateLibraryItem(id: string, payload: Partial<LibraryItem>) {
  return authPatchJson(`/api/operator/library/${id}`, payload) as Promise<Json & { item: LibraryItem }>;
}

export function archiveLibraryItem(id: string) {
  return authRequestJson(`/api/operator/library/${id}`, { method: "DELETE" }) as Promise<Json>;
}

export function copyLibraryItem(id: string) {
  return authPostJson(`/api/operator/library/${id}/copy`, {}) as Promise<Json & { item: LibraryItem }>;
}

export function loadTemplates() {
  return authRequestJson("/api/operator/templates") as Promise<Json & {
    templates: Template[];
    marketplace: Template[];
  }>;
}

export function loadTemplate(id: string) {
  return authRequestJson(`/api/operator/templates/${id}`) as Promise<Json & { template: Template; owned: boolean }>;
}

export function createTemplate(payload: { name: string; description?: string }) {
  return authPostJson("/api/operator/templates", payload) as Promise<Json & { template: Template }>;
}

export function updateTemplate(id: string, payload: Partial<Template>) {
  return authPatchJson(`/api/operator/templates/${id}`, payload) as Promise<Json & { template: Template }>;
}

export function archiveTemplate(id: string) {
  return authRequestJson(`/api/operator/templates/${id}`, { method: "DELETE" }) as Promise<Json>;
}

export function copyTemplate(id: string) {
  return authPostJson(`/api/operator/templates/${id}/copy`, {}) as Promise<Json & { template: Template }>;
}

export function createItineraryFromTemplate(id: string, payload: {
  startDate: string;
  endDate?: string;
  title?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  adults?: number;
  children?: number;
  childrenAges?: number[];
}) {
  return authPostJson(`/api/operator/templates/${id}/create-itinerary`, payload) as Promise<Json & {
    itinerary: Itinerary;
    quote: QuoteResult;
    warnings: QuoteWarning[];
  }>;
}

export function loadBookings(status = "") {
  return authRequestJson(`/api/operator/bookings${status ? `?status=${encodeURIComponent(status)}` : ""}`) as Promise<Json & {
    bookings: Booking[];
  }>;
}

export function loadBooking(id: string) {
  return authRequestJson(`/api/operator/bookings/${id}`) as Promise<Json & {
    booking: Booking;
    payments: Payment[];
    itinerary: Itinerary | null;
  }>;
}

export function updateBookingStatus(id: string, payload: { status: string; note?: string; reason?: string }) {
  return authPatchJson(`/api/operator/bookings/${id}`, payload) as Promise<Json & { booking: Booking }>;
}

export function recordPayment(id: string, payload: {
  amount: number;
  method: string;
  reference?: string;
  note?: string;
  paidAt?: string;
}) {
  return authPostJson(`/api/operator/bookings/${id}/payments`, payload) as Promise<Json & {
    payment: Payment;
    booking: Booking;
  }>;
}

export function voidPayment(bookingId: string, paymentId: string, reason: string) {
  return authPostJson(`/api/operator/bookings/${bookingId}/payments/${paymentId}/void`, { reason }) as Promise<Json & {
    booking: Booking;
  }>;
}

export function createPaymentLink(id: string) {
  return authPostJson(`/api/operator/bookings/${id}/payment-link`, {}) as Promise<Json>;
}

export function loadTeam() {
  return authRequestJson("/api/operator/team") as Promise<Json & { members: Member[] }>;
}

export function inviteMember(payload: { email: string; role: string }) {
  return authPostJson("/api/operator/team", payload) as Promise<Json & { member: Member }>;
}

export function updateMember(id: string, payload: { role?: string; status?: string }) {
  return authPatchJson(`/api/operator/team/${id}`, payload) as Promise<Json & { member: Member }>;
}

export function loadAudit() {
  return authRequestJson("/api/operator/audit") as Promise<Json & {
    entries: Array<{
      id: string;
      actorEmail: string | null;
      action: string;
      entityType: string;
      entityId: string | null;
      createdAt: string;
    }>;
  }>;
}

export async function loadPublicProposal(token: string) {
  const data = await requestJson(`/api/proposals/${encodeURIComponent(token)}`);
  return data as unknown as Json & PublicProposal;
}

export function publicProposalAction(
  token: string,
  action: "view" | "change-request" | "accept" | "decline" | "comment" | "travelers",
  payload: Record<string, unknown>,
) {
  return postJson(`/api/proposals/${encodeURIComponent(token)}/${action}`, payload);
}
