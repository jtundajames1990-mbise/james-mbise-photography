import { useMemo, useState } from "react";
import { Library, Plus, Trash2 } from "lucide-react";
import type { CostItem, Day, LibraryItem } from "@/lib/operator-types";
import type { QuoteResult, QuoteSettings } from "@/lib/operator-engine";
import { COST_CATEGORIES, COST_UNITS } from "@/lib/operator-engine";
import { labelize, money, percent } from "@/lib/operator-format";
import { Field, Notice, btnGhost, btnOutlineLight, inputClass, selectClass } from "./ui";
import { LibraryPicker } from "./LibraryPicker";
import { emptyCost } from "@/lib/operator-draft";

const LIBRARY_CATEGORY: Record<string, string> = {
  destination: "other",
  activity: "activities",
  accommodation: "accommodation",
  transport: "transfers",
  vehicle: "vehicle",
  guide: "guide",
  experience: "activities",
};

function Metric({ label, value, detail, accent = false }: { label: string; value: string; detail?: string; accent?: boolean }) {
  return (
    <div className={`border p-3 ${accent ? "border-forest bg-forest text-ivory" : "border-border bg-white"}`}>
      <p className={`label-caps text-[0.6rem] ${accent ? "text-ivory/70" : "text-muted-foreground"}`}>{label}</p>
      <p className="mt-1.5 font-display text-2xl leading-none tabular-nums">{value}</p>
      {detail ? <p className={`mt-1.5 text-[0.68rem] leading-relaxed ${accent ? "text-ivory/70" : "text-muted-foreground"}`}>{detail}</p> : null}
    </div>
  );
}

export function PricingPanel({
  quote,
  currency,
  costs,
  pricing,
  days,
  library,
  readOnly,
  onCostsChange,
  onPricingChange,
}: {
  quote: QuoteResult;
  currency: string;
  costs: CostItem[];
  pricing: QuoteSettings;
  days: Day[];
  library: LibraryItem[];
  readOnly: boolean;
  onCostsChange: (costs: CostItem[]) => void;
  onPricingChange: (pricing: QuoteSettings) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const patchSettings = (patch: Partial<QuoteSettings>) => onPricingChange({ ...pricing, ...patch });
  const patchCost = (id: string, patch: Partial<CostItem>) =>
    onCostsChange(costs.map((cost) => (cost.id === id ? { ...cost, ...patch } : cost)));
  const lineTotal = useMemo(() => new Map(quote.costs.map((line) => [line.id, line.total])), [quote]);

  const addFromLibrary = (item: LibraryItem) => {
    onCostsChange([
      ...costs,
      {
        ...emptyCost(),
        label: item.name,
        category: (LIBRARY_CATEGORY[item.kind] || "other") as CostItem["category"],
        unitPrice: item.price || 0,
        supplier: item.supplier || "",
        notes: "Confirm the current supplier price before issuing.",
        taxable: true,
      },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Client total" value={money(quote.clientTotal, currency)} detail={`${money(quote.sellingPerTraveler, currency)} per traveller`} accent />
        <Metric label="Trip cost" value={money(quote.costSubtotal, currency)} detail="Internal only" />
        <Metric label="Gross profit" value={money(quote.grossProfit, currency)} detail={`${percent(quote.marginBp)} margin · ${percent(quote.markupBpActual)} markup`} />
        <Metric label="Deposit / balance" value={`${money(quote.depositAmount, currency)}`} detail={`${money(quote.balanceDue, currency)} due later`} />
      </div>

      {quote.warnings.length ? (
        <Notice tone="warning">
          <ul className="list-inside list-disc space-y-1">
            {quote.warnings.map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message}</li>)}
          </ul>
        </Notice>
      ) : null}

      <section className="border border-border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <p className="label-caps text-muted-foreground">Cost items</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Supplier prices enter here. They stay internal.</p>
          </div>
          {!readOnly ? (
            <div className="flex flex-wrap gap-1">
              <button type="button" className={btnGhost} onClick={() => setPickerOpen(true)}><Library className="size-3.5" /> From library</button>
              <button type="button" className={btnOutlineLight} onClick={() => onCostsChange([...costs, emptyCost()])}><Plus className="size-4" /> Add cost</button>
            </div>
          ) : null}
        </div>

        {costs.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">No costs yet. Add each supplier cost so the quote is built from real figures.</p>
        ) : (
          <ul className="divide-y divide-border">
            {costs.map((cost, index) => {
              const day = days.find((item) => item.id === cost.dayId);
              const open = expanded === cost.id;
              return (
                <li key={cost.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field label={`Cost ${index + 1}`}>
                        <input className={inputClass} value={cost.label} disabled={readOnly} placeholder="What is being paid for" onChange={(event) => patchCost(cost.id, { label: event.target.value })} />
                      </Field>
                    </div>
                    <Field label="Category">
                      <select className={`${selectClass} w-[150px]`} value={cost.category} disabled={readOnly} onChange={(event) => patchCost(cost.id, { category: event.target.value as CostItem["category"] })}>
                        {COST_CATEGORIES.map((category) => <option key={category} value={category}>{labelize(category)}</option>)}
                      </select>
                    </Field>
                    <div className="w-24 pb-2 text-right">
                      <p className="label-caps text-[0.6rem] text-muted-foreground">Line</p>
                      <p className="mt-1 text-sm font-semibold tabular-nums">{money(lineTotal.get(cost.id) ?? 0, currency)}</p>
                    </div>
                    {!readOnly ? <button type="button" className={btnGhost} onClick={() => onCostsChange(costs.filter((item) => item.id !== cost.id))} aria-label="Remove cost"><Trash2 className="size-3.5" /></button> : null}
                  </div>
                  <button type="button" className="mt-1 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground hover:text-foreground" onClick={() => setExpanded(open ? null : cost.id)}>
                    {open ? "Hide calculation details" : `Qty ${cost.qty} × ${money(cost.unitPrice, currency)} · ${labelize(cost.unit)}${cost.optional ? " · optional" : ""}${day ? ` · day ${days.indexOf(day) + 1}` : ""} ${open ? "—" : "+"}`}
                  </button>
                  {open ? (
                    <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Field label="Unit">
                        <select className={selectClass} value={cost.unit} disabled={readOnly} onChange={(event) => patchCost(cost.id, { unit: event.target.value as CostItem["unit"] })}>
                          {COST_UNITS.map((unit) => <option key={unit} value={unit}>{labelize(unit)}</option>)}
                        </select>
                      </Field>
                      <Field label="Quantity">
                        <input className={inputClass} type="number" min="0" step="0.01" value={cost.qty} disabled={readOnly} onChange={(event) => patchCost(cost.id, { qty: Number(event.target.value) })} />
                      </Field>
                      <Field label={`Unit price (${currency})`}>
                        <input className={inputClass} type="number" min="0" step="0.01" value={cost.unitPrice} disabled={readOnly} onChange={(event) => patchCost(cost.id, { unitPrice: Number(event.target.value) })} />
                      </Field>
                      <Field label="Linked day">
                        <select className={selectClass} value={cost.dayId || ""} disabled={readOnly} onChange={(event) => patchCost(cost.id, { dayId: event.target.value || null })}>
                          <option value="">Whole trip</option>
                          {days.map((item, dayIndex) => (
                            <option key={item.id} value={item.id}>Day {dayIndex + 1}{item.title ? ` — ${item.title}` : ""}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Supplier" className="sm:col-span-2">
                        <input className={inputClass} value={cost.supplier} disabled={readOnly} placeholder="Supplier or internal reference" onChange={(event) => patchCost(cost.id, { supplier: event.target.value })} />
                      </Field>
                      <Field label="Internal note" className="sm:col-span-2">
                        <input className={inputClass} value={cost.notes} disabled={readOnly} placeholder="Rate validity, payment terms" onChange={(event) => patchCost(cost.id, { notes: event.target.value })} />
                      </Field>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={cost.optional} disabled={readOnly} onChange={(event) => patchCost(cost.id, { optional: event.target.checked })} className="size-4 accent-[#173d32]" />
                        Optional extra
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={cost.taxable} disabled={readOnly} onChange={(event) => patchCost(cost.id, { taxable: event.target.checked })} className="size-4 accent-[#173d32]" />
                        Taxable
                      </label>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="border border-border bg-white p-4">
          <p className="label-caps text-muted-foreground">Selling price</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Pricing method">
              <select className={selectClass} value={pricing.mode} disabled={readOnly} onChange={(event) => patchSettings({ mode: event.target.value as QuoteSettings["mode"] })}>
                <option value="markup">Markup on cost</option>
                <option value="margin">Margin on selling price</option>
              </select>
            </Field>
            <Field label={pricing.mode === "markup" ? "Markup (%)" : "Target margin (%)"}>
              <input
                className={inputClass}
                type="number"
                min="0"
                step="0.1"
                value={pricing.mode === "markup" ? pricing.markupBp / 100 : pricing.marginBp / 100}
                disabled={readOnly}
                onChange={(event) => {
                  const basis = Math.round((Number(event.target.value) || 0) * 100);
                  patchSettings(pricing.mode === "markup" ? { markupBp: basis } : { marginBp: basis });
                }}
              />
            </Field>
            <Field label="Child rate (% of adult)">
              <input className={inputClass} type="number" min="0" max="100" step="1" value={pricing.childFactorBp / 100} disabled={readOnly} onChange={(event) => patchSettings({ childFactorBp: Math.round((Number(event.target.value) || 0) * 100) })} />
            </Field>
            <Field label="Rounding">
              <select className={selectClass} value={pricing.rounding} disabled={readOnly} onChange={(event) => patchSettings({ rounding: event.target.value as QuoteSettings["rounding"] })}>
                <option value="none">Exact</option>
                <option value="nearest">Nearest whole</option>
                <option value="nearest_5">Nearest 5</option>
                <option value="nearest_10">Nearest 10</option>
                <option value="up">Round up</option>
              </select>
            </Field>
            <Field label="Discount type">
              <select className={selectClass} value={pricing.discount.kind} disabled={readOnly} onChange={(event) => patchSettings({ discount: { ...pricing.discount, kind: event.target.value as QuoteSettings["discount"]["kind"] } })}>
                <option value="none">No discount</option>
                <option value="percent">Percentage</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </Field>
            {pricing.discount.kind === "percent" ? (
              <Field label="Discount (%)">
                <input className={inputClass} type="number" min="0" step="0.1" value={pricing.discount.valueBp / 100} disabled={readOnly} onChange={(event) => patchSettings({ discount: { ...pricing.discount, valueBp: Math.round((Number(event.target.value) || 0) * 100) } })} />
              </Field>
            ) : pricing.discount.kind === "fixed" ? (
              <Field label={`Discount (${currency})`}>
                <input className={inputClass} type="number" min="0" step="0.01" value={pricing.discount.amount} disabled={readOnly} onChange={(event) => patchSettings({ discount: { ...pricing.discount, amount: Number(event.target.value) } })} />
              </Field>
            ) : <div />}
            {pricing.discount.kind !== "none" ? (
              <Field label="Discount label" className="sm:col-span-2">
                <input className={inputClass} value={pricing.discount.label} disabled={readOnly} placeholder="Early booking" onChange={(event) => patchSettings({ discount: { ...pricing.discount, label: event.target.value } })} />
              </Field>
            ) : null}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Discounts apply once. Optional services are priced separately and never enter the trip total.
          </p>
        </section>

        <section className="border border-border bg-white p-4">
          <p className="label-caps text-muted-foreground">Payments and taxes</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Deposit type">
              <select className={selectClass} value={pricing.deposit.kind} disabled={readOnly} onChange={(event) => patchSettings({ deposit: { ...pricing.deposit, kind: event.target.value as QuoteSettings["deposit"]["kind"] } })}>
                <option value="percent">Percentage</option>
                <option value="fixed">Fixed amount</option>
              </select>
            </Field>
            {pricing.deposit.kind === "percent" ? (
              <Field label="Deposit (%)">
                <input className={inputClass} type="number" min="0" max="100" step="0.1" value={pricing.deposit.valueBp / 100} disabled={readOnly} onChange={(event) => patchSettings({ deposit: { ...pricing.deposit, valueBp: Math.round((Number(event.target.value) || 0) * 100) } })} />
              </Field>
            ) : (
              <Field label={`Deposit (${currency})`}>
                <input className={inputClass} type="number" min="0" step="0.01" value={pricing.deposit.amount} disabled={readOnly} onChange={(event) => patchSettings({ deposit: { ...pricing.deposit, amount: Number(event.target.value) } })} />
              </Field>
            )}
            <Field label="Tax treatment">
              <select className={selectClass} value={pricing.taxMode} disabled={readOnly} onChange={(event) => patchSettings({ taxMode: event.target.value as QuoteSettings["taxMode"] })}>
                <option value="exclusive">Taxes added to price</option>
                <option value="inclusive">Taxes included in price</option>
              </select>
            </Field>
            <div className="flex items-end pb-1">
              <button
                type="button"
                className={btnGhost}
                disabled={readOnly || pricing.taxes.length >= 12}
                onClick={() => patchSettings({ taxes: [...pricing.taxes, { id: `tax-${crypto.randomUUID()}`, label: "Tax", kind: "percent", rateBp: 0, amount: 0 }] })}
              >
                <Plus className="size-3.5" /> Add tax
              </button>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {pricing.taxes.map((tax, taxIndex) => (
              <div key={tax.id} className="grid gap-2 border border-border p-2 sm:grid-cols-[1fr_120px_100px_auto]">
                <input className={`${inputClass} h-9 text-xs`} value={tax.label} disabled={readOnly} placeholder="Tax label" onChange={(event) => patchSettings({ taxes: pricing.taxes.map((item, index) => index === taxIndex ? { ...item, label: event.target.value } : item) })} />
                <select className={`${selectClass} h-9 text-xs`} value={tax.kind} disabled={readOnly} onChange={(event) => patchSettings({ taxes: pricing.taxes.map((item, index) => index === taxIndex ? { ...item, kind: event.target.value as typeof tax.kind } : item) })}>
                  <option value="percent">Percent</option>
                  <option value="fixed">Fixed</option>
                  <option value="per_person">Per person</option>
                </select>
                {tax.kind === "percent" ? (
                  <input className={`${inputClass} h-9 text-xs`} type="number" min="0" step="0.01" value={tax.rateBp / 100} disabled={readOnly} placeholder="%" onChange={(event) => patchSettings({ taxes: pricing.taxes.map((item, index) => index === taxIndex ? { ...item, rateBp: Math.round((Number(event.target.value) || 0) * 100) } : item) })} />
                ) : (
                  <input className={`${inputClass} h-9 text-xs`} type="number" min="0" step="0.01" value={tax.amount} disabled={readOnly} placeholder={currency} onChange={(event) => patchSettings({ taxes: pricing.taxes.map((item, index) => index === taxIndex ? { ...item, amount: Number(event.target.value) } : item) })} />
                )}
                <button type="button" className={btnGhost} disabled={readOnly} aria-label="Remove tax" onClick={() => patchSettings({ taxes: pricing.taxes.filter((_, index) => index !== taxIndex) })}><Trash2 className="size-3.5" /></button>
              </div>
            ))}
            {pricing.taxes.length === 0 ? <p className="text-xs text-muted-foreground">No taxes configured. Nothing is assumed.</p> : null}
          </div>
          <div className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
            <p>Deposit {money(quote.depositAmount, currency)} · balance {money(quote.balanceDue, currency)}</p>
            <p className="mt-1">Tax total {money(quote.taxesTotal, currency)}{pricing.taxMode === "inclusive" ? " · included in the client total" : " · added to the client total"}.</p>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="border border-border bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="label-caps text-muted-foreground">Currency conversion</p>
            <button
              type="button"
              className={btnGhost}
              disabled={readOnly}
              onClick={() => patchSettings({
                conversion: pricing.conversion
                  ? null
                  : { from: currency, to: "USD", rate: 1, asOf: new Date().toISOString().slice(0, 10) },
              })}
            >
              {pricing.conversion ? "Remove" : "Add reference"}
            </button>
          </div>
          {pricing.conversion ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="From">
                <input className={inputClass} value={pricing.conversion.from} disabled={readOnly} onChange={(event) => patchSettings({ conversion: { ...pricing.conversion!, from: event.target.value.toUpperCase().slice(0, 3) } })} />
              </Field>
              <Field label="To">
                <input className={inputClass} value={pricing.conversion.to} disabled={readOnly} onChange={(event) => patchSettings({ conversion: { ...pricing.conversion!, to: event.target.value.toUpperCase().slice(0, 3) } })} />
              </Field>
              <Field label="Rate">
                <input className={inputClass} type="number" min="0" step="0.0001" value={pricing.conversion.rate} disabled={readOnly} onChange={(event) => patchSettings({ conversion: { ...pricing.conversion!, rate: Number(event.target.value) } })} />
              </Field>
              <Field label="Rate recorded on">
                <input className={inputClass} type="date" value={pricing.conversion.asOf || ""} disabled={readOnly} onChange={(event) => patchSettings({ conversion: { ...pricing.conversion!, asOf: event.target.value || null } })} />
              </Field>
              <p className="text-xs text-muted-foreground sm:col-span-2">
                The rate is recorded with the proposal. {quote.conversion ? `Reference total ${money(quote.conversion.total, quote.conversion.to)}.` : "It does not change the trip currency."}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">No conversion is applied. The trip is quoted in {currency} only.</p>
          )}
        </section>

        <section className="border border-border bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="label-caps text-muted-foreground">Price override</p>
            <button
              type="button"
              className={btnGhost}
              disabled={readOnly}
              onClick={() => patchSettings({
                override: pricing.override
                  ? null
                  : { total: quote.clientTotal, reason: "", by: null, at: null },
              })}
            >
              {pricing.override ? "Remove" : "Override price"}
            </button>
          </div>
          {pricing.override ? (
            <div className="mt-3 space-y-3">
              <Field label={`Client total (${currency})`}>
                <input className={inputClass} type="number" min="0" step="0.01" value={pricing.override.total} disabled={readOnly} onChange={(event) => patchSettings({ override: { ...pricing.override!, total: Number(event.target.value) } })} />
              </Field>
              <Field label="Reason" hint="Required before saving. Stored with your name and the time.">
                <textarea className="min-h-20 w-full border border-border bg-white px-3 py-2.5 text-sm" value={pricing.override.reason} disabled={readOnly} onChange={(event) => patchSettings({ override: { ...pricing.override!, reason: event.target.value } })} />
              </Field>
              <p className="text-xs text-muted-foreground">Calculated price: {money(quote.settings.override ? quote.settings.override.total : quote.clientTotal, currency)}. Overrides are audited and remain internal.</p>
            </div>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">Pricing follows the rules above. An override requires a recorded reason and is never shown to the client.</p>
          )}
        </section>
      </div>

      {quote.optionalServices.length ? (
        <section className="border border-border bg-white p-4">
          <p className="label-caps text-muted-foreground">Optional services shown to the client</p>
          <ul className="mt-3 divide-y divide-border text-sm">
            {quote.optionalServices.map((service) => (
              <li key={service.id} className="flex items-center justify-between gap-3 py-2">
                <span>{service.label}<span className="ml-2 text-xs text-muted-foreground">{labelize(service.unit)}</span></span>
                <span className="tabular-nums">{money(service.price, currency)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Only the service label and price are published. Supplier names and internal notes stay private.</p>
        </section>
      ) : null}

      <p className="text-xs leading-relaxed text-muted-foreground">
        The client-facing proposal shows the total, per-person price, taxes, deposit, balance and optional service prices. Supplier names, cost lines, margins, override reasons and internal notes never leave the desk.
      </p>

      <LibraryPicker open={pickerOpen} onClose={() => setPickerOpen(false)} items={library} onChoose={addFromLibrary} title="Add a cost from the library" />
    </div>
  );
}
