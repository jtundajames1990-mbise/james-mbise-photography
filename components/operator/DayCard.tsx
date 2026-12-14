import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Copy, Library, Plus, Trash2 } from "lucide-react";
import type { Activity, Day, LibraryItem } from "@/lib/operator-types";
import { dateRange, labelize } from "@/lib/operator-format";
import { Field, Notice, btnGhost, btnOutlineLight, inputClass, textareaClass, selectClass } from "./ui";
import { TagEditor } from "./TagEditor";
import { LibraryPicker } from "./LibraryPicker";
import { emptyActivity } from "@/lib/operator-draft";

const DAY_KINDS: Day["kind"][] = ["arrival", "departure", "explore", "transfer", "rest", "custom"];

function ActivityRow({
  activity,
  onChange,
  onRemove,
  optional,
}: {
  activity: Activity;
  onChange: (activity: Activity) => void;
  onRemove: () => void;
  optional: boolean;
}) {
  const [open, setOpen] = useState(!activity.title);
  return (
    <div className="border border-border bg-white">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen((value) => !value)}>
          <span className="block truncate text-sm font-semibold text-foreground">{activity.title || "Untitled activity"}</span>
          <span className="text-xs text-muted-foreground">
            {[activity.startTime, activity.durationMin ? `${activity.durationMin} min` : ""].filter(Boolean).join(" · ") || "No time recorded"}
          </span>
        </button>
        <button type="button" className={btnGhost} onClick={onRemove} aria-label="Remove activity"><Trash2 className="size-3.5" /></button>
      </div>
      {open ? (
        <div className="grid gap-3 border-t border-border p-3 sm:grid-cols-2">
          <Field label="Activity" className="sm:col-span-2">
            <input className={inputClass} value={activity.title} placeholder="Morning game drive" onChange={(event) => onChange({ ...activity, title: event.target.value })} />
          </Field>
          <Field label="Start time">
            <input className={inputClass} type="time" value={activity.startTime} onChange={(event) => onChange({ ...activity, startTime: event.target.value })} />
          </Field>
          <Field label="Duration (minutes)">
            <input className={inputClass} type="number" min="0" value={activity.durationMin} onChange={(event) => onChange({ ...activity, durationMin: Number(event.target.value) })} />
          </Field>
          <Field label="Client description" className="sm:col-span-2">
            <textarea className={textareaClass} rows={2} value={activity.description} onChange={(event) => onChange({ ...activity, description: event.target.value })} />
          </Field>
          <Field label="Operator notes" className="sm:col-span-2" hint="Hidden from the client proposal.">
            <input className={inputClass} value={activity.notes} onChange={(event) => onChange({ ...activity, notes: event.target.value })} />
          </Field>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            {optional ? "This activity appears as an optional extra." : "This activity is included in the day."} Record its cost in the pricing step.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function MealToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 border border-border bg-white px-2.5 py-1.5 text-xs text-foreground">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-3.5 accent-[#173d32]" />
      {label}
    </label>
  );
}

export function DayCard({
  day,
  index,
  count,
  autoDates,
  library,
  readOnly,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
  onCopyFrom,
}: {
  day: Day;
  index: number;
  count: number;
  autoDates: boolean;
  library: LibraryItem[];
  readOnly: boolean;
  onChange: (day: Day) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCopyFrom: () => void;
}) {
  const [open, setOpen] = useState(index === 0 && !day.title);
  const [pickerFor, setPickerFor] = useState<"accommodation" | "vehicle" | "guide" | "activity" | "destination" | null>(null);

  const set = <K extends keyof Day>(key: K, value: Day[K]) => onChange({ ...day, [key]: value });
  const patchAccommodation = (patch: Partial<Day["accommodation"]>) => set("accommodation", { ...day.accommodation, ...patch });
  const patchTransport = (patch: Partial<Day["transport"]>) => set("transport", { ...day.transport, ...patch });
  const patchMeals = (patch: Partial<Day["meals"]>) => set("meals", { ...day.meals, ...patch });

  const applyLibrary = (item: LibraryItem) => {
    if (item.kind === "accommodation") {
      patchAccommodation({ name: item.name, type: item.category, libraryItemId: item.id });
      if (!day.destination && item.location) set("destination", item.location);
    } else if (item.kind === "vehicle" || item.kind === "transport") {
      patchTransport({ vehicle: item.name, vehicleLibraryId: item.id });
      if (item.kind === "transport" && !day.route) set("route", item.name);
    } else if (item.kind === "guide") {
      patchTransport({ guide: item.name, guideLibraryId: item.id });
    } else if (item.kind === "activity" || item.kind === "experience") {
      set("activities", [...day.activities, {
        ...emptyActivity(),
        title: item.name,
        description: item.description,
        durationMin: item.durationMin || 0,
        libraryItemId: item.id,
      }]);
    } else if (item.kind === "destination") {
      set("destination", item.name);
      if (!day.route) set("route", item.name);
    }
  };

  const pickerKinds =
    pickerFor === "accommodation" ? (["accommodation"] as LibraryItem["kind"][])
      : pickerFor === "vehicle" ? (["vehicle", "transport"] as LibraryItem["kind"][])
        : pickerFor === "guide" ? (["guide"] as LibraryItem["kind"][])
          : pickerFor === "activity" ? (["activity", "experience"] as LibraryItem["kind"][])
            : pickerFor === "destination" ? (["destination"] as LibraryItem["kind"][])
              : undefined;

  return (
    <div className="border border-border bg-white">
      <div className="flex flex-wrap items-start gap-3 border-b border-border px-4 py-3">
        <button type="button" className="flex min-w-0 flex-1 items-start gap-3 text-left" onClick={() => setOpen((value) => !value)}>
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center border border-border bg-secondary/40 font-mono text-xs text-muted-foreground">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-foreground">{day.title || "Untitled day"}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {[day.date ? dateRange(day.date, day.date) : "No date", day.destination, day.accommodation.name].filter(Boolean).join(" · ")}
            </span>
          </span>
          {open ? <ChevronUp className="ml-auto size-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" />}
        </button>
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-0.5">
            <button type="button" className={btnGhost} disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move day up"><ArrowUp className="size-3.5" /></button>
            <button type="button" className={btnGhost} disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Move day down"><ArrowDown className="size-3.5" /></button>
            <button type="button" className={btnGhost} onClick={onDuplicate} aria-label="Duplicate day"><Copy className="size-3.5" /></button>
            <button type="button" className={btnGhost} onClick={onCopyFrom} aria-label="Copy a day from another itinerary"><Library className="size-3.5" /></button>
            <button type="button" className={btnGhost} disabled={count <= 1} onClick={onDelete} aria-label="Delete day"><Trash2 className="size-3.5" /></button>
          </div>
        ) : null}
      </div>

      {open ? (
        <div className="space-y-5 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Day type">
              <select className={selectClass} value={day.kind} disabled={readOnly} onChange={(event) => set("kind", event.target.value as Day["kind"])}>
                {DAY_KINDS.map((kind) => <option key={kind} value={kind}>{labelize(kind)}</option>)}
              </select>
            </Field>
            <Field label="Date" hint={autoDates ? "Follows the trip dates." : undefined}>
              <input
                className={inputClass}
                type="date"
                value={day.date}
                disabled={readOnly || autoDates}
                onChange={(event) => set("date", event.target.value)}
              />
            </Field>
            <Field label="Start time">
              <input className={inputClass} type="time" value={day.startTime} disabled={readOnly} onChange={(event) => set("startTime", event.target.value)} />
            </Field>
            <Field label="End time">
              <input className={inputClass} type="time" value={day.endTime} disabled={readOnly} onChange={(event) => set("endTime", event.target.value)} />
            </Field>
            <Field label="Day title" className="sm:col-span-2 lg:col-span-4">
              <input className={inputClass} value={day.title} disabled={readOnly} placeholder="Into the crater at first light" onChange={(event) => set("title", event.target.value)} />
            </Field>
            <Field label="Destination" className="sm:col-span-2">
              <div className="flex gap-2">
                <input className={inputClass} value={day.destination} disabled={readOnly} placeholder="Ngorongoro" onChange={(event) => set("destination", event.target.value)} />
                {!readOnly ? <button type="button" className={btnOutlineLight} onClick={() => setPickerFor("destination")} aria-label="Choose destination from library"><Library className="size-4" /></button> : null}
              </div>
            </Field>
            <Field label="Route or transfer" className="sm:col-span-2">
              <input className={inputClass} value={day.route} disabled={readOnly} placeholder="Tarangire to Ngorongoro" onChange={(event) => set("route", event.target.value)} />
            </Field>
            <Field label="Starts at">
              <input className={inputClass} value={day.from} disabled={readOnly} placeholder="Tarangire" onChange={(event) => set("from", event.target.value)} />
            </Field>
            <Field label="Ends at">
              <input className={inputClass} value={day.to} disabled={readOnly} placeholder="Ngorongoro" onChange={(event) => set("to", event.target.value)} />
            </Field>
            <Field label="Day narrative" className="sm:col-span-2 lg:col-span-4">
              <textarea className={textareaClass} rows={4} value={day.description} disabled={readOnly} placeholder="Describe the day the way the client will experience it." onChange={(event) => set("description", event.target.value)} />
            </Field>
          </div>

          <div className="grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="label-caps text-muted-foreground">Accommodation</p>
                {!readOnly ? <button type="button" className={btnGhost} onClick={() => setPickerFor("accommodation")}><Library className="size-3.5" /> Insert</button> : null}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <Field label="Property" className="sm:col-span-2">
                  <input className={inputClass} value={day.accommodation.name} disabled={readOnly} placeholder="Leave blank when no overnight stay" onChange={(event) => patchAccommodation({ name: event.target.value })} />
                </Field>
                <Field label="Type">
                  <input className={inputClass} value={day.accommodation.type} disabled={readOnly} placeholder="Tented camp" onChange={(event) => patchAccommodation({ type: event.target.value })} />
                </Field>
                <Field label="Room type">
                  <input className={inputClass} value={day.accommodation.roomType} disabled={readOnly} placeholder="Double tent" onChange={(event) => patchAccommodation({ roomType: event.target.value })} />
                </Field>
                <Field label="Meal plan" className="sm:col-span-2">
                  <input className={inputClass} value={day.accommodation.mealPlan} disabled={readOnly} placeholder="Full board" onChange={(event) => patchAccommodation({ mealPlan: event.target.value })} />
                </Field>
              </div>
            </div>
            <div>
              <p className="label-caps text-muted-foreground">Meals</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <MealToggle label="Breakfast" checked={day.meals.breakfast} onChange={(value) => patchMeals({ breakfast: value })} />
                <MealToggle label="Lunch" checked={day.meals.lunch} onChange={(value) => patchMeals({ lunch: value })} />
                <MealToggle label="Dinner" checked={day.meals.dinner} onChange={(value) => patchMeals({ dinner: value })} />
                <MealToggle label="Packed lunch" checked={day.meals.packedLunch} onChange={(value) => patchMeals({ packedLunch: value })} />
              </div>
              <p className="mt-4 label-caps text-muted-foreground">Guiding</p>
              <div className="mt-2">
                <Field label="Guide">
                  <div className="flex gap-2">
                    <input className={inputClass} value={day.transport.guide} disabled={readOnly} placeholder="Guide name" onChange={(event) => patchTransport({ guide: event.target.value })} />
                    {!readOnly ? <button type="button" className={btnOutlineLight} onClick={() => setPickerFor("guide")} aria-label="Choose guide from library"><Library className="size-4" /></button> : null}
                  </div>
                </Field>
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="label-caps text-muted-foreground">Transport and driving</p>
              {!readOnly ? <button type="button" className={btnGhost} onClick={() => setPickerFor("vehicle")}><Library className="size-3.5" /> Insert vehicle</button> : null}
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Vehicle" className="sm:col-span-2">
                <input className={inputClass} value={day.transport.vehicle} disabled={readOnly} placeholder="Land Cruiser" onChange={(event) => patchTransport({ vehicle: event.target.value })} />
              </Field>
              <Field label="Distance (km)" hint="Enter a verified figure.">
                <input className={inputClass} type="number" min="0" step="0.1" value={day.transport.distanceKm} disabled={readOnly} onChange={(event) => patchTransport({ distanceKm: Number(event.target.value) })} />
              </Field>
              <Field label="Driving (minutes)" hint="Editable fallback when no map service is configured.">
                <input className={inputClass} type="number" min="0" value={day.transport.durationMin} disabled={readOnly} onChange={(event) => patchTransport({ durationMin: Number(event.target.value) })} />
              </Field>
              <Field label="Transport notes" className="sm:col-span-2 lg:col-span-4">
                <input className={inputClass} value={day.transport.notes} disabled={readOnly} placeholder="Road conditions, flight details, pickup time" onChange={(event) => patchTransport({ notes: event.target.value })} />
              </Field>
            </div>
            {day.transport.distanceKm > 0 && !day.transport.vehicle ? (
              <div className="mt-2"><Notice tone="warning">This day records a driving distance without a vehicle.</Notice></div>
            ) : null}
          </div>

          <div className="grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="label-caps text-muted-foreground">Included activities</p>
                {!readOnly ? (
                  <div className="flex gap-1">
                    <button type="button" className={btnGhost} onClick={() => setPickerFor("activity")}><Library className="size-3.5" /> Insert</button>
                    <button type="button" className={btnGhost} onClick={() => set("activities", [...day.activities, emptyActivity()])}><Plus className="size-3.5" /> Add</button>
                  </div>
                ) : null}
              </div>
              <div className="mt-2 space-y-2">
                {day.activities.map((activity, activityIndex) => (
                  <ActivityRow
                    key={activity.id}
                    activity={activity}
                    optional={false}
                    onChange={(next) => set("activities", day.activities.map((item, itemIndex) => (itemIndex === activityIndex ? next : item)))}
                    onRemove={() => set("activities", day.activities.filter((_, itemIndex) => itemIndex !== activityIndex))}
                  />
                ))}
                {day.activities.length === 0 ? <p className="border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">No included activities recorded.</p> : null}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="label-caps text-muted-foreground">Optional activities</p>
                {!readOnly ? <button type="button" className={btnGhost} onClick={() => set("optionalActivities", [...day.optionalActivities, emptyActivity()])}><Plus className="size-3.5" /> Add</button> : null}
              </div>
              <div className="mt-2 space-y-2">
                {day.optionalActivities.map((activity, activityIndex) => (
                  <ActivityRow
                    key={activity.id}
                    activity={activity}
                    optional
                    onChange={(next) => set("optionalActivities", day.optionalActivities.map((item, itemIndex) => (itemIndex === activityIndex ? next : item)))}
                    onRemove={() => set("optionalActivities", day.optionalActivities.filter((_, itemIndex) => itemIndex !== activityIndex))}
                  />
                ))}
                {day.optionalActivities.length === 0 ? <p className="border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">No optional activities recorded.</p> : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
            <TagEditor label="Parks visited" values={day.parkVisits} onChange={(values) => set("parkVisits", values)} placeholder="Park or reserve name" max={12} />
            <TagEditor label="Day inclusions" values={day.included} onChange={(values) => set("included", values)} placeholder="Included item" />
            <TagEditor label="Day exclusions" values={day.excluded} onChange={(values) => set("excluded", values)} placeholder="Excluded item" />
            <TagEditor label="Photographs" values={day.images} onChange={(values) => set("images", values)} placeholder="/photos/image.jpg" max={8} />
            <Field label="Client notes">
              <textarea className={textareaClass} rows={3} value={day.travelerNotes} disabled={readOnly} placeholder="Notes shown to the traveller" onChange={(event) => set("travelerNotes", event.target.value)} />
            </Field>
            <Field label="Internal notes" hint="Never shown on the client proposal.">
              <textarea className={textareaClass} rows={3} value={day.internalNotes} disabled={readOnly} placeholder="Supplier reminders, contingency plans" onChange={(event) => set("internalNotes", event.target.value)} />
            </Field>
          </div>
        </div>
      ) : null}

      <LibraryPicker
        open={pickerFor !== null}
        onClose={() => setPickerFor(null)}
        items={library}
        kinds={pickerKinds}
        title={pickerFor ? `Insert ${pickerFor} from library` : "Insert from library"}
        onChoose={applyLibrary}
      />
    </div>
  );
}
