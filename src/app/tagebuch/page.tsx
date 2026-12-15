import { Suspense } from "react";
import JournalTimeline from "@/components/JournalTimeline";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export const metadata = { title: "Tagebuch · Journal" };

export default function TagebuchPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "60vh" }} />}>
      <JournalTimeline />
    </Suspense>
  );
}
