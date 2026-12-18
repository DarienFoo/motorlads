import { Wordmark } from "@/components/Wordmark";

// Logo splash: holds for about a second when the app opens, then slides up. It is pure CSS
// and rendered into the page itself, so it appears with the first paint, signed in or not.
// It plays once per visit: a script in the root layout hides it on refreshes and after
// Google sign-in, and moving between screens inside the app never replays it.
export function Splash() {
  return (
    <div className="splash-layer fixed inset-0 z-50 flex items-center justify-center bg-bg" aria-hidden>
      <Wordmark size="lg" />
    </div>
  );
}
