# Held-comment review

Normal discussion comments still publish automatically under the relaxed rules.
Held comments remain private until reviewed. The owner receives a private
Discord DM, with Approve and Deny links to `/blog/review/`.

- Reading a DM or opening either link never moderates a comment.
- The review page displays comment text safely and requires an explicit click.
- Approve publishes. Deny hides rather than deletes.
- A signed, seven-day capability is bound to the exact comment fingerprint.
  Changing the comment invalidates the old link. Opposite decisions cannot be
  replayed after review; repeating the same decision is safe.
- Tokens live only in private DMs and the review page's URL fragment, which is
  immediately removed. No tokens or raw comment bodies enter monitor receipts.
- The Edge Function authenticates worker requests using the existing newsletter
  worker proof. Review requests use the signed capability and restricted Origin.
  Only `service_role` can execute the underlying private review RPCs; existing
  comment RLS and public grants are unchanged.
- The deterministic Life Organizer monitor runs every two minutes on
  ABHIONEMILLION. It uses the existing Discord bot and owner allowlist, verifies
  a one-to-one DM, maintains a durable outbox, and reads each delivery back.
  An uncertain delivery is reconciled by message marker, never blindly resent.
  Pending comments receive fresh links after six days if still unreviewed.

Source outside this public repository: Life Organizer's
`scripts/watch_portfolio_comment_reviews.py` and
`scripts/install_portfolio_comment_alerts.py`. No bot, service or worker secret
is in this repository or the public review page.

Tests: `node --test tests/comment-review-ui.test.mjs supabase/tests/comment-review.test.mjs`.
Database integration checks in `supabase/tests/comment-review.sql` always roll back.
