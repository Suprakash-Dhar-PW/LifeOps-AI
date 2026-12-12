import fs from "fs";
import { sendEmail } from "./mailer.js";

/* -------------------------
   DB Helpers
-------------------------- */
const readDB = (dbPath) => {
  if (!fs.existsSync(dbPath)) return [];
  return JSON.parse(fs.readFileSync(dbPath, "utf-8"));
};

const writeDB = (dbPath, data) => {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
};

/* -------------------------
   CORE REMINDER LOGIC
-------------------------- */
export async function runReminderCheck(dbPath) {
  const db = readDB(dbPath);
  const now = new Date();
  let updated = false;

  for (const item of db) {
    // 1️⃣ Must have email
    if (!item.email) continue;

    // 2️⃣ Only pending tasks
    if (item.status !== "PENDING") continue;

    // 3️⃣ Must have deadline
    if (!item.renewalDate) continue;

    const deadline = new Date(item.renewalDate);
    const diffMinutes = Math.floor((deadline - now) / 60000);

    // 4️⃣ Notify if deadline is within 30 minutes
    const THRESHOLD = 30;
    if (diffMinutes <= 0 || diffMinutes > THRESHOLD) continue;

    // 5️⃣ Anti-spam: skip if already notified recently
    const alreadyNotifiedRecently =
      item.lastNotified &&
      now - new Date(item.lastNotified) < 2 * 60 * 60 * 1000;

    if (alreadyNotifiedRecently) continue;

    // 6️⃣ Send reminder email
    console.log(
      `🔔 Sending reminder: ${item.service} (${diffMinutes} mins left)`
    );

    try {
      await sendEmail({
        to: item.email,
        subject: `⏳ ${diffMinutes} mins left — ${item.service}`,
        text: `Your task "${item.service}" expires in ${diffMinutes} minutes.\nNFT: ${item.mintAddress}`,
        html: `
          <div style="font-family:sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:10px;max-width:600px;">
            <h2 style="color:#ef4444;">⏰ Deadline Approaching</h2>
            <p>Your commitment <strong>${item.service}</strong> is about to expire!</p>
            <p><strong>Time Remaining:</strong> ${diffMinutes} minutes</p>
            <p><strong>Associated NFT (Mint):</strong> <br/>
              <a href="https://solscan.io/token/${item.mintAddress}?cluster=testnet" style="color:#3b82f6;word-break:break-all;">
                ${item.mintAddress}
              </a>
            </p>
            <br/>
            <a href="https://life-admin-ai-five.vercel.app"
               style="display:inline-block;padding:12px 24px;background:#7c3aed;color:white;text-decoration:none;font-weight:bold;border-radius:8px;">
              Submit Proof Now
            </a>
          </div>
        `
      });
      
      // 7️⃣ Lock notification only if email succeeded
      item.lastNotified = new Date().toISOString();
      updated = true;
    } catch (emailErr) {
      console.error(`Failed to send reminder for ${item.mintAddress}:`, emailErr);
    }
  }

  if (updated) {
    writeDB(dbPath, db);
  }
}
