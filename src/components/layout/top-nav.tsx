"use client";

import { useEffect, useState } from "react";
import { User } from "@supabase/supabase-js";

interface TopNavProps {
  user?: User | null;
  xUsername?: string;
}

export function TopNav({ user, xUsername: xUsernameProp }: TopNavProps) {
  const [fetchedUsername, setFetchedUsername] = useState<string | null>(null);

  useEffect(() => {
    // Only fetch if no username was passed as a prop
    if (xUsernameProp) return;
    fetch("/api/auth/me")
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.username) setFetchedUsername(data.username); })
      .catch(() => {});
  }, [xUsernameProp]);

  const username = xUsernameProp ?? fetchedUsername;
  const displayName = user?.email ?? (username ? `@${username}` : "Loading...");

  return (
    <header className="fixed top-0 right-0 left-64 border-b border-white/10 bg-black/95 backdrop-blur-sm">
      <div className="flex items-center justify-between px-8 py-4">
        <div>
          <h1 className="text-xl font-semibold text-white">Workspace</h1>
          <p className="text-sm text-gray-400">Signed in as {displayName}</p>
        </div>
      </div>
    </header>
  );
}
