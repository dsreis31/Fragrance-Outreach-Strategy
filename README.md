# Operation Open Door

A free outreach desk for DiogoScents: a brand database, personal pitches, approval before every send, follow-ups and honest numbers. It runs inside one Google Sheet with your own Gmail. No paid tools.

> **This repository is public.** Your replies, results and mailing address live only in your private Google Sheet. Never commit an export of it here.

## Set it up

You need a computer (not the phone app) and the Google account you want brands to hear from.

1. Open [sheets.new](https://sheets.new) and name the sheet **Open Door**.
2. In the menu, choose **Extensions > Apps Script**. Delete the sample code.
3. Open [`dist/OpenDoor.gs`](dist/OpenDoor.gs) here, use GitHub's copy button, paste it into the editor and save.
4. In the function dropdown at the top, pick **setup** and click **Run**. Google asks for permission.
   - You'll see "Google hasn't verified this app", because the app is your own private copy. Choose **Advanced**, then **Go to (project name)**, then allow.
   - It asks for full Gmail access, because that's the permission Google requires for a script to send, thread follow-ups and spot replies. The code only runs in your account and contacts no outside server.
5. Go back to the sheet and reload the page. An **Open Door** menu appears, and the Brands tab holds 217 brands.
6. In the **Settings** tab, fill in:
   - **Follower counts**, and the date you checked them.
   - **TikTok handle**, if you want it in your signature.
   - **Mailing address (footer)**. Read [why](docs/RULES.md#email-law) before deciding.

## Send your first email

1. **Open Door > Open the outreach desk.** The list on the left shows what's up next.
2. Pick a brand. Open its contact page and the page behind the opener. Read them.
3. If the address is there, click **I saw it on their page. Confirm.**
4. Edit the opener and the idea until they sound like you. Click **Build the message**.
5. Read it out loud. Click **approve**, then **Send**.

**TEST MODE is on**, so that email goes only to you. When it looks right in your inbox, change TEST MODE to `OFF` in Settings and do it again for real.

**If the brand uses a form:** the tool writes the text. You paste it on their site and click **I submitted it**.

**If you'd rather send from Gmail:** use **Put in Gmail drafts instead**. After you send it, click **Check replies** so the tool knows.

## Every day

1. Click **Check replies**. It finds replies, bounces and drafts you sent.
2. Answer people first. The desk drafts answers for common situations.
3. Send the follow-ups that are due.
4. Send the day's first emails from [the schedule](docs/FIRST_100.md).

**Open Door > Turn on daily reminder** does step 1 each morning and emails you if something needs attention. It never emails a brand.

## Log what happens

Open the brand and use **What happened?** for the result, or **Log a product they sent** when a box arrives. The product form gives you the disclosure to use. The Dashboard tab keeps the numbers and writes sentences you can say on camera.

## What the tool refuses to do

- Send anything you haven't approved, or that changed after you approved it.
- Send to a contact you haven't confirmed, a brand that said no, or a brand that publicly refuses pitches.
- Email the same brand twice, or a shared PR inbox twice within 30 days.
- Send more than two follow-ups, send one early, or send one after a reply.
- Pass your daily limit (10 by default, 20 at most).
- Send a pitch with a blank in it, a follower number above your real one, a fake "Re:", or a begging line.

## If something goes wrong

| You see | Do this |
|---|---|
| A status stuck on `SENDING` in the Outbox tab | Check your Gmail Sent folder. If it went out, change the status to `SENT` and fill in Date Contacted in Brands. If not, change it to `DRAFT`. |
| "Column is missing" | Open Door > Set up / repair sheets |
| No Open Door menu | Reload the sheet and wait a few seconds |
| "Google says your account has no sends left today" | Wait a day. Don't try to work around it. |

To update the code later, paste the new `OpenDoor.gs` over the old one. Your data stays.

## What's here

| File | What it is |
|---|---|
| [`docs/STRATEGY.md`](docs/STRATEGY.md) | Assessment, positioning, scoring, messaging, research routine |
| [`docs/FIRST_100.md`](docs/FIRST_100.md) | Who to contact on which day |
| [`docs/CAMPAIGN.md`](docs/CAMPAIGN.md) | 30-day plan, weekly review, content series |
| [`docs/TEMPLATES.md`](docs/TEMPLATES.md) | All ten templates, follow-ups and reply scripts |
| [`docs/RULES.md`](docs/RULES.md) | Gmail limits, email law, FTC disclosure, with sources |
| [`data/brands.csv`](data/brands.csv) | The brand database |
| `src/`, `tools/`, `test/` | Source code. `node tools/build.js` rebuilds `dist/`; `node --test test/run.test.js` runs the tests. |

## What has and hasn't been tested

21 automated tests and a full click-through in a real browser pass. They cover import, duplicates, writing, approval, sending rules, follow-up dates, reply detection, the dashboard and saved data. They run against a **simulated** Google account. The first run in a real one will be yours, which is why TEST MODE starts on.
