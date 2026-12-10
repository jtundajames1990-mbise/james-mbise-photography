// Compares the invoice tax engine (server) with the admin preview (browser
// library) on fixed edge cases and a deterministic fuzz run. Run with the
// project-local Node: .tools/node-*/bin/node dev/invoice-tax-test.mjs
import { computeInvoice, moneyToMinor as serverMoneyToMinor } from "../functions/invoice-engine.mjs";
import { computePreview, moneyToMinor as clientMoneyToMinor } from "../lib/invoice-calc.ts";

const checks = [];
function expect(label, condition, detail = "") {
  checks.push({ label, ok: !!condition });
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${condition || !detail ? "" : ` — ${detail}`}`);
}

const canonical = (value) => JSON.stringify(value, Object.keys(value).sort());

function compare(label, items, { shipping = "0", discount = "0", settings }) {
  let server;
  let client;
  try {
    server = computeInvoice({
      items: items.map(({ unitPrice, ...rest }) => ({ ...rest, unitPrice })),
      shipping,
      discount,
      taxSettings: { ...settings, rateBp: settings.defaultRateBp },
    });
    client = computePreview(
      items.map((item, index) => ({
        id: `line-${index}`,
        description: item.description,
        detail: item.detail ?? "",
        quantity: String(item.quantity),
        unitPrice: item.unitPrice,
        taxable: item.taxable !== false,
        taxRateBp: item.taxRateBp ?? null,
        catalogProductId: null,
      })),
      { shipping, discount, taxSettings: settings },
    );
  } catch (error) {
    expect(`${label}: throws`, false, error?.message || String(error));
    return;
  }
  const serverAmounts = canonical(server.amounts);
  const clientAmounts = canonical(client.amounts);
  const lineShape = ({ id, description, detail, ...rest }) => canonical(rest);
  const serverLines = JSON.stringify(server.items.map(lineShape));
  const clientLines = JSON.stringify(client.lines.map(lineShape));
  const serverBreakdown = JSON.stringify(server.taxBreakdown);
  const clientBreakdown = JSON.stringify(client.taxBreakdown);
  expect(`${label}: amounts match`, serverAmounts === clientAmounts, `${serverAmounts} vs ${clientAmounts}`);
  expect(`${label}: lines match`, serverLines === clientLines, `${serverLines} vs ${clientLines}`);
  expect(`${label}: tax breakdown matches`, serverBreakdown === clientBreakdown, `${serverBreakdown} vs ${clientBreakdown}`);
}

const base = { inclusive: false, exempt: false, shippingTaxable: false, label: "VAT", defaultRateBp: 2000 };

compare("exclusive VAT 20%", [
  { description: "Matriarch", quantity: 2, unitPrice: "330.00", taxable: true },
], { settings: base });
{
  const result = computeInvoice({
    items: [{ description: "Matriarch", quantity: 2, unitPrice: "330.00" }],
    taxSettings: { ...base, rateBp: 2000 },
  });
  expect("exclusive VAT totals are exact",
    result.amounts.subtotalMinor === 66000 && result.amounts.taxMinor === 13200 && result.amounts.totalMinor === 79200,
    JSON.stringify(result.amounts));
}

compare("inclusive VAT 18%", [
  { description: "Field shirt", quantity: 1, unitPrice: "45000.00", taxable: true },
], { settings: { inclusive: true, exempt: false, shippingTaxable: false, label: "VAT", defaultRateBp: 1800 } });
{
  const result = computeInvoice({
    items: [{ description: "Field shirt", quantity: 1, unitPrice: "45000.00" }],
    taxSettings: { inclusive: true, exempt: false, shippingTaxable: false, label: "VAT", rateBp: 1800 },
  });
  expect("inclusive VAT is extracted, not added",
    result.amounts.totalMinor === 4500000 && result.amounts.taxMinor === 686441,
    JSON.stringify(result.amounts));
}

compare("discount allocation with rounding", [
  { description: "A", quantity: 1, unitPrice: "100.00", taxable: true },
  { description: "B", quantity: 1, unitPrice: "200.00", taxable: true },
], { discount: "50.00", settings: { ...base, defaultRateBp: 1000 } });

compare("mixed taxable, exempt and overridden rates", [
  { description: "Print", quantity: 1, unitPrice: "500.00", taxable: true, taxRateBp: 1900 },
  { description: "Licence", quantity: 1, unitPrice: "250.00", taxable: false },
  { description: "Gift card", quantity: 2, unitPrice: "75.00", taxable: true, taxRateBp: 0 },
], { shipping: "20.00", settings: { inclusive: true, exempt: false, shippingTaxable: true, label: "VAT", defaultRateBp: 1800 } });

compare("tax-exempt invoice", [
  { description: "Export print", quantity: 1, unitPrice: "900.00", taxable: true },
], { settings: { inclusive: false, exempt: true, shippingTaxable: true, label: "VAT", defaultRateBp: 1800 } });

expect("money parser rejects three decimals", clientMoneyToMinor("1.234") === null && serverMoneyToMinor("1.234") === null);
expect("money parser rejects negatives", clientMoneyToMinor("-1") === null && serverMoneyToMinor("-1") === null);
expect("money parser matches on decimals", clientMoneyToMinor("1234.56") === 123456 && serverMoneyToMinor("1234.56") === 123456);
expect("money parser matches on whole amounts", clientMoneyToMinor("120") === 12000 && serverMoneyToMinor(120) === 12000);

// Deterministic fuzz: same inputs, same outputs.
let seed = 42;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const rates = [0, 500, 1800, 1900, 2000, 7500];
let fuzzFailures = 0;
for (let run = 0; run < 400; run += 1) {
  const count = 1 + Math.floor(random() * 5);
  const items = [];
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const unitMinor = Math.floor(random() * 500_00);
    const quantity = 1 + Math.floor(random() * 4);
    total += unitMinor * quantity;
    items.push({
      description: `Line ${index}`,
      detail: random() > 0.5 ? "Detail" : "",
      quantity,
      unitPrice: (unitMinor / 100).toFixed(2),
      taxable: random() > 0.25,
      taxRateBp: random() > 0.5 ? null : rates[Math.floor(random() * rates.length)],
    });
  }
  const discountMinor = Math.floor(random() * Math.min(total, 5000));
  const settings = {
    inclusive: random() > 0.5,
    exempt: random() > 0.9,
    shippingTaxable: random() > 0.5,
    label: "VAT",
    defaultRateBp: rates[Math.floor(random() * rates.length)],
  };
  const shippingMinor = Math.floor(random() * 3000);
  const server = computeInvoice({
    items,
    shipping: (shippingMinor / 100).toFixed(2),
    discount: (discountMinor / 100).toFixed(2),
    taxSettings: { ...settings, rateBp: settings.defaultRateBp },
  });
  const client = computePreview(
    items.map((item, index) => ({
      id: `fuzz-${index}`,
      description: item.description,
      detail: item.detail,
      quantity: String(item.quantity),
      unitPrice: item.unitPrice,
      taxable: item.taxable,
      taxRateBp: item.taxRateBp,
      catalogProductId: null,
    })),
    { shipping: (shippingMinor / 100).toFixed(2), discount: (discountMinor / 100).toFixed(2), taxSettings: settings },
  );
  if (JSON.stringify(server.amounts) !== JSON.stringify(client.amounts)) {
    fuzzFailures += 1;
    if (fuzzFailures <= 3) console.log("FUZZ AMOUNT", run, server.amounts, client.amounts);
  }
  const strip = (lines) => JSON.stringify(lines.map(({ id, description, detail, ...rest }) => canonical(rest)));
  if (strip(server.items) !== strip(client.lines)) {
    fuzzFailures += 1;
    if (fuzzFailures <= 3) console.log("FUZZ LINES", run, strip(server.items), strip(client.lines));
  }
  if (JSON.stringify(server.taxBreakdown) !== JSON.stringify(client.taxBreakdown)) {
    fuzzFailures += 1;
    if (fuzzFailures <= 3) console.log("FUZZ TAX", run, server.taxBreakdown, client.taxBreakdown);
  }
}
expect("400-case fuzz: server and preview agree", fuzzFailures === 0, `${fuzzFailures} mismatches`);

const failed = checks.filter((check) => !check.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
if (failed) process.exit(1);
