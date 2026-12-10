export type JournalPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body?: string;
  image: string | null;
  category: string;
  published_at: string | null;
  created_at: string;
};

export type SafariGroup = {
  id: string;
  slug: string;
  title: string;
  destination: string;
  start_date: string;
  end_date: string;
  price: number;
  deposit: number | null;
  seats: number;
  seatsTaken: number;
  description: string;
  itinerary: string | null;
  image: string | null;
  status: string;
};

export function formatDay(iso: string) {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatRange(start: string, end: string) {
  const from = new Date(`${start}T12:00:00`);
  const to = new Date(`${end}T12:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return `${start} — ${end}`;
  const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear();
  if (sameMonth) {
    const month = to.toLocaleDateString("en-GB", { month: "short" });
    return `${from.getDate()}–${to.getDate()} ${month} ${to.getFullYear()}`;
  }
  const fromLabel = from.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const toLabel = to.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `${fromLabel} — ${toLabel}`;
}

export function postDate(post: JournalPost) {
  return formatDay((post.published_at || post.created_at).slice(0, 10));
}

export function parseItinerary(value: string | null) {
  if (!value) return [];
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split("|").map((part) => part.trim());
      if (parts.length >= 3) {
        return { head: `${parts[0]} — ${parts[1]}`, detail: parts.slice(2).join(" | ") };
      }
      return { head: parts[0], detail: parts.slice(1).join(" | ") };
    });
}

export function postBlocks(body: string) {
  return body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith("## ")) return { kind: "heading" as const, text: block.slice(3).trim() };
      if (block.startsWith("> ")) return { kind: "quote" as const, text: block.slice(2).trim() };
      return { kind: "paragraph" as const, text: block };
    });
}