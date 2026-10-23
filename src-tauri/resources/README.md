# Bundled Notices

Run `npm run notices` to generate THIRD_PARTY_NOTICES.md from the installed,
locked npm and Cargo dependencies. The packaging runner generates it before
building and refuses to continue if generation fails. Local artifacts are
development-only; license review and release signing remain owner gates.
