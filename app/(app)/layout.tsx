import { BottomNav } from "@/components/BottomNav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col bg-bg text-fg">
      <main className="relative flex-1 overflow-y-auto">{children}</main>
      <BottomNav />
    </div>
  );
}
