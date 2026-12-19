# Tara Neighbourhood Watch: member address check-in

The page members reach from the twice-yearly "Are you still at …?" email. Answers go straight into the TNHW Zoho CRM (function address_checkin_api), checked against a per-member token. No member data is stored here.

## Join page (new residents / prospects)

`join.html` is the page a prospect (CRM Lead) reaches from their membership invitation. They fill in their details (following the CRM Contact layout), adopt the 2026 Constitution (`docs/`), and the CRM function `join_api` checks the lead's Join_Token and converts the lead into an Active member with a household. Link format: `join.html?id=<LeadId>&t=<Join_Token>#k=<apikey>&f=&l=&e=&m=&a=` (prefill and key in the fragment only).
