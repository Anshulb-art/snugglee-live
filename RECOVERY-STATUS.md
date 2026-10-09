# Snugglee Live — verified recovery status

Observed 9 October 2026. Read this alongside CLAUDE.md and the dated original handover documents.

## GitHub evidence

The signed-in browser confirms https://github.com/Anshulb-art/snugglee-live exists, is Private and is owned by Anshulb-art. The main branch before this recovery addition was `e10e33d23e2586a29342bc759cb173176494eda1`. The GitHub connection's earlier 404 results were an access/visibility limitation, not evidence of an absent repository. Do not create a duplicate repository because that connection cannot see this one.

The original application is stored in SOURCE.zip or split SOURCE.zip.part-* files. Those archives are actual recovered source, not just plans. They remain unchanged. This recovery addition supplies current notes and available original history. Expanded application paths are not yet committed to the GitHub tree; restore them before asking Claude Code to work on the app.

```sh
python3 RESTORE_SOURCE.py --verify-only
python3 RESTORE_SOURCE.py
```

The restore script verifies archive parts and source hashes, and refuses to replace an existing modified file. Work from source/ after restoration. Existing local copies of all three original handover manifests passed 1,131 SHA-256 checks. Historical GitHub ZIP downloads for Snugglee and Career OS also matched their delivery packages, and their current pre-addition main commits match those downloads. FunnLov's current repository files/commit were observed in the browser, but both fresh ZIP download attempts failed; its remote archive bytes were not independently rehashed in this browser session. Run the verification command after an authenticated clone.

## Recovered implementation and service identities

The main Expo/React Native release is 3.9.6 with the login/sign-out patch already integrated. There are 858 mobile-source files and 919 total source/backend/reference files restored by RESTORE_SOURCE.py. source/flutter/ is an incomplete alternative, not a replacement release. Client code is in source/src/, App.tsx and AppContent.tsx; native/configuration files include ios/, app.json, app.config.js, eas.json, plugins/ and package-lock.json. Server source is in source/supabase/functions/ and source/supabase/migrations/. Separately retained deployed bundles and schema metadata are under backend/.

Verified Supabase project: snugglee-production, ref fzpokiuqrnqqlrgryfat, eu-west-1, ACTIVE_HEALTHY. All 18 deployed function versions/hashes and 60 applied migration records match the earlier backend export. The 59 local SQL files use different historical numbering: reconcile them before applying anything. The schema JSON is metadata evidence, not a tested database restore or customer-data backup.

Expo source identity: owner snugglee, slug snugglee, EAS project 2ae6dba3-70fc-46b1-af67-de0ad6d71d82, iOS/Android identifier com.snugglee.app. Expo's browser page requires sign-in; build history, environment values, signing lineage and store submissions were not inspected. Preserve the existing identity. Agora, RevenueCat and Apple/Google provider access were not transferred.

## Newly preserved website history

snugglee-website.bundle preserves the separate official website https://snuggleeliveapp.com: 16 tracked files, four original commits, head a769b92a8b0104487aec67e430e5ed46fd8d7d84. Recovered from Sites project appgprj_6aa983ef5d8081918995a526e7939b2b, version 4. It contains build_site.py, policy-content.json and published static pages/assets; it is distinct from source/web/room-links/.

To inspect the original website repository in a new, separate directory:

```sh
git clone snugglee-website.bundle ../snugglee-website-history
git -C ../snugglee-website-history log --oneline
```

The bundle preserves commit identities without rewriting this repository's existing history. It contains no authenticated remote configuration. No original mobile-app Git history was found beyond source snapshots and the existing GitHub delivery history.

## Source import notes

The exact RECOVERED-SOURCE-PATHS.txt list preserves the 22 native iOS source files excluded by the original source ignore rules. After restoring, reviewing the list and creating a new development branch, the following stages only those recovered files:

```sh
git --literal-pathspecs add -f --pathspec-from-file=RECOVERED-SOURCE-PATHS.txt
git diff --cached --stat
```

Review the staged files before committing. Do not use a blanket forced add. Retain the archives as recovery evidence. Build and real-device acceptance remain separate work.

## Claude access and first task

Authorize Claude separately for this private repository using the provider's consent flow, or open an authenticated local clone in Claude Code. A ChatGPT connection does not transfer to Claude. No Claude login, connector grant or cloud project setup was performed here. Restore source, read RECOVERY-STATUS.md, CLAUDE.md, HANDOVER.md, ENVIRONMENT.md and VERIFICATION.md, and inspect actual code before proposing changes. Keep existing identifiers and user work. Establish a dependency/build baseline on a new branch and report precisely what passed and what remains unknown.

Service authorization is separate from GitHub. ENVIRONMENT.md and CLAUDE-BACKEND-CONNECTION.md describe configuration names and existing access boundaries. Never place secret values, signing material or production records in Git or chat. No credentials, database rows or storage objects were transferred. No production deployment, database migration, force push or runtime feature acceptance was performed during this recovery.

Credential-pattern checks of recovered text and all preserved historical Git blobs found no remaining candidate secrets; two PEM-header matches were code validation literals. This was a heuristic scan, not a comprehensive security assessment.

RECOVERY-FILES.json records hashes for this addition. GITHUB-HANDOVER-FILES.json remains the original delivery manifest; its historical CLAUDE.md and README.md hashes precede the new recovery notice. Their earlier content is preserved below that notice and in Git history. SOURCE-ARCHIVE.json and all source archive bytes are unchanged.
