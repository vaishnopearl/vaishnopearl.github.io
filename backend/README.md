# Automatic reminders from a server (no tap needed)

This sends the 5th-10th maintenance reminder on WhatsApp by itself every day at 9:00 AM IST,
even when nobody opens the app. It is **prepared but not yet deployed**. You need the accounts below.

## What you need (one time)
1. **Firebase Blaze plan** on project `vaishno-peral-apartment` (pay-as-you-go; this job costs almost nothing).
2. **WhatsApp Business Cloud API** (Meta for Developers -> create app -> WhatsApp):
   - a phone number for the society (cannot be one already used in the normal WhatsApp app)
   - a **permanent access token** and the **Phone number ID**
   - an approved **message template** named `maintenance_reminder` (category Utility, language English) with this body:
     `Dear {{1}}, maintenance for Flat {{2}} for {{3}} is pending: {{4}}. Last date: {{5}}. UPI: {{6}}. Please share the payment screenshot after paying. If already paid, ignore. - Vaishno Pearl FOMACS`
   - Meta charges a small fee per template message (about Rs 0.3-0.8 each in India; check current pricing).

## Deploy (from a computer with Node 20)
```
npm i -g firebase-tools
firebase login
cd backend
firebase use vaishno-peral-apartment
firebase functions:secrets:set WA_TOKEN       # paste the permanent token
firebase functions:secrets:set WA_PHONE_ID    # paste the phone number ID
cd functions && npm install && cd ..
firebase deploy --only functions
```

## Test safely first
After deploy, open the `reminderDryRun` URL shown in the terminal. It lists who WOULD get a message
and sends nothing. Only on the 5th-10th it returns results; outside that it says "outside 5th-10th".

## Notes
- Each flat gets at most one message per day (logged in Firestore `vaishnopearl_reminders`).
- Turn it off any time: `firebase functions:delete dailyReminders --region asia-south1`.
- SMS instead of WhatsApp needs DLT registration in India; ask me and I will add a provider.
- Keep the app's in-app reminder list too: it is the backup if the server is off.


## Optional: automatic monthly backup email
`monthlyBackupEmail` emails the society data on the 1st of every month at 08:00 IST to the address saved in the app (Settings -> Monthly backup). It needs a sending mailbox:
```
firebase functions:secrets:set SMTP_HOST     # smtp.gmail.com
firebase functions:secrets:set SMTP_USER     # the sending Gmail address
firebase functions:secrets:set SMTP_PASS     # a Gmail App Password (not your normal password)
firebase deploy --only functions:monthlyBackupEmail
```
Status: written, not deployed or tested. The in-app Monthly backups folder works without any of this.
