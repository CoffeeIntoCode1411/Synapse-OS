"use client";

import { ReactNode } from "react";
import { ConvexProvider, ConvexReactClient } from "convex/react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
const convex = new ConvexReactClient(convexUrl);

export default function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convexUrl) {
    return (
      <div style={{ padding: 40, fontFamily: "sans-serif", color: "#fff", background: "#1B1F3B", minHeight: "100vh" }}>
        <h1>Set NEXT_PUBLIC_CONVEX_URL</h1>
        <p>Run <code>npx convex dev</code> first — it creates .env.local with this value automatically.</p>
      </div>
    );
  }
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
