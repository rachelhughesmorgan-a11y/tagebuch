import { Suspense } from "react";
import FriendEntry from "@/components/FriendEntry";

export const instant = false;

export const metadata = { title: "Eintrag eines Freundes · Tagebuch" };

export default function FriendEntryPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "60vh" }} />}>
      <FriendEntry />
    </Suspense>
  );
}
