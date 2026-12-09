# Nexus access rollout — 2026-12-09

## Implemented and deployed
- Supabase project: ezhlltgcqektrclgzhfi (existing Balances_ingenieria).
- nexus_members: only dmonroy@tata.com.gt is active, with admin role.
- nexus-access Edge Function verifies Supabase Auth user and active membership on every request.
- nexus_documents: 43 documents uploaded as compressed private payloads, each checked against its SHA-256.
- Static login assets: acceso.html, access.js, access.css in Engineering-Nexus.
- Temporary content-import endpoint disabled (version 2; requires JWT and returns 410). Temporary import key removed.
- Tests passed: unauthenticated and publishable-key requests to deployed document endpoint return 401; SQL membership check true for administrator and false for an unapproved user; local authorization tests passed.

## Not yet activated
The original portal and individual balance pages are still public. No original page has been replaced.
The existing business table policies and the six existing balance/agent API functions have NOT been modified.
No GitHub repository visibility has been changed.
The staged files in this directory do not activate access restrictions.

## Blocking verification
The login page works, but the first administrator password sign-in attempt was not accepted. Do not repeat the same credentials or change the password without the user completing the appropriate secure flow. Verify administrator login and at least two balances through acceso.html?document=... before cutover.

## Next actions
1. Complete administrator login with existing credentials or user-controlled password recovery.
2. Test portal render, individual balance render, navigation without another login, admin user controls, logout and revoked membership.
3. Check original repository blob SHAs before replacing pages; refresh private snapshots for any changed source.
4. Wrap the six existing Edge Functions (engineering-balance-api, engineering-agent-query, engineering-agent-data, engineering-ensamble-agent, ensamble-balance-poc, troquel-balance-poc) with nexus-authorization.ts; preserve and test server integrations.
5. Apply access-policies.sql transactionally and test real data with authorized and unauthorized roles. Inspect shared use of programa_pegado before restricting production-control consumers.
6. Replace each of the 43 original HTML entries with a shell loading access.js and setting NEXUS_DOCUMENT_KEY. Never include the private payload or a reusable private credential in the public shell.
7. Verify anonymous access rejection on the old individual URLs, REST and function endpoints.
8. Audit remaining engineering agent/bridge endpoints for alternative paths to the protected data.
9. Make repository source/history private through GitHub administration. The current connector cannot change visibility; the GitHub browser is not signed in. Check Pages availability before changing visibility to preserve access.

## Session behavior
A single Supabase client uses storageKey nexus-auth-v1 across the common balarcon-tata.github.io origin. Documents are loaded only after server authorization; their Supabase calls use the same client. Private source is rendered in a same-origin iframe. A periodic authorization check also hides an open app when access is revoked, but cannot erase previously copied/downloaded content.

## User creation
Only the administrator can authorize emails. A new auth account receives an activation link displayed privately in the admin panel; the administrator shares it with that person. No invitation email is sent by this implementation. Existing accounts keep their current password. Public self-registration is not offered; authentication alone does not grant membership.
