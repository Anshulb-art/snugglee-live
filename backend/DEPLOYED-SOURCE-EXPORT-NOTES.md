# Deployed source export layout

The provider returned each function's source files independently. Their contents were preserved byte-for-byte. The source-path map records original relative names and hashes. Files were placed in the canonical supabase/functions layout within each independent bundle so relative source imports remain understandable.

The provider response for game-hub omitted the type-only shared/game-types.ts module referenced by several shared rule files. That file was supplied from the recovered primary app source and is explicitly a supporting source dependency, not independently retrieved deployed code. Compare its contracts before rebuilding/redeploying.

Different deployed functions may contain different helper revisions. Each bundle retains its own copies. The bundles are dated inspection material; do not blindly deploy them over the current app or combine helper files across bundles.
