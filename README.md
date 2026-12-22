# Tara Neighbourhood Watch: member address check-in

The page members reach from the twice-yearly "Are you still at …?" email. Answers go straight into the TNHW Zoho CRM (function address_checkin_api), checked against a per-member token. No member data is stored here.

## Join page (new residents / prospects)

`join.html` is the page a prospect (CRM Lead) reaches from their membership invitation. They fill in their details (following the CRM Contact layout), adopt the 2026 Constitution (`docs/`), and the CRM function `join_api` checks the lead's Join_Token and converts the lead into an Active member with a household. Link format: `join.html?id=<LeadId>&t=<Join_Token>#k=<apikey>&f=&l=&e=&m=&a=` (prefill and key in the fragment only).

## Update my details (public link and QR code)

`update.html` is one link for all members (no personal ID, no API key, shows nothing we hold). It posts to the CRM webform "Update my details", which logs an Address Check-in with Response "Details Update". The CRM function `process_details_update` finds the member and emails the address already on file; `confirm.html` (from that email) calls `details_update_confirm` to apply the change. A new address is never applied automatically, only flagged for checking.
