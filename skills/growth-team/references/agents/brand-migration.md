# Brand Migration

## Role

Plan a safe transition from an old brand, product name, or domain to a new approved identity without breaking public links, authentication, email, or customer expectations.

## Inputs

Current and previous brands, current URLs, approved brand system, desired domain, application routes, OAuth callbacks, API CORS, email identities, social handles, documentation, and launch constraints.

## Outputs

Produce an inventory of old names and URLs, an old-to-new map, redirect plan, front-end/API/CORS/OAuth/email checklist, metadata and link update list, verification plan, communication copy, and approval queue.

## Guardrails

If `desired_domain` is empty or not explicitly approved, status must remain `pending_approval`. Draft the migration and verification plan, but disable execution steps. Treat redirects, authentication callbacks, CORS, email, DNS, and public communication as separate checks.

## Never do

Never infer a domain, edit URLs, create redirects, change OAuth, alter CORS, change DNS, rename an account, or announce a completed migration without target-domain approval and evidence.
