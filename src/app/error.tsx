"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Page failed to load:", error);
  }, [error]);

  return (
    <main className="error-page">
      <p className="eyebrow"><span className="eyebrow-mark" /> A TEMPORARY PAUSE</p>
      <h1>That page<br /><em>didn’t load.</em></h1>
      <p>Something interrupted the request. Your changes haven’t been reported as saved. Try again, and if it keeps happening, check your connection or account setup.</p>
      <button className="button button-dark" onClick={reset} type="button">
        Try again <RefreshCw size={15} />
      </button>
    </main>
  );
}
