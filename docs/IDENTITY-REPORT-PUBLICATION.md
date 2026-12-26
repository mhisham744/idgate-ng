# Public identity research and testing page

Version 1.13.1 publishes the complete report at https://idgate-ng.vercel.app/identity-report/ with section links to #research, #testing and #evidence. The identity pilot footer links to the page. This is a static publication; it makes no identity or shared-workspace API requests and requires no sign-in.

## Sources and generation

- Research: IDENTITY-RESEARCH.md, published in full with linked citations and an exact Markdown download.
- Testing: IDENTITY-TESTING-PUBLIC.md, with mobile setup, steps, expected outcomes and recovery guidance.
- Evidence: IDENTITY-EVIDENCE-PUBLIC.md and allowlisted JSON outcomes under public/identity-report/evidence/.
- Design: templates/identity-report.html and public/identity-report/report.css and report.js.
- Build: scripts/build-identity-report.mjs, called by npm run build and before npm run dev. Marked is a build-only dependency; the report needs no browser framework.

Generated HTML, downloadable Markdown and the source-checksum manifest are ignored by Git and regenerated from the committed sources. The generator checks document privacy patterns, duplicate IDs and internal anchor targets. External sources open separately; mobile tables stack as labeled cards. All three sections remain readable with JavaScript disabled. Printing includes all sections.

The evidence describes the v1.13.0 application baseline (0a2cb49, build 1798315248050). Publishing the page does not rerun or change that baseline. It keeps the original browser failure/rerun record and clearly distinguishes controlled provider responses, virtual authenticators and outstanding physical-device/vendor validation.

No private snapshots, local paths, provider configuration, recovery codes or account data are published. Evidence downloads contain selected test names and outcomes, not raw sensitive logs. Neither the report nor its clipboard helper writes browser storage.

## Publication checks

The compiled page passed eight local browser journeys: Chromium and WebKit at 1440px, 390px and 320px, plus 320px with JavaScript disabled in each engine. Checks covered section navigation, internal anchors, complete research download, valid evidence downloads, zero horizontal overflow, zero browser errors, no API requests, copy-link success/fallback, removal of query/hash from copied links and print visibility. A Chromium PDF preview was generated. Application TypeScript and the production build passed; production dependency audit reported zero vulnerabilities.

Four focused Chromium/WebKit desktop/mobile checks then verified the final section offsets, return-to-top behavior and the identity pilot footer link. The publication also passed four staged and four public-host journeys at 1440px/320px: anonymous access, working CSS/script/assets, complete source download and checksum, evidence downloads, working contents links, no horizontal overflow, no browser errors and no API requests. Four staged identity-pilot checks confirmed the original anonymous page/API behavior still works. Detailed artifacts remain outside source control.

## Published release

The tested deployment was promoted without rebuilding:

- Application/publication source: 4668e1b; version 1.13.1; build 1798316336742.
- Immutable deployment: https://idgate-9z8znon03-mhisham744s-projects.vercel.app.
- Deployment ID: dpl_G2EdatFci26VUH1mJFpz1TSwAx5T.
- Public page: https://idgate-ng.vercel.app/identity-report/.

The complete 1.13.0 application regression was not rerun for this static-content release. No business API, security policy or database schema changed. Only the report build/publication and pilot footer were added.

## Rollback

The previous application and identity pilot remain available at the immutable v1.13.0 deployment:

https://idgate-pf0taed1u-mhisham744s-projects.vercel.app

Restore it from the linked project with:

    npx vercel promote https://idgate-pf0taed1u-mhisham744s-projects.vercel.app --yes

No database migration or identity-policy change accompanies this publication. Source work can branch from pre-identity-report-v1.13.0 without resetting newer work. This rollback removes the public report and its pilot footer link while retaining the v1.13.0 identity pilot.
