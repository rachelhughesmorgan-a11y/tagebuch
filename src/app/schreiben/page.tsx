import TodayEditor from "@/components/TodayEditor";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export const metadata = { title: "Heute schreiben · Tagebuch" };

export default function SchreibenPage() {
  return <TodayEditor />;
}
