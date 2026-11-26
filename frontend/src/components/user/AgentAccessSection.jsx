import { useState, useEffect, useCallback } from "react";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";

// Mirrors main/mcp/scopes.py. Reads first, writes last and visually separated —
// granting an agent the ability to change a schedule should read as a bigger
// decision than letting it look at one.
const SCOPES = [
  { id: "schedule:read",     label: "Read today's classes",                  write: false },
  { id: "availability:read", label: "Read when you're free or busy",         write: false },
  { id: "friends:read",      label: "Find free time you share with friends", write: false },
  { id: "unread:read",       label: "Read your unread message count",        write: false },
  { id: "schedule:write",    label: "Add classes to your timetable",         write: true },
  { id: "events:write",      label: "Add events to your calendar",           write: true },
];

const DEFAULT_SCOPES = ["schedule:read", "availability:read"];

// In production this must be the canonical domain, not VITE_API_URL (which is
// the raw Cloud Run hostname): nginx proxies /mcp/v1/ through to Django so the
// address stays stable even if the backend service moves. Same reasoning as
// CANONICAL_DOMAIN on the backend. In dev there's no nginx, so talk to Django
// directly.
const MCP_URL = import.meta.env.PROD
  ? "https://timetify.net/mcp/v1/"
  : `${import.meta.env.VITE_API_URL || ""}/mcp/v1/`;

// "never" reads better than an empty cell, and a rough relative age is all this
// needs to answer: is this token actually in use, or just sitting there?
function relativeTime(iso) {
  if (!iso) return "never";
  const then = new Date(iso).getTime();
  const mins = Math.floor((Date.now() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  return days < 30 ? `${days} days ago` : `${Math.floor(days / 30)} months ago`;
}

function CopyField({ value, mono = true }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard is blocked in some embedded browsers; the field is
      // select-on-focus so the user can still copy by hand.
    }
  };
  return (
    <div className="w-full flex items-center gap-2">
      <input
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
        aria-label="Value to copy"
        className={fieldClass(`flex-1 min-w-0 bg-paper text-sm text-ink-60 ${mono ? "font-mono" : ""}`)}
      />
      <button type="button" onClick={copy} className={btnClass(copied ? "outline" : "ink", "shrink-0 !px-4")}>
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

const H = ({ children }) => <h3 className="m-0 text-[15px] font-semibold">{children}</h3>;
const scopeBox = "w-[18px] h-[18px] accent-cobalt shrink-0";

export default function AgentAccessSection() {
  const [tokens, setTokens] = useState(null);
  const [connections, setConnections] = useState(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(null);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState(DEFAULT_SCOPES);
  const [minting, setMinting] = useState(false);
  const [freshToken, setFreshToken] = useState(null);
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [editing, setEditing] = useState(null);      // token id being edited
  const [editScopes, setEditScopes] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/agent-tokens/`);
      if (res.ok) setTokens((await res.json()).tokens || []);
      else setTokens([]);
    } catch {
      setTokens([]);
    }
  }, []);

  // Apps that connected by signing in (claude.ai, chatgpt) rather than by
  // pasting a token. Separate call so a failure in one list doesn't blank the
  // other — they're independent ways in and the user may only have one.
  const loadConnections = useCallback(async () => {
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/agent-connections/`);
      if (res.ok) setConnections((await res.json()).connections || []);
      else setConnections([]);
    } catch {
      setConnections([]);
    }
  }, []);

  useEffect(() => { load(); loadConnections(); }, [load, loadConnections]);

  const toggleScope = (id) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));

  const mint = async () => {
    if (!selected.length) { setError("Pick at least one thing it can do."); return; }
    setMinting(true);
    setError("");
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/agent-tokens/`, {
        method: "POST",
        body: JSON.stringify({ name, scopes: selected }),
      });
      const data = await res.json();
      if (res.ok) {
        setFreshToken(data.token);
        setName("");
        setSelected(DEFAULT_SCOPES);
        load();
      } else {
        setError(data.detail || "Couldn't create that token.");
      }
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    } finally {
      setMinting(false);
    }
  };

  const startEdit = (t) => {
    setEditing(t.id);
    setEditScopes(t.scopes || []);
    setError("");
  };

  const saveEdit = async (id) => {
    if (!editScopes.length) { setError("A token needs at least one permission."); return; }
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/agent-tokens/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({ scopes: editScopes }),
      });
      if (res.ok) {
        setEditing(null);
        load();
      } else {
        setError((await res.json()).detail || "Couldn't update that token.");
      }
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    }
  };

  const revoke = async (id) => {
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/agent-tokens/${id}/`, {
        method: "DELETE",
      });
      if (res.ok) {
        setConfirmRevoke(null);
        load();
      }
    } catch {
      setError("Couldn't revoke that token.");
    }
  };

  const disconnect = async (clientId) => {
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/agent-connections/${encodeURIComponent(clientId)}/`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setConfirmDisconnect(null);
        loadConnections();
      } else {
        setError("Couldn't disconnect that app.");
      }
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-[15px] text-ink-60 leading-relaxed">
        This lets an AI agent you run, like Hermes or Claude, read your schedule and free time
        and, if you allow it, add classes and events. It can&apos;t post snaps, send messages or
        see anyone else&apos;s details. Anything it creates has to be confirmed first, and you can
        take access back at any time.
      </p>

      {/* The raw token, shown exactly once. */}
      {freshToken && (
        <div className="rounded-2xl p-4 flex flex-col gap-3 bg-marigold-light">
          <H>Copy this now</H>
          <p className="m-0 text-[13px] text-ink">This is the only time you&apos;ll see it. Paste it into your agent&apos;s settings.</p>
          <CopyField value={freshToken} />
          <button type="button" onClick={() => setFreshToken(null)} className="self-start min-h-[40px] text-[15px] font-semibold text-cobalt hover:text-ink">
            Done, hide it
          </button>
        </div>
      )}

      {/* Apps connected by signing in. Only shown when there are some: the
          block at the bottom already explains how to add one. */}
      {connections !== null && connections.length > 0 && (
        <section className="flex flex-col gap-2">
          <H>Connected apps</H>
          <ul className="m-0 p-0 list-none divide-y divide-ink-15">
            {connections.map((c) => (
              <li key={c.client_id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold truncate">{c.name || "An app"}</div>
                  <div className="text-[13px] text-ink-60">
                    {(c.scopes || []).length} permission{(c.scopes || []).length === 1 ? "" : "s"} · last used {relativeTime(c.last_used_at)}
                  </div>
                  <div className="text-[13px] text-ink-60 mt-1">
                    {(c.scopes || []).map((id) => SCOPES.find((x) => x.id === id)?.label || id).join(", ")}
                  </div>
                </div>
                {confirmDisconnect === c.client_id ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => disconnect(c.client_id)} className={btnClass("danger", "!px-4")}>Disconnect</button>
                    <button type="button" onClick={() => setConfirmDisconnect(null)} className={btnClass("quiet", "!px-4")}>Cancel</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmDisconnect(c.client_id)} className={btnClass("danger-outline", "!px-4 shrink-0")}>Disconnect</button>
                )}
              </li>
            ))}
          </ul>
          <p className="m-0 text-[13px] text-ink-60">To change what one of these can do, disconnect it and connect again. It will ask you what to allow.</p>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <H>Your agent tokens</H>
        {tokens === null ? (
          <div className="h-12 bg-ink-8 animate-pulse rounded-xl" />
        ) : tokens.length === 0 ? (
          <p className="m-0 text-[15px] text-ink-60">None yet.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-ink-15">
            {tokens.map((t) => (
              <li key={t.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold truncate">{t.name || "Unnamed token"}</div>
                    <div className="text-[13px] text-ink-60">
                      {(t.scopes || []).length} permission{(t.scopes || []).length === 1 ? "" : "s"} · last used {relativeTime(t.last_used_at)}
                    </div>
                  </div>
                  {confirmRevoke === t.id ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => revoke(t.id)} className={btnClass("danger", "!px-4")}>Revoke</button>
                      <button type="button" onClick={() => setConfirmRevoke(null)} className={btnClass("quiet", "!px-4")}>Cancel</button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => (editing === t.id ? setEditing(null) : startEdit(t))} className={btnClass("quiet", "!px-4")}>
                        {editing === t.id ? "Close" : "Permissions"}
                      </button>
                      <button type="button" onClick={() => setConfirmRevoke(t.id)} className={btnClass("danger-outline", "!px-4")}>Revoke</button>
                    </div>
                  )}
                </div>

                {/* Change what a live token can reach without re-pasting it
                    into the agent's settings — the token itself doesn't change. */}
                {editing === t.id && (
                  <div className="mt-3 rounded-2xl p-3.5 flex flex-col gap-1 bg-paper">
                    {SCOPES.map((sc) => (
                      <label key={sc.id} className="flex items-center gap-3 cursor-pointer min-h-[40px]">
                        <input
                          type="checkbox"
                          checked={editScopes.includes(sc.id)}
                          onChange={() => setEditScopes((prev) => (prev.includes(sc.id) ? prev.filter((x) => x !== sc.id) : [...prev, sc.id]))}
                          className={scopeBox}
                        />
                        <span className="text-[15px]">
                          {sc.label}
                          {sc.write && <span className="ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-marigold-light text-marigold-dark">Can change things</span>}
                        </span>
                      </label>
                    ))}
                    <button type="button" onClick={() => saveEdit(t.id)} className={btnClass("ink", "self-start mt-1.5 !px-4")}>Save permissions</button>
                    <p className="m-0 text-[13px] text-ink-60">Takes effect straight away. You don&apos;t need to update your agent.</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="border-t border-ink-15 pt-4 flex flex-col gap-3">
        <H>New token</H>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="What's it for? For example, Hermes"
          aria-label="Token name"
          maxLength={100}
          className={fieldClass()}
        />
        <div className="flex flex-col">
          {SCOPES.filter((sc) => !sc.write).map((sc) => (
            <label key={sc.id} className="flex items-center gap-3 cursor-pointer min-h-[40px]">
              <input type="checkbox" checked={selected.includes(sc.id)} onChange={() => toggleScope(sc.id)} className={scopeBox} />
              <span className="text-[15px]">{sc.label}</span>
            </label>
          ))}
        </div>
        <div className="rounded-2xl p-3.5 flex flex-col bg-marigold-light">
          <span className="text-[13px] font-semibold text-marigold-dark mb-1">Lets it change things</span>
          {SCOPES.filter((sc) => sc.write).map((sc) => (
            <label key={sc.id} className="flex items-center gap-3 cursor-pointer min-h-[40px]">
              <input type="checkbox" checked={selected.includes(sc.id)} onChange={() => toggleScope(sc.id)} className={scopeBox} />
              <span className="text-[15px]">{sc.label}</span>
            </label>
          ))}
          <p className="m-0 mt-1 text-[13px] text-marigold-dark">It always has to show you what it&apos;s about to add and wait for a yes.</p>
        </div>
        {error && <p role="alert" className="m-0 text-[15px] text-exam">{error}</p>}
        <button type="button" onClick={mint} disabled={minting} className={btnClass("primary", "self-start")}>
          {minting ? "Creating…" : "Create token"}
        </button>
      </section>

      {/* Setup. Timetify provides the server, not help configuring anyone's agent. */}
      <section className="border-t border-ink-15 pt-4 flex flex-col gap-2">
        <H>Server address</H>
        <CopyField value={MCP_URL} />
        <p className="m-0 text-[13px] text-ink-60 leading-relaxed">
          Add this as an MCP server in your agent and send your token as the
          <span className="font-mono"> Authorization: Bearer </span>
          header. We can&apos;t help set up individual agents.
        </p>
      </section>

      {/* The sign-in route. Same server address as above — those clients take
          a URL and run the handshake themselves, so there's no button here. */}
      <section className="border-t border-ink-15 pt-4 flex flex-col gap-1.5">
        <H>Connecting from Claude.ai or ChatGPT?</H>
        <p className="m-0 text-[13px] text-ink-60 leading-relaxed">
          Those don&apos;t need a token. Add the server address above as a connector and they&apos;ll
          send you here to sign in and choose what to allow. It then shows up under Connected apps,
          where you can disconnect it.
        </p>
      </section>
    </div>
  );
}
