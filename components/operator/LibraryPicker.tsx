import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { LibraryItem } from "@/lib/operator-types";
import { money } from "@/lib/operator-format";
import { Modal, btnGhost, inputClass } from "./ui";

export function LibraryPicker({
  open,
  onClose,
  items,
  onChoose,
  title = "Insert from library",
  kinds,
}: {
  open: boolean;
  onClose: () => void;
  items: LibraryItem[];
  onChoose: (item: LibraryItem) => void;
  title?: string;
  kinds?: LibraryItem["kind"][];
}) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items
      .filter((item) => item.active !== false)
      .filter((item) => !kinds || kinds.includes(item.kind))
      .filter((item) => !term || [item.name, item.location, item.region, item.category, item.description].some((value) => String(value || "").toLowerCase().includes(term)))
      .slice(0, 40);
  }, [items, kinds, query]);

  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input className={`${inputClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search saved accommodation, vehicles, guides, activities" autoFocus />
      </label>
      {items.length === 0 ? (
        <div className="mt-4 border border-dashed border-border px-5 py-10 text-center text-sm text-muted-foreground">
          Your library is empty. Add accommodation, vehicles, guides and activities in the library desk, then insert them here.
        </div>
      ) : (
        <ul className="mt-4 max-h-[55vh] divide-y divide-border overflow-y-auto border border-border bg-white">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="flex w-full items-start justify-between gap-4 px-4 py-3 text-left hover:bg-secondary/40"
                onClick={() => {
                  onChoose(item);
                  onClose();
                }}
              >
                <span className="min-w-0">
                  <span className="label-caps block text-gold-ink">{item.kind}</span>
                  <span className="mt-1 block text-sm font-semibold text-foreground">{item.name}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                    {[item.location, item.region, item.category].filter(Boolean).join(" · ") || item.description || "No location recorded"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-muted-foreground">
                  {item.price > 0 ? money(item.price, item.currency) : "Price on file not set"}
                  <span className="mt-1 block">{item.visibility === "marketplace" ? "Marketplace" : "Private"}</span>
                </span>
              </button>
            </li>
          ))}
          {visible.length === 0 ? <li className="px-4 py-8 text-center text-sm text-muted-foreground">No items match that search.</li> : null}
        </ul>
      )}
      <div className="mt-4 flex justify-end">
        <button type="button" className={btnGhost} onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}
