# Test fixtures

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-21 (ticket F2).

Small bundles that the converter and viewer tests read. Ticket F6 adds the first: a 200-shape
subset of Experiment 1, plus a generator for synthetic bundles.

This is the only folder where files over 5 MB may be committed (CI's large-file guard, ticket F3,
skips it). Keep fixtures as small as the tests allow, and never put `.mat` files or full datasets
here.
