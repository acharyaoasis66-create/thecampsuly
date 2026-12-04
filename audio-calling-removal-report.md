# Audio-calling removal report

Audio calling has been removed from the active application. A targeted scan of active source, local migrations, and `.env.example` found no remaining audio-call, WebRTC, TURN, or call-history references. The previous call setup guide, local call API route, and call migration are absent.

The authenticated inbox and an existing direct-message conversation were opened successfully. The thread displayed existing messages and its message composer; no call button or call interface was present. No remote Supabase changes were made.

This workspace has no Git metadata, so a repository diff/history could not be used. The remote migration state was not independently queried during this audit; prior session notes said it had not been applied. The generated `.next` directory was not edited, although its stale route validator still references the removed call API route.
