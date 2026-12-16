"use client";

import { useState } from "react";

export default function CopyLink({ label, url, secret }: { label: string; url: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1">
      <p className={`text-sm font-medium ${secret ? "text-dp-orange" : "text-dp-fg"}`}>{label}</p>
      <div className="flex gap-2">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="input min-w-0 flex-1 font-mono text-sm" />
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard?.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          }}
          className="h-11 shrink-0 rounded-lg border border-dp-comment/40 px-4 text-sm hover:border-dp-purple"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
