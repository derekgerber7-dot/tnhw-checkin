# Tara Neighbourhood Watch: website and member pages

## Public website

`index.html`, `become-a-member.html`, `volunteer.html`, `sponsors.html`, `members.html`, `numbers.html` and `faq.html` are the public TNHW website (to be served on taranhw.co.za). Built from the Design canvas preview by the scripts in project files "TNHW Website/Launch site 2026-12-28". Forms post to Zoho CRM webforms (no API key) through `assets/site.js`; a form with no CRM target set shows an "email us" message instead.

Old address check-in links (`/?id=...&t=...`) are passed on from `index.html` to `checkin.html`.

Do not add a `CNAME` file until the taranhw.co.za DNS points at GitHub Pages: once set, every github.io link (cards, QR codes, emails) redirects to taranhw.co.za.

## Address check-in

`checkin.html` is the page members reach from the twice-yearly "Are you still at …?" email. Answers go straight into the TNHW Zoho CRM (function address_checkin_api), checked against a per-member token. No member data is stored here.

## Join page (new residents / prospects)

`join.html` is the page a prospect (CRM Lead) reaches from their membership invitation. They fill in their details (following the CRM Contact layout), adopt the 2026 Constitution (`docs/`), and the CRM function `join_api` checks the lead's Join_Token and converts the lead into an Active member with a household. Link format: `join.html?id=<LeadId>&t=<Join_Token>#k=<apikey>&f=&l=&e=&m=&a=` (prefill and key in the fragment only).

## Update my details (public link and QR code)

`update.html` is one link for all members (no personal ID, no API key, shows nothing we hold). It posts to the CRM webform "Update my details", which logs an Address Check-in with Response "Details Update". The CRM function `process_details_update` finds the member and emails the address already on file; `confirm.html` (from that email) calls `details_update_confirm` to apply the change. A new address is never applied automatically, only flagged for checking.

## Helpers and patrollers (public link)

`helpers.html` is one link for people who help TNHW but aren't members yet (patrollers, helpers, CPF or neighbouring watch members, service provider staff). No API key, shows nothing we hold. It posts to the CRM webform "Help Tara Neighbourhood Watch" (module Responder_Associates). The CRM function `helper_step` merges it with a record that has the same mobile number, lists what is missing and puts it in Derek's CRM Workqueue for approval; nobody becomes a member by sending it. After a first approval the person gets a prefilled link (`helpers.html#more=1&...`) to add what is missing. If the wording people agree to changes, change `VERSION` too: the exact wording is stored on each record.
