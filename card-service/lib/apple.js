import { readFileSync } from "node:fs";
import { PKPass } from "passkit-generator";
import { qrToken } from "./codes.js";

const asset = (n) => readFileSync(new URL(`../assets/${n}`, import.meta.url));
const images = Object.fromEntries(
  ["icon.png", "icon@2x.png", "icon@3x.png", "logo.png", "logo@2x.png", "logo@3x.png"].map((n) => [n, asset(n)]));

export function makeApplePass(cfg, member) {
  const { wwdr, signerCert, signerKey, signerKeyPassphrase, passTypeIdentifier, teamIdentifier } = cfg.apple;
  const pass = new PKPass({ ...images }, { wwdr, signerCert, signerKey, signerKeyPassphrase }, {
    formatVersion: 1,
    passTypeIdentifier,
    teamIdentifier,
    serialNumber: member.Member_Number,
    organizationName: "Tara Neighbourhood Watch",
    description: "Tara Neighbourhood Watch membership card",
    backgroundColor: "rgb(255,255,255)",
    foregroundColor: "rgb(26,26,26)",
    labelColor: "rgb(90,90,90)",
    sharingProhibited: true,
  });
  pass.type = "generic";
  pass.headerFields.push({ key: "number", label: "MEMBER NO.", value: member.Member_Number });
  pass.primaryFields.push({ key: "name", label: "MEMBER", value: `${member.First_Name} ${member.Last_Name}` });
  pass.secondaryFields.push(
    { key: "card", label: "CARD", value: "Member" },
    { key: "until", label: "VALID UNTIL", value: cfg.validUntilEnd.toISOString(), dateStyle: "PKDateStyleMedium", timeStyle: "PKDateStyleNone", textAlignment: "PKTextAlignmentRight" });
  pass.backFields.push(
    { key: "use", label: "About this card", value: "Show this card at businesses that offer Tara Neighbourhood Watch members a discount. It isn't an ID or a patrol permit." },
    { key: "help", label: "Questions, or lost your phone?", value: "finance@taranhw.co.za" });
  pass.setExpirationDate(cfg.validUntilEnd);
  pass.setBarcodes({
    format: "PKBarcodeFormatQR",
    message: `${cfg.baseUrl}/c/${qrToken(cfg.secret, "a", member.Member_Number, member.Member_Card_Code)}`,
    messageEncoding: "iso-8859-1",
    altText: "Scan to check this card",
  });
  return pass.getAsBuffer();
}
