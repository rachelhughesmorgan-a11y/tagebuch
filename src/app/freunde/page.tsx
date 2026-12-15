import FriendsFeed from "@/components/FriendsFeed";

// Every page waits for the login before it shows anything, so it can't be an "instant" navigation.
export const instant = false;

export const metadata = { title: "Freunde · Tagebuch" };

export default function FreundePage() {
  return <FriendsFeed />;
}
