"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, Copy, Check, Trash2, Terminal, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface PublicMcpToken {
  id: string;
  name: string;
  scopes: string[];
  expiresAt: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export function McpSettingsCard() {
  const [tokens, setTokens] = useState<PublicMcpToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [tokenName, setTokenName] = useState("");
  const [scopeMode, setScopeMode] = useState<"read-write" | "read-only">("read-write");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [origin, setOrigin] = useState("https://www.farnavi.com");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location?.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const loadTokens = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mcp/tokens", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setTokens(Array.isArray(data.tokens) ? data.tokens : []);
    } catch {
      // Ignore transient load error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTokens();
  }, [loadTokens]);

  const endpointUrl = `${origin}/api/mcp`;
  const configSnippet = JSON.stringify(
    {
      mcpServers: {
        farnavi: {
          url: endpointUrl,
          headers: {
            Authorization: "Bearer YOUR_FARNAVI_MCP_TOKEN",
          },
        },
      },
    },
    null,
    2
  );

  const handleCreateToken = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/mcp/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tokenName.trim() || "Personal MCP Token",
          scopes: scopeMode === "read-only" ? ["resume:read"] : ["resume:read", "resume:write"],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Could not create MCP token");
      setCreatedToken(String(data.token || ""));
      setTokenName("");
      if (data.record) {
        setTokens((prev) => [data.record, ...prev]);
      } else {
        void loadTokens();
      }
      toast.success("MCP token created. Copy it now — it will not be shown again.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to create MCP token");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setRevokingId(id);
    try {
      const res = await fetch(`/api/mcp/tokens/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not revoke token");
      setTokens((prev) => prev.filter((t) => t.id !== id));
      toast.success("MCP token revoked.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to revoke token");
    } finally {
      setRevokingId(null);
    }
  };

  const copyText = async (val: string, kind: "token" | "config") => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === "token") {
        setCopiedToken(true);
        setTimeout(() => setCopiedToken(false), 2000);
        toast.success("Token copied.");
      } else {
        setCopiedConfig(true);
        setTimeout(() => setCopiedConfig(false), 2000);
        toast.success("MCP config copied.");
      }
    } catch {
      toast.error("Could not access clipboard.");
    }
  };

  return (
    <section
      data-testid="settings-mcp-card"
      className="min-w-0 rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:col-span-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#0E100F]">
            <Terminal strokeWidth={1.6} className="h-4 w-4 text-[#17432F]" />
            <span>AI Assistants &amp; MCP Server</span>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-[#4A4F4C]">
            Connect Claude or Cursor securely via OAuth 2.1 PKCE or a scoped personal token. Edits
            preserve bold formatting and safe links, save an automatic pre-MCP backup snapshot, and
            block ungrounded metrics via Farnavi&apos;s fact-guard.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-[#EDF4EF] px-2.5 py-0.5 text-[11px] font-medium text-[#17432F]">
          <ShieldCheck strokeWidth={1.6} className="h-3.5 w-3.5" />
          Fact-Guard Protected
        </span>
      </div>

      {/* Endpoint & JSON Snippet */}
      <div className="mt-4 grid min-w-0 gap-3 lg:grid-cols-2">
        <div className="min-w-0 rounded-[10px] bg-white p-3.5 ring-1 ring-[#E7E7E6]">
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#878C89]">
            MCP Endpoint URL
          </div>
          <code
            data-testid="mcp-endpoint-url"
            className="mt-1.5 block break-all rounded-[6px] bg-[#F7F8F6] px-2.5 py-1.5 font-mono text-[12px] text-[#0E100F]"
          >
            {endpointUrl}
          </code>
          <p className="mt-2 text-[11.5px] text-[#878C89]">
            Supports <code className="font-mono">/.well-known/oauth-protected-resource</code> and{" "}
            <code className="font-mono">S256</code> PKCE discovery.
          </p>
        </div>

        <div className="min-w-0 rounded-[10px] bg-white p-3.5 ring-1 ring-[#E7E7E6]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#878C89]">
              Claude / Cursor Config
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="mcp-copy-config-btn"
              className="h-7 px-2 text-[11.5px]"
              onClick={() => copyText(configSnippet, "config")}
            >
              {copiedConfig ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedConfig ? "Copied" : "Copy"}
            </Button>
          </div>
          <pre className="mt-1.5 max-w-full overflow-x-auto rounded-[6px] bg-[#F7F8F6] p-2.5 font-mono text-[11px] leading-relaxed text-[#0E100F]">
            {configSnippet}
          </pre>
        </div>
      </div>

      {/* One-time Newly Created Token */}
      {createdToken && (
        <div
          data-testid="mcp-created-token-banner"
          className="mt-4 rounded-[10px] border border-[#CBE0D5] bg-[#F2F8F5] p-3.5"
        >
          <div className="text-[12px] font-semibold text-[#17432F]">
            Copy your new MCP token now — for your security it is hashed and never shown again.
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code
              data-testid="mcp-created-token-value"
              className="min-w-0 flex-1 break-all rounded-[6px] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#0E100F] ring-1 ring-[#CBE0D5]"
            >
              {createdToken}
            </code>
            <Button
              type="button"
              size="sm"
              data-testid="mcp-copy-token-btn"
              className="h-8 bg-[#17432F] text-white hover:bg-[#22704C]"
              onClick={() => copyText(createdToken, "token")}
            >
              {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedToken ? "Copied" : "Copy token"}
            </Button>
          </div>
        </div>
      )}

      {/* Create Token Controls */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Input
          data-testid="mcp-token-name-input"
          value={tokenName}
          onChange={(e) => setTokenName(e.target.value)}
          placeholder="Token label (e.g. Claude Desktop)"
          maxLength={100}
          className="h-9 min-w-[200px] flex-1 bg-white"
        />
        <select
          aria-label="Token scope"
          value={scopeMode}
          onChange={(e) => setScopeMode(e.target.value as "read-write" | "read-only")}
          className="h-9 rounded-[8px] border border-[#E7E7E6] bg-white px-2.5 text-[12.5px] text-[#0E100F]"
        >
          <option value="read-write">Read &amp; write</option>
          <option value="read-only">Read only</option>
        </select>
        <Button
          type="button"
          data-testid="mcp-create-token-btn"
          disabled={creating}
          onClick={handleCreateToken}
          className="h-9 bg-[#17432F] text-white hover:bg-[#22704C]"
        >
          <KeyRound strokeWidth={1.6} className="h-3.5 w-3.5" />
          {creating ? "Creating..." : "Create MCP Token"}
        </Button>
      </div>

      {/* Active Token List */}
      <div className="mt-4">
        <div className="text-[12px] font-semibold text-[#0E100F]">
          Active tokens ({tokens.length})
        </div>
        {loading ? (
          <p className="mt-2 text-[12px] text-[#878C89]">Loading active tokens...</p>
        ) : tokens.length === 0 ? (
          <p className="mt-2 rounded-[10px] border border-dashed border-[#D3D6D2] bg-white/70 px-3 py-3 text-[12px] text-[#878C89]">
            No active MCP tokens yet.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[#EFEFEE] rounded-[10px] bg-white ring-1 ring-[#E7E7E6]">
            {tokens.map((t) => (
              <li
                key={t.id}
                data-testid={`mcp-token-row-${t.id}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-[#0E100F]">{t.name}</div>
                  <div className="mt-0.5 text-[11.5px] text-[#878C89]">
                    {t.scopes.join(", ")} · Expires {new Date(t.expiresAt).toLocaleDateString()}
                    {t.lastUsedAt ? ` · Last used ${new Date(t.lastUsedAt).toLocaleDateString()}` : ""}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid={`mcp-revoke-token-btn-${t.id}`}
                  disabled={revokingId === t.id}
                  onClick={() => handleRevoke(t.id)}
                  className="h-7 shrink-0 border-[#E9D1D7] text-[#A34E62] hover:bg-[#F8EFF1] hover:text-[#A34E62]"
                >
                  <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                  {revokingId === t.id ? "Revoking..." : "Revoke"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
