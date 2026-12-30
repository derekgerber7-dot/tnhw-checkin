# TNHW membership cards

Two kinds of card share the same member numbers and CRM fields: the **home screen card** (in `card/`, first to go out) and the **wallet card** (this folder, for later).

## Home screen card (`../card/`)

Runs on GitHub Pages with no server. The member's link holds a secret. Their phone uses it to put a freshly signed QR code on the screen every 20 seconds. The store's check page (`check.html`) verifies the signature against `cards.json`, a scrambled list of live cards. It shows first name, initial and member number.

**Issue:** `node scripts/issue-cards.js` lists who would get a card. `--apply links.csv --until YYYY-MM-DD` saves numbers, codes and list entries in the CRM and writes the personal links.

**Publish, stop, restart:** the CRM does this itself. When a member with a card is edited, and every 2 hours, the function `publish_member_cards` rebuilds `card/cards.json` and commits it to `main` with the GitHub key in the CRM variable `Card_Site_Key`. To stop a card, set Member Card Status to Stopped. A list older than 3 days makes every card say "can't check", so a broken update can't leave stopped cards working. If the list would lose more than half its cards at once, nothing is changed and the CRM emails finance@.

## Wallet card service

Makes Apple Wallet and Google Wallet cards for members, and runs the page a store sees when it scans one. The CRM decides who has a valid card; nothing about members is stored here.

- `/add/<link>`: the member's personal page with the two wallet buttons
- `/c/<code>`: what the QR code opens. Looks the card up in the CRM at that moment: Valid member, Card not valid, Scan again, or Can't check right now

**Rule:** Membership Standing = Active, Constitution 2026 Adopted ticked, Member Card Status = Issued (`isEligible` in `lib/crm.js`).
**Stop a card:** set Member Card Status to Stopped. **Replace a card:** clear Member Card Code, make sure the status isn't Stopped, and run the issue script again. The old card and old link stop working.

## Settings (environment variables, kept as secrets, never in this public repository)

| Name | What |
| --- | --- |
| BASE_URL | Public address of this service |
| CARD_SECRET | At least 32 random characters. Changing it kills every card |
| CARD_VALID_UNTIL | Last day, YYYY-MM-DD |
| ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN | Use a separate read-only key (ZohoCRM.modules.contacts.READ, ZohoCRM.coql.READ) |
| APPLE_PASS_TYPE_ID, APPLE_TEAM_ID, APPLE_WWDR_PEM, APPLE_CERT_PEM, APPLE_KEY_PEM, APPLE_KEY_PASSPHRASE | Leave out to run without iPhone cards. The certificate must be renewed every year |
| GOOGLE_ISSUER_ID, GOOGLE_SERVICE_ACCOUNT_JSON | Leave out to run without Android cards |

## Issue cards

`node scripts/issue-cards.js` lists what would happen. Add `--apply links.csv` to save numbers and codes in the CRM and write the personal links. It sends no email. The links file is private: don't commit it.

Tests: `npm test` (needs openssl and unzip).
