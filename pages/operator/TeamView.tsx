import { useEffect, useState } from "react";
import { Copy, Mail, RefreshCw, ShieldCheck, UserPlus, Users } from "lucide-react";
import { ApiError } from "@/lib/api";
import { inviteMember, loadTeam, updateMember } from "@/lib/operator-client";
import type { Member, Session } from "@/lib/operator-types";
import {
  EmptyState,
  Field,
  Notice,
  Spinner,
  StatusPill,
  btnForest,
  btnGhost,
  btnOutlineLight,
  inputClass,
  selectClass,
} from "@/components/operator/ui";
import { labelize, timeAgo } from "@/lib/operator-format";

const ROLES: Array<[string, string, string]> = [
  ["manager", "Manager", "Itineraries, clients, money, team and audit."],
  ["agent", "Agent", "Build and issue proposals; record no money."],
  ["viewer", "Viewer", "Read-only access to the desk."],
];

export function TeamView({ session }: { session: Session }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState({ email: "", role: "agent" });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadTeam();
      setMembers(data.members || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The team could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const sendInvite = async () => {
    if (!invite.email.trim()) {
      setFormError("Add the team member's email.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      await inviteMember({ email: invite.email.trim(), role: invite.role });
      setNotice(
        `${invite.email.trim()} has been invited. They should sign in or create an account with that exact email and verify it — the workspace opens automatically.`,
      );
      setInvite({ email: "", role: "agent" });
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "The invitation could not be created.");
    } finally {
      setBusy(false);
    }
  };

  const change = async (member: Member, patch: { role?: string; status?: string }) => {
    setError("");
    try {
      await updateMember(member.id, patch);
      setNotice(`${member.email} updated.`);
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The member could not be updated.");
    }
  };

  const copyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setNotice(`${email} copied.`);
    } catch {
      setNotice(email);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="label-caps text-gold-ink">Team</p>
        <h1 className="font-display type-page mt-2">Who shares the desk.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Every member belongs to this workspace only. Roles decide who can write, issue
          proposals, record money, manage the library and see the audit trail.
        </p>
      </div>

      {error ? <Notice tone="error" action={<button type="button" className={btnGhost} onClick={() => void load()}><RefreshCw className="size-3.5" /> Retry</button>}>{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <section className="min-w-0 border border-border bg-white">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <p className="label-caps text-muted-foreground">Members</p>
            <p className="text-xs text-muted-foreground">{members.length} with access or a pending invitation</p>
          </div>
          {loading ? (
            <div className="p-5"><Spinner label="Loading the team" /></div>
          ) : members.length === 0 ? (
            <div className="p-5"><EmptyState title="Only you so far" body="Invite a manager or agent to share the desk. Each person signs in with their own account." /></div>
          ) : (
            <ul className="divide-y divide-border">
              {members.map((member) => {
                const isOwner = member.role === "owner";
                return (
                  <li key={member.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{member.email}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StatusPill status={member.status} />
                        <span className="label-caps text-gold-ink">{labelize(member.role)}</span>
                        <span className="text-xs text-muted-foreground">
                          {member.acceptedAt ? `Joined ${timeAgo(member.acceptedAt)}` : member.status === "invited" ? "Awaiting sign-in" : `Updated ${timeAgo(member.updatedAt)}`}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" className={btnGhost} onClick={() => void copyEmail(member.email)} aria-label={`Copy ${member.email}`}>
                        <Copy className="size-3.5" />
                      </button>
                      {!isOwner ? (
                        <>
                          <select
                            className="h-9 border border-border bg-white px-2 text-xs"
                            value={member.role}
                            aria-label={`Role for ${member.email}`}
                            onChange={(event) => void change(member, { role: event.target.value })}
                          >
                            {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                          </select>
                          {member.status === "revoked" ? (
                            <button type="button" className={btnGhost} onClick={() => void change(member, { status: "invited" })}>Restore</button>
                          ) : (
                            <button
                              type="button"
                              className={btnGhost}
                              onClick={() => {
                                if (window.confirm(`Revoke access for ${member.email}? Their existing work stays in the workspace.`)) void change(member, { status: "revoked" });
                              }}
                            >
                              Revoke
                            </button>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[0.66rem] font-semibold uppercase tracking-[0.12em] text-gold-ink"><ShieldCheck className="size-3" /> Owner</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <form
            className="border border-border bg-white p-5"
            onSubmit={(event) => { event.preventDefault(); void sendInvite(); }}
          >
            <p className="flex items-center gap-2 font-display text-xl text-forest"><UserPlus className="size-4 text-gold-ink" /> Invite someone</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              They must create or sign in to an account using exactly this email and verify it.
              If someone is already signed in, asking them to verify the address accepts the invite.
            </p>
            <div className="mt-4 space-y-3">
              <Field label="Email">
                <input className={inputClass} type="email" required value={invite.email} onChange={(event) => setInvite({ ...invite, email: event.target.value })} placeholder="colleague@company.com" />
              </Field>
              <Field label="Role">
                <select className={selectClass} value={invite.role} onChange={(event) => setInvite({ ...invite, role: event.target.value })}>
                  {ROLES.map(([value, label, detail]) => <option key={value} value={value}>{label} — {detail}</option>)}
                </select>
              </Field>
            </div>
            {formError ? <div className="mt-3"><Notice tone="error">{formError}</Notice></div> : null}
            <button type="submit" className={`${btnForest} mt-4 w-full`} disabled={busy}>
              <Mail className="size-4" /> {busy ? "Creating invitation…" : "Create invitation"}
            </button>
            <p className="mt-3 text-[0.68rem] leading-relaxed text-muted-foreground">
              This desk does not send email. Share the invitation verbally or through your
              own channel after creating it.
            </p>
          </form>

          <div className="border border-border bg-secondary/40 p-5">
            <p className="flex items-center gap-2 font-display text-lg text-forest"><Users className="size-4 text-gold-ink" /> Roles at a glance</p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
              {ROLES.map(([value, label, detail]) => (
                <li key={value}><span className="font-semibold text-foreground">{label}:</span> {detail}</li>
              ))}
            </ul>
            <p className="mt-3 border-t border-border pt-3 text-[0.68rem] leading-relaxed text-muted-foreground">
              You are signed in as {session.identity.email}. Only the owner can manage the
              workspace profile and invite managers.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
