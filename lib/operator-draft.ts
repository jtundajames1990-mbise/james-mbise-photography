import type { Activity, CostItem, Day, Itinerary, ItineraryPolicies } from "./operator-types";
import { dayDate, deriveDuration } from "./operator-engine";
import type { QuoteResult } from "./operator-engine";

export function uid() {
  return crypto.randomUUID();
}

export function emptyActivity(): Activity {
  return {
    id: uid(),
    title: "",
    description: "",
    startTime: "",
    durationMin: 0,
    libraryItemId: null,
    optional: false,
    notes: "",
  };
}

export function emptyDay(date = ""): Day {
  return {
    id: uid(),
    date,
    kind: "explore",
    title: "",
    destination: "",
    route: "",
    from: "",
    to: "",
    description: "",
    startTime: "",
    endTime: "",
    accommodation: { name: "", type: "", roomType: "", mealPlan: "", libraryItemId: null },
    meals: { breakfast: false, lunch: false, dinner: false, packedLunch: false },
    transport: {
      vehicle: "",
      vehicleLibraryId: null,
      guide: "",
      guideLibraryId: null,
      distanceKm: 0,
      durationMin: 0,
      notes: "",
    },
    activities: [],
    optionalActivities: [],
    parkVisits: [],
    included: [],
    excluded: [],
    images: [],
    travelerNotes: "",
    internalNotes: "",
  };
}

export function ensureDuration(days: Day[], startDate: string, endDate: string, autoDates: boolean): Day[] {
  const duration = deriveDuration(startDate, endDate);
  const count = duration.valid ? duration.days : Math.max(1, days.length);
  const next = days.slice(0, count).map((day, index) => {
    const date = autoDates ? dayDate(startDate, index) : day.date || dayDate(startDate, index);
    if (date === day.date) return day;
    return { ...day, date };
  });
  while (next.length < count) {
    next.push(emptyDay(autoDates ? dayDate(startDate, next.length) : dayDate(startDate, next.length)));
  }
  return next;
}

export function emptyCost(dayId: string | null = null): CostItem {
  return {
    id: uid(),
    category: "accommodation",
    label: "",
    unit: "per_trip",
    qty: 1,
    unitPrice: 0,
    optional: false,
    supplier: "",
    notes: "",
    taxable: true,
    dayId,
  };
}

export function readinessIssues(itinerary: Itinerary, quote: QuoteResult): string[] {
  const issues: string[] = [];
  if (!itinerary.clientName.trim()) issues.push("Add the client name.");
  if (!itinerary.clientEmail.trim() && !itinerary.clientPhone.trim()) {
    issues.push("Add a client email or phone.");
  }
  if (!itinerary.startDate || !itinerary.endDate) issues.push("Set the travel dates.");
  if (!itinerary.days.length) issues.push("Add at least one day.");
  if (itinerary.days.some((day) => !day.title.trim())) issues.push("Give every day a title.");
  if (!itinerary.costs.length) issues.push("Add at least one cost item.");
  if (!(quote.clientTotal > 0)) issues.push("The client price must be greater than zero.");
  return issues;
}

export type DayWarning = { code: string; day?: number; message: string };

export function dayWarnings(days: Day[], startDate: string, endDate: string): DayWarning[] {
  const warnings: DayWarning[] = [];
  const seenDates = new Set<string>();
  let previousTo = "";
  days.forEach((day, index) => {
    const number = index + 1;
    if (!day.title.trim()) warnings.push({ code: "day_title", day: number, message: `Day ${number} needs a title.` });
    if (!day.date) warnings.push({ code: "day_date", day: number, message: `Day ${number} has no date.` });
    if (day.date && (day.date < startDate || day.date > endDate)) {
      warnings.push({ code: "day_outside_range", day: number, message: `Day ${number} falls outside the trip dates.` });
    }
    if (day.date && seenDates.has(day.date)) warnings.push({ code: "day_duplicate_date", day: number, message: `Day ${number} shares a date with another day.` });
    if (day.date) seenDates.add(day.date);
    if (day.kind !== "rest" && index > 0 && previousTo && day.from && day.from.toLowerCase() !== previousTo.toLowerCase()) {
      warnings.push({ code: "route_gap", day: number, message: `Day ${number} starts in ${day.from} but the previous overnight was ${previousTo}.` });
    }
    if (day.to) previousTo = day.to;
    else if (day.accommodation.name) previousTo = day.accommodation.name;
    if (index < days.length - 1 && !day.accommodation.name && day.kind !== "rest") {
      warnings.push({ code: "day_accommodation", day: number, message: `Day ${number} has no overnight accommodation.` });
    }
    if (day.transport.distanceKm > 0 && !day.transport.vehicle) {
      warnings.push({ code: "day_vehicle", day: number, message: `Day ${number} records a driving distance without a vehicle.` });
    }
  });
  return warnings;
}

export function blankPolicies(): ItineraryPolicies {
  return {
    bookingConditions: "",
    paymentSchedule: "",
    cancellationPolicy: "",
    childPolicy: "",
    luggageGuidance: "",
    clothingGuidance: "",
    healthPreparation: "",
    importantNotes: "",
    emergencyContact: "",
  };
}

export function cloneDay(day: Day): Day {
  return {
    ...day,
    id: uid(),
    activities: day.activities.map((activity) => ({ ...activity, id: uid() })),
    optionalActivities: day.optionalActivities.map((activity) => ({ ...activity, id: uid() })),
    parkVisits: [...day.parkVisits],
    included: [...day.included],
    excluded: [...day.excluded],
    images: [...day.images],
    internalNotes: "",
  };
}
