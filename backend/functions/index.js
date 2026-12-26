/**
 * Vaishno Pearl - automatic maintenance reminders (server side)
 *
 * Runs every day at 09:00 IST on the 5th-10th of each month, reads the society
 * data from Firestore (the same document the app syncs to), and sends a WhatsApp
 * template message to every flat that has not paid the current month.
 *
 * STATUS: written to the WhatsApp Cloud API + Firebase docs but NOT yet deployed or
 * tested against your accounts. Follow backend/README.md, then do a dry run first.
 */
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const WA_TOKEN = defineSecret("WA_TOKEN");          // permanent access token
const WA_PHONE_ID = defineSecret("WA_PHONE_ID");    // WhatsApp phone number ID
const TEMPLATE = "maintenance_reminder";            // approved template name
const TEMPLATE_LANG = "en";
const DUE_DAY = 10;

/** Load the full society JSON (handles the app's chunked storage). */
async function loadSociety() {
  const col = db.collection("vaishnopearl");
  const snap = await col.doc("society").get();
  if (!snap.exists) throw new Error("society document not found");
  const d = snap.data();
  if (!(d.chunks > 0)) return JSON.parse(d.data || "{}");
  let out = "";
  for (let i = 0; i < d.chunks; i++) {
    const p = await col.doc("society_p" + i).get();
    if (!p.exists) throw new Error("missing part " + i);
    out += p.data().part || "";
  }
  return JSON.parse(out);
}

function istNow() {
  return new Date(Date.now() + 5.5 * 3600 * 1000);
}
function monthKey(d) {
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}
function monthLabel(k) {
  const [y, m] = k.split("-");
  return ["January","February","March","April","May","June","July","August","September","October","November","December"][+m - 1] + " " + y;
}
function waNumber(raw) {
  const n = String(raw || "").replace(/\D/g, "");
  if (n.length === 10) return "91" + n;
  if (n.length === 12 && n.startsWith("91")) return n;
  if (n.length === 11 && n.startsWith("0")) return "91" + n.slice(1);
  return "";
}

async function sendTemplate(to, params, token, phoneId) {
  const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: TEMPLATE,
        language: { code: TEMPLATE_LANG },
        components: [{ type: "body", parameters: params.map((t) => ({ type: "text", text: String(t) })) }],
      },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(JSON.stringify(body));
  return body;
}

async function run(dryRun) {
  const now = istNow();
  const day = now.getUTCDate();
  if (day < 5 || day > DUE_DAY) return { skipped: "outside 5th-10th", day };
  const st = await loadSociety();
  const k = monthKey(now);
  const md = (st.months || {})[k];
  if (!md) return { skipped: "no data for " + k };
  const dirByNo = {};
  (st.flatDirectory || []).forEach((f) => (dirByNo[f.no] = f));
  const dateKey = now.toISOString().slice(0, 10);
  const token = dryRun ? "" : WA_TOKEN.value();
  const phoneId = dryRun ? "" : WA_PHONE_ID.value();
  const results = [];
  for (const f of md.flats || []) {
    if (f.paid) continue;
    const dir = dirByNo[f.no] || f;
    const to = waNumber((dir.tenant && dir.tenantPhone) || dir.phone || f.phone);
    const amount = f.mfAmt != null ? +f.mfAmt : +st.mf || 0;
    if (!to) { results.push({ flat: f.no, status: "no phone" }); continue; }
    const logRef = db.collection("vaishnopearl_reminders").doc(dateKey + "_" + f.no);
    if ((await logRef.get()).exists) { results.push({ flat: f.no, status: "already sent today" }); continue; }
    // template body variables: {{1}} name, {{2}} flat, {{3}} month, {{4}} amount, {{5}} last date, {{6}} UPI
    const params = [dir.name || "Owner", f.no, monthLabel(k), "Rs " + amount, DUE_DAY + "th", st.upiId || "-"];
    if (dryRun) { results.push({ flat: f.no, to, params, status: "dry run" }); continue; }
    try {
      await sendTemplate(to, params, token, phoneId);
      await logRef.set({ flat: f.no, to, month: k, at: admin.firestore.FieldValue.serverTimestamp() });
      results.push({ flat: f.no, status: "sent" });
    } catch (e) {
      results.push({ flat: f.no, status: "error", error: String(e.message || e).slice(0, 300) });
    }
  }
  return { month: k, day, results };
}

exports.dailyReminders = onSchedule(
  { schedule: "0 9 5-10 * *", timeZone: "Asia/Kolkata", secrets: [WA_TOKEN, WA_PHONE_ID], region: "asia-south1" },
  async () => { console.log(JSON.stringify(await run(false))); }
);

/** Manual dry-run check: open the function URL in a browser; sends nothing. */
exports.reminderDryRun = onRequest({ region: "asia-south1" }, async (req, res) => {
  try { res.json(await run(true)); } catch (e) { res.status(500).json({ error: String(e.message || e) }); }
});

/* ------------------------------------------------------------------
 * Monthly backup email (optional, server side)
 * Runs on the 1st of every month at 08:00 IST. Loads the society data and
 * emails it as a JSON attachment to the backup address saved in the app
 * (Settings -> Monthly backup -> email), or to BACKUP_TO if the app has none.
 * Needs SMTP secrets (Gmail app password works): SMTP_HOST, SMTP_USER, SMTP_PASS.
 * STATUS: written but NOT deployed or tested.
 * ------------------------------------------------------------------ */
const SMTP_HOST = defineSecret("SMTP_HOST");   // e.g. smtp.gmail.com
const SMTP_USER = defineSecret("SMTP_USER");   // sending mailbox
const SMTP_PASS = defineSecret("SMTP_PASS");   // app password
const BACKUP_KEY = defineSecret("BACKUP_KEY"); // any secret word; protects the test URL

async function sendBackup() {
  const nodemailer = require("nodemailer");
  const society = await loadSociety();
  const to = society.bakMail || process.env.BACKUP_TO;
  if (!to) throw new Error("No backup email set (Settings -> Monthly backup)");
  const prev = new Date(Date.now() + 5.5 * 3600 * 1000);
  prev.setUTCDate(1);
  prev.setUTCMonth(prev.getUTCMonth() - 1);
  const key = monthKey(prev);
  const json = JSON.stringify(society);
  const t = nodemailer.createTransport({
    host: SMTP_HOST.value(), port: 465, secure: true,
    auth: { user: SMTP_USER.value(), pass: SMTP_PASS.value() },
  });
  await t.sendMail({
    from: SMTP_USER.value(), to,
    subject: "Vaishno Pearl backup - " + monthLabel(key),
    text: "Automatic monthly backup of the Vaishno Pearl society data (" + monthLabel(key) +
          ").\nKeep this file safe. It contains society and member details.",
    attachments: [{ filename: "VaishnoPearl-Backup-" + key + ".json", content: json, contentType: "application/json" }],
  });
  return { to, key, bytes: json.length };
}

exports.monthlyBackupEmail = onSchedule(
  { schedule: "0 8 1 * *", timeZone: "Asia/Kolkata", region: "asia-south1", secrets: [SMTP_HOST, SMTP_USER, SMTP_PASS] },
  async () => { console.log("backup sent", await sendBackup()); }
);

// Test URL: https://<region>-<project>.cloudfunctions.net/backupEmailNow?key=<BACKUP_KEY>
exports.backupEmailNow = onRequest(
  { region: "asia-south1", secrets: [SMTP_HOST, SMTP_USER, SMTP_PASS, BACKUP_KEY] },
  async (req, res) => {
    if (req.query.key !== BACKUP_KEY.value()) return res.status(403).send("forbidden");
    try { res.json(await sendBackup()); } catch (e) { res.status(500).send(String(e.message || e)); }
  }
);
