import { Suspense } from "react";
import EntryView from "@/components/EntryView";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export const metadata = { title: "Eintrag · Tagebuch" };

export default function EntryPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "60vh" }} />}>
      <EntryView />
    </Suspense>
  );
}
