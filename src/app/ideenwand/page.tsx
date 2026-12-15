import IdeaWall from "@/components/IdeaWall";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export const metadata = { title: "Ideenwand · Tagebuch" };

export default function IdeenwandPage() {
  return <IdeaWall />;
}
