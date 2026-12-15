import Progress from "@/components/Progress";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export const metadata = { title: "Fortschritt · Progress" };

export default function FortschrittPage() {
  return <Progress />;
}
