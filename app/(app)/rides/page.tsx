import { RidesScreen } from "@/components/RidesScreen";
import { mockRides } from "@/lib/mock-rides";

export default function RidesPage() {
  return <RidesScreen rides={mockRides()} />;
}
