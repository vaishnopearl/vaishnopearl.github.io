# Automatic monthly backup email — setup (about 15 minutes)

Sends the society data to **manasatechinnovation@gmail.com** (or whatever address is saved in the app under
Settings → Monthly backup) on the 1st of every month at 08:00 IST. Nothing runs until you deploy this.

## 1. Gmail app password (the mailbox that SENDS the email)
1. Google Account → Security → turn on **2-Step Verification**.
2. Google Account → Security → **App passwords** → create one named "Vaishno Pearl". Copy the 16 letters.

## 2. Firebase plan
Project `vaishno-peral-apartment` must be on the **Blaze** plan (pay-as-you-go; one small monthly job costs ~nothing).

## 3. Deploy (computer with Node 20)
```
npm i -g firebase-tools
firebase login
cd backend
firebase use vaishno-peral-apartment
firebase functions:secrets:set SMTP_HOST      # smtp.gmail.com
firebase functions:secrets:set SMTP_USER      # the sending Gmail address
firebase functions:secrets:set SMTP_PASS      # the 16-letter app password
firebase functions:secrets:set BACKUP_KEY     # any secret word, e.g. vpbackup2027
cd functions && npm install && cd ..
firebase deploy --only functions:monthlyBackupEmail,functions:backupEmailNow
```

## 4. Test now (don't wait for the 1st)
Open in a browser: `https://asia-south1-vaishno-peral-apartment.cloudfunctions.net/backupEmailNow?key=<your BACKUP_KEY>`
You should see `{"to":"…","key":"…"}` and the email arrives with `VaishnoPearl-Backup-YYYY-MM.json` attached.

Status: written, not yet deployed or tested against your accounts.
