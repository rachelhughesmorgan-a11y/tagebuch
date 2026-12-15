"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "./Sidebar";

/** The frame around every page: sidebar and page. The writing page is full screen, with no sidebar. */
export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Frame>{children}</Frame>}>
      <Switch>{children}</Switch>
    </Suspense>
  );
}

function Switch({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/schreiben") return <main className="main focus">{children}</main>;
  return <Frame>{children}</Frame>;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <Sidebar />
      <main className="main">{children}</main>
    </div>
  );
}
