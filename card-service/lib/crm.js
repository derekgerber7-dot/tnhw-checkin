const FIELDS = "id, First_Name, Last_Name, Member_Number, Member_Card_Code, Member_Card_Status, Membership_Standing, Constitution_2026_Adopted";

// Who may hold a card. Change the rule here, and in scripts/issue-cards.js where it selects members.
export const isEligible = (m) =>
  m.Membership_Standing === "Active" && m.Constitution_2026_Adopted === true && m.Member_Card_Status === "Issued";

export function createCrm({ clientId, clientSecret, refreshToken }, fetchFn = fetch) {
  let token = null, expires = 0, pending = null;

  async function refresh() {
    const r = await fetchFn("https://accounts.zoho.com/oauth/v2/token", {
      method: "POST",
      body: new URLSearchParams({ grant_type: "refresh_token", client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken }),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json();
    if (!j.access_token) throw new Error(`Zoho sign-in failed: ${j.error || r.status}`);
    token = j.access_token;
    expires = Date.now() + 50 * 60 * 1000;
  }
  // Zoho limits token refreshes, so requests that arrive together share one.
  const accessToken = async () => {
    if (!token || Date.now() > expires) await (pending ??= refresh().finally(() => { pending = null; }));
    return token;
  };

  async function query(where, limit, retry = true) {
    const r = await fetchFn("https://www.zohoapis.com/crm/v8/coql", {
      method: "POST",
      headers: { Authorization: `Zoho-oauthtoken ${await accessToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ select_query: `select ${FIELDS} from Contacts where ${where} order by id asc limit ${limit}` }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.status === 204) return { data: [] };
    if (r.status === 401 && retry) { token = null; return query(where, limit, false); }
    if (!r.ok) throw new Error(`CRM query failed: ${r.status}`);
    return r.json();
  }
  async function findOne(where) {
    const { data } = await query(where, 2);
    return data?.length === 1 ? data[0] : null;
  }

  // Both values are checked against strict patterns before they reach here; checked again because they go into a query.
  return {
    byNumber(number) {
      if (!/^\d{4,8}$/.test(number)) throw new Error("Bad member number");
      return findOne(`Member_Number = '${number}'`);
    },
    async issued() {
      const all = [];
      for (let more = true; more;) {
        const j = await query("Member_Card_Status = 'Issued'", `${all.length}, 200`);
        all.push(...j.data);
        more = !!j.info?.more_records;
      }
      return all;
    },
    byId(id) {
      if (!/^\d{10,25}$/.test(id)) throw new Error("Bad id");
      return findOne(`id = ${id}`);
    },
  };
}
