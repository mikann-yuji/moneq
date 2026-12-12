import {createHash, createHmac, randomInt, randomUUID} from "node:crypto";
import {Firestore} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";

function check(ok: unknown, message = "連携状態が変わりました。再確認してください。"): asserts ok {
  if (!ok) throw new HttpsError("failed-precondition", message);
}

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const invalid = "コードが無効か期限切れです。";
const amounts = ["earned", "fixedTotal", "variableTotal", "incomeBudget", "fixedBudget", "excluded"];
const fields = [...amounts, "actual", "estimated"];

function validate(rows: unknown, count: number) {
  check(Array.isArray(rows) && rows.length === count);
  for (const row of rows) {
    check(row && typeof row === "object" && !Array.isArray(row));
    check(Object.keys(row).length === fields.length &&
      amounts.every((k) => Number.isSafeInteger(row[k])) && row.excluded >= 0 &&
      typeof row.actual === "boolean" && typeof row.estimated === "boolean");
    check(row.estimated || (!row.incomeBudget && !row.fixedBudget));
    check(row.actual || (row.earned === row.incomeBudget &&
      row.fixedTotal === row.fixedBudget && !row.variableTotal));
  }
  return rows;
}

export async function handle(db: Firestore, secret: string, uid: string,
  data: Record<string, unknown>, clock = Date.now) {
  check(uid && !uid.includes("/") && data && typeof data === "object");
  const action = data.action;
  const digest = (code: string) => createHmac("sha256", secret).update(code).digest("hex");
  const root = db.collection("AnnualSharing").doc("v1");
  const member = (id: string) => root.collection("members").doc(createHash("sha256").update(id).digest("hex"));
  const invites = root.collection("invites");
  const groups = root.collection("groups");
  const code = Array.from({length: 8}, () => alphabet[randomInt(alphabet.length)]).join("");
  const name = typeof data.name === "string" ? data.name.trim().slice(0, 24) : "";
  const result = await db.runTransaction(async (tx) => {
    const now = clock();
    const date = new Date(now + 9 * 3600000);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const me = (await tx.get(member(uid))).data();
    const current = me?.invite ? invites.doc(me.invite) : undefined;
    const invite = current && (await tx.get(current)).data();
    const valid = invite && invite.until > now && invite.year === year;
    const free = !me?.group && !valid;
    if (action === "status" && !me?.group) {
      if (!valid) return {state: "free"};
      const host = invite.host === uid;
      return {state: invite.guest ? "pending" : "issued", host,
        token: invite.token, until: invite.until, match: invite.match || "",
        name: host ? invite.guestName || "" : invite.hostName};
    }
    if (action === "cancel") {
      check(!me?.group && valid && current && invite && invite.token === data.token);
      tx.delete(current);
      tx.delete(member(invite.host));
      if (invite.guest) tx.delete(member(invite.guest));
      return {};
    }
    if (action === "issue") {
      check(free && data.start === year && data.consent === 1 && name);
      const ref = invites.doc(digest(code));
      const token = randomUUID();
      tx.create(ref, {host: uid, hostName: name, year, token, until: now + 86400000});
      tx.set(member(uid), {invite: ref.id});
      return {code, token};
    }
    if (action === "lookup" || action === "apply") {
      check(free);
      const limit = root.collection("limits").doc(member(uid).id);
      const prev = (await tx.get(limit)).data();
      const attempts = prev && prev.until > now ? prev : {count: 0, until: now + 900000};
      if (attempts.count >= 5) {
        throw new HttpsError("resource-exhausted",
          "再試行可能時刻 " + new Date(attempts.until).toLocaleTimeString("ja-JP", {timeZone: "Asia/Tokyo"}));
      }
      const input = String(data.code).replace(/[\s-]/g, "").toUpperCase();
      const ref = invites.doc(digest(input));
      const found = (await tx.get(ref)).data();
      if (!found || found.until <= now || found.year !== year || found.guest || found.host === uid ||
        (await tx.get(member(found.host))).data()?.invite !== ref.id) {
        tx.set(limit, {...attempts, count: attempts.count + 1});
        return {invalid: true};
      }
      if (action === "lookup") return {name: found.hostName, token: found.token};
      check(data.token === found.token && data.start === year && data.consent === 1 && name);
      tx.update(ref, {guest: uid, guestName: name, requested: now,
        match: String(randomInt(100000, 1000000))});
      tx.set(member(uid), {invite: ref.id});
      return {};
    }
    if (action === "approve" && !me?.group) {
      check(valid && current && invite.host === uid && invite.guest &&
        invite.token === data.token && data.start === year && data.consent === 1);
      check((await tx.get(member(invite.guest))).data()?.invite === current.id);
      const group = groups.doc();
      tx.create(group, {people: [uid, invite.guest], names: [invite.hostName, invite.guestName],
        start: year, created: now, requested: invite.requested, consent: 1, token: invite.token});
      for (const person of [uid, invite.guest]) tx.set(member(person), {group: group.id});
      tx.delete(current);
      return {};
    }
    check(me?.group);
    const group = groups.doc(me.group);
    const info = (await tx.get(group)).data();
    check(info && info.people.includes(uid));
    const index = info.people.indexOf(uid);
    if (action === "approve") {
      check(index === 0 && info.token === data.token);
      return {};
    }
    if (action === "status") {
      return {state: "linked", group: group.id,
        start: info.start, name: info.names[1-index], updated: info.updated || 0,
        mine: info["time"+index] || 0, theirs: info["time"+(1-index)] || 0};
    }
    check(data.group === group.id);
    if (action === "unlink") {
      for (const person of info.people) tx.delete(member(person));
      tx.delete(group);
      // No summaries can be accessed once the parent and both memberships are gone.
      tx.create(root.collection("cleanup").doc(group.id), {created: now});
      return {};
    }
    const target = data.year;
    check(typeof target === "number" && Number.isInteger(target) && target >= info.start && target <= year);
    const annual = (side: number) => group.collection("years").doc(target+"-"+side);
    const mine = (await tx.get(annual(index))).data();
    const version = mine?.version || 0;
    if (action === "version") return {version};
    if (action === "read") {
      const other = (await tx.get(annual(1-index))).data();
      return {mine: mine?.rows || [], other: other?.rows || [],
        myTime: mine?.time || 0, otherTime: other?.time || 0};
    }
    check(action === "publish" && typeof data.request === "string" && /^[a-f0-9-]{36}$/.test(data.request));
    if (mine?.request === data.request) return {};
    check(data.version === version);
    const rows = validate(data.rows, target === year ? month : 12);
    tx.set(annual(index), {rows, version: version+1, time: now, request: data.request});
    tx.update(group, {updated: (info.updated || 0)+1, ["time"+index]: now});
    return {};
  });
  if ("invalid" in result) throw new HttpsError("invalid-argument", invalid);
  return result;
}
