import Link from "next/link";
import { redirect } from "next/navigation";
import { ChatThread } from "@/components/ChatThread";
import { fetchChatInfo, fetchMessages } from "@/lib/chat";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/sign-in");

  const supabase = await createClient();
  const chat = await fetchChatInfo(supabase, id);
  if (!chat) {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center text-fg">
        <p className="text-lg font-bold">{t.chat.notFound}</p>
        <Link href="/social" className="flex h-12 items-center rounded-2xl bg-accent px-6 font-bold text-on-accent">
          {t.chat.backToSocial}
        </Link>
      </main>
    );
  }
  const { messages } = await fetchMessages(supabase, id);
  return <ChatThread chat={chat} initial={messages} />;
}
