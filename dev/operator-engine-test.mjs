// Run with: node --test dev/operator-engine-test.mjs
// Verifies the itinerary arithmetic against hand-computed results and checks
// that the browser mirror and the Function engine return identical quotes.
import test from "node:test";
import assert from "node:assert/strict";
import {
  computeQuote as serverQuote,
  deriveDuration as serverDuration,
  dayDate as serverDayDate,
  makeReference,
  paymentStatusFor,
  bookingTransitionAllowed,
  rolePermissions,
} from "../functions/operator-engine.mjs";
import {
  computeQuote as clientQuote,
  deriveDuration as clientDuration,
  dayDate as clientDayDate,
  paymentStatusFor as clientPaymentStatus,
  bookingTransitionAllowed as clientTransition,
  rolePermissions as clientPermissions,
} from "../lib/operator-engine.ts";

const baseCosts = [
  { id: "a", category: "accommodation", label: "Lodge", unit: "per_room_night", qty: 1, unitPrice: 200 },
  { id: "b", category: "park_fees", label: "Park fees", unit: "per_adult", qty: 1, unitPrice: 100 },
  { id: "c", category: "vehicle", label: "Land Cruiser", unit: "per_vehicle_day", qty: 1, unitPrice: 50 },
  { id: "d", category: "meals", label: "Meals", unit: "per_person", qty: 1, unitPrice: 20 },
];

test("classic three-day private safari validates hand-computed totals", () => {
  const quote = serverQuote({
    currency: "usd",
    adults: 2,
    children: 0,
    days: 3,
    nights: 2,
    rooms: 1,
    vehicles: 1,
    costs: baseCosts,
    pricing: {
      mode: "markup",
      markupBp: 2500,
      taxMode: "exclusive",
      taxes: [{ id: "t", label: "VAT", kind: "percent", rateBp: 1800 }],
      deposit: { kind: "percent", valueBp: 2000 },
    },
  });
  assert.equal(quote.currency, "USD");
  assert.equal(quote.costSubtotal, 790);
  assert.equal(quote.sellingBeforeDiscount, 987.5);
  assert.equal(quote.taxesTotal, 177.75);
  assert.equal(quote.clientTotal, 1165.25);
  assert.equal(quote.depositAmount, 233.05);
  assert.equal(quote.balanceDue, 932.2);
  assert.equal(quote.grossProfit, 197.5);
  assert.equal(quote.marginBp, 2000);
  assert.equal(quote.markupBpActual, 2500);
  assert.equal(quote.sellingPerTraveler, 582.63);
  assert.equal(quote.costPerTraveler, 395);
});

test("margin mode, inclusive tax, discount, rounding and deposits compose correctly", () => {
  const quote = serverQuote({
    currency: "USD",
    adults: 2,
    children: 1,
    rooms: 2,
    days: 4,
    nights: 3,
    vehicles: 1,
    costs: [
      { id: "a", category: "accommodation", label: "Camp", unit: "per_room_night", qty: 1, unitPrice: 100 },
      { id: "b", category: "meals", label: "Meals", unit: "per_person", qty: 1, unitPrice: 100 },
      { id: "c", category: "park_fees", label: "Child fee", unit: "per_child", qty: 1, unitPrice: 80 },
      { id: "d", category: "activities", label: "Balloon add-on", unit: "per_group", qty: 1, unitPrice: 300, optional: true },
    ],
    pricing: {
      mode: "margin",
      marginBp: 2000,
      childFactorBp: 5000,
      taxMode: "inclusive",
      taxes: [{ id: "t", label: "VAT", kind: "percent", rateBp: 1000 }],
      discount: { kind: "percent", valueBp: 500, label: "Early booking" },
      deposit: { kind: "fixed", amount: 125 },
      rounding: "nearest_10",
    },
  });
  // rooms 2 x nights 3 x 100 = 600; meals (2 + 0.5) x 100 = 250;
  // child fee 1 x 80 = 80; balloon excluded from base. Cost = 930.
  assert.equal(quote.costSubtotal, 930);
  assert.equal(quote.sellingBeforeDiscount, 1162.5);
  assert.equal(quote.discountAmount, 58.13);
  assert.equal(quote.sellingAfterDiscount, 1104.37);
  assert.equal(quote.taxesTotal, 110.44);
  assert.equal(quote.clientTotal, 1100); // inclusive price, rounded to nearest 10
  assert.equal(quote.revenueBeforeTax, 989.56);
  assert.equal(quote.grossProfit, 59.56);
  assert.equal(quote.depositAmount, 125);
  assert.equal(quote.balanceDue, 975);
  assert.equal(quote.optionalServices.length, 1);
  assert.equal(quote.optionalServices[0].price, 375);
  assert.ok(quote.warnings.some((warning) => warning.code === "margin" || warning.code === "loss") === false);
});

test("price override recalculates profit and warns when below cost", () => {
  const quote = serverQuote({
    currency: "USD",
    adults: 2,
    days: 2,
    nights: 1,
    rooms: 1,
    vehicles: 1,
    costs: [{ id: "a", category: "accommodation", label: "Lodge", unit: "per_trip", qty: 1, unitPrice: 500 }],
    pricing: {
      mode: "markup",
      markupBp: 3000,
      taxMode: "exclusive",
      taxes: [{ id: "t", label: "Levy", kind: "fixed", amount: 50 }],
      override: { total: 400, reason: "Returning client", by: "owner", at: "2026-01-01T00:00:00.000Z" },
    },
  });
  assert.equal(quote.clientTotal, 400);
  assert.equal(quote.revenueBeforeTax, 350);
  assert.equal(quote.grossProfit, -150);
  assert.ok(quote.warnings.some((warning) => warning.code === "override_loss"));
});

test("date maths treats arrival and departure days inclusively", () => {
  assert.deepEqual(serverDuration("2027-03-01", "2027-03-07"), { days: 7, nights: 6, valid: true });
  assert.deepEqual(serverDuration("2027-03-07", "2027-03-01"), { days: 0, nights: 0, valid: false });
  assert.equal(serverDayDate("2027-03-01", 3), "2027-03-04");
  assert.equal(serverDayDate("2026-12-30", 3), "2027-01-02");
  assert.deepEqual(clientDuration("2027-03-01", "2027-03-07"), serverDuration("2027-03-01", "2027-03-07"));
  assert.equal(clientDayDate("2026-12-30", 3), serverDayDate("2026-12-30", 3));
});

test("references are unguessable and formatted", () => {
  const seen = new Set();
  for (let index = 0; index < 200; index += 1) {
    const reference = makeReference("safari");
    assert.match(reference, /^SAFA-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    seen.add(reference);
  }
  assert.ok(seen.size > 190);
});

test("booking and payment workflow rules", () => {
  assert.equal(paymentStatusFor(1000, 200, 0), "deposit_due");
  assert.equal(paymentStatusFor(1000, 0, 0), "unpaid");
  assert.equal(paymentStatusFor(1000, 200, 200), "part_paid");
  assert.equal(paymentStatusFor(1000, 200, 1000), "paid");
  assert.equal(paymentStatusFor(0, 0, 0), "paid");
  assert.equal(bookingTransitionAllowed("pending", "confirmed"), true);
  assert.equal(bookingTransitionAllowed("pending", "completed"), false);
  assert.equal(bookingTransitionAllowed("confirmed", "completed"), true);
  assert.equal(bookingTransitionAllowed("completed", "cancelled"), false);
  assert.equal(clientTransition("pending", "completed"), bookingTransitionAllowed("pending", "completed"));
  assert.equal(rolePermissions("viewer").write, false);
  assert.equal(rolePermissions("agent").write, true);
  assert.equal(rolePermissions("manager").manageMoney, true);
  assert.equal(rolePermissions("manager").manageTeam, false);
  assert.equal(rolePermissions("owner").manageTeam, true);
  assert.deepEqual(clientPermissions("manager"), rolePermissions("manager"));
});

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test("browser and server engines remain byte-identical across 300 random quotes", () => {
  const random = seededRandom(20261214);
  const categories = ["accommodation", "park_fees", "vehicle", "guide", "meals", "activities", "transfers", "other"];
  const units = ["per_person", "per_adult", "per_child", "per_room_night", "per_single_room_night", "per_vehicle_day", "per_activity", "per_group", "per_trip", "custom"];
  for (let iteration = 0; iteration < 300; iteration += 1) {
    const costs = Array.from({ length: 1 + Math.floor(random() * 8) }, (_, index) => ({
      id: `c${index}`,
      category: categories[Math.floor(random() * categories.length)],
      label: `Line ${index}`,
      unit: units[Math.floor(random() * units.length)],
      qty: Math.floor(random() * 4),
      unitPrice: Math.round(random() * 50000) / 100,
      optional: random() < 0.2,
    }));
    const input = {
      currency: ["USD", "EUR", "TZS", "GBP"][Math.floor(random() * 4)],
      adults: Math.floor(random() * 8),
      children: Math.floor(random() * 5),
      days: 1 + Math.floor(random() * 14),
      nights: Math.floor(random() * 14),
      rooms: Math.floor(random() * 5),
      singleRooms: Math.floor(random() * 3),
      vehicles: Math.floor(random() * 3),
      costs,
      pricing: {
        mode: random() < 0.5 ? "markup" : "margin",
        markupBp: Math.floor(random() * 6000),
        marginBp: Math.floor(random() * 6000),
        childFactorBp: Math.floor(random() * 10001),
        taxMode: random() < 0.5 ? "exclusive" : "inclusive",
        taxes: Array.from({ length: Math.floor(random() * 3) }, (_, index) => ({
          id: `t${index}`,
          label: "Tax",
          kind: ["percent", "fixed", "per_person"][Math.floor(random() * 3)],
          rateBp: Math.floor(random() * 3000),
          amount: Math.round(random() * 10000) / 100,
        })),
        discount: random() < 0.4
          ? { kind: random() < 0.5 ? "percent" : "fixed", valueBp: Math.floor(random() * 3000), amount: Math.round(random() * 30000) / 100 }
          : { kind: "none" },
        deposit: random() < 0.5
          ? { kind: "percent", valueBp: Math.floor(random() * 8000) }
          : { kind: "fixed", amount: Math.round(random() * 30000) / 100 },
        rounding: ["none", "nearest", "nearest_5", "nearest_10", "up"][Math.floor(random() * 5)],
        override: random() < 0.15
          ? { total: Math.round(random() * 80000) / 100, reason: random() < 0.8 ? "Agreed" : "", by: "x", at: "2026-01-01" }
          : null,
        conversion: random() < 0.2 ? { from: "USD", to: "EUR", rate: 0.92, asOf: "2026-01-01" } : null,
      },
    };
    const server = serverQuote(input);
    const client = clientQuote(input);
    assert.deepEqual(client, server, `quote mismatch at iteration ${iteration}`);
  }
});

test("payment and transition helpers stay in step with the browser", () => {
  assert.equal(clientPaymentStatus(1000, 200, 0), paymentStatusFor(1000, 200, 0));
  assert.equal(clientPaymentStatus(0, 0, 0), paymentStatusFor(0, 0, 0));
});
