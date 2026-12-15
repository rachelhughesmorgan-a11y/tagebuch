import Home from "@/components/Home";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export default function StartPage() {
  return <Home />;
}
