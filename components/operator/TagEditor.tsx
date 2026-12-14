import { useState } from "react";
import { Plus, X } from "lucide-react";
import { btnGhost, inputClass } from "./ui";

export function TagEditor({
  label,
  values,
  onChange,
  placeholder = "Add an item",
  max = 30,
}: {
  label?: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  max?: number;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const value = draft.trim();
    if (!value || values.length >= max) return;
    if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) onChange([...values, value]);
    setDraft("");
  };
  return (
    <div>
      {label ? <span className="label-caps text-muted-foreground">{label}</span> : null}
      <div className="mt-1.5 border border-border bg-white p-2">
        <div className="flex flex-wrap gap-1.5">
          {values.map((value) => (
            <span key={value} className="inline-flex items-center gap-1 border border-border bg-secondary/50 px-2 py-1 text-xs text-foreground">
              {value}
              <button
                type="button"
                aria-label={`Remove ${value}`}
                className="text-muted-foreground hover:text-foreground"
                onClick={() => onChange(values.filter((item) => item !== value))}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          {values.length === 0 ? <span className="px-1 py-1 text-xs text-muted-foreground">Nothing added yet.</span> : null}
        </div>
        {values.length < max ? (
          <div className="mt-2 flex gap-1.5">
            <input
              className={`${inputClass} h-9 text-xs`}
              value={draft}
              placeholder={placeholder}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <button type="button" className={btnGhost} onClick={add} aria-label="Add">
              <Plus className="size-3.5" /> Add
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
