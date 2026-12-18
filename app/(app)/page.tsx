import { HomeScreen } from "@/components/HomeScreen";
import { mockRides } from "@/lib/mock-rides";

export default function HomePage() {
  return <HomeScreen rides={mockRides()} />;
}
