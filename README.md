# Operation Open Door

A free outreach desk for DiogoScents: a brand database, personal pitches, approval before every send, follow-ups and honest numbers. It runs inside one Google Sheet with your own Gmail. No paid tools.

> **This repository is public.** Your replies, results and mailing address live only in your private Google Sheet. Never commit an export of it here.

## Set it up

You need a computer (not the phone app) and the Google account you want brands to hear from.

1. Open [sheets.new](https://sheets.new) and name the sheet **Open Door**.
2. In that sheet's menu, choose **Extensions > Apps Script**. Delete the sample code.
3. Open [`dist/OpenDoor.gs`](dist/OpenDoor.gs) here, use GitHub's copy button, paste it into the editor and save.
4. Check that the dropdown at the top says **setup**, then click **Run**. Google asks for permission to see and manage this one spreadsheet and to show the desk window. It doesn't ask for your email.
   - If you see "Google hasn't verified this app", that's because the app is your own private copy. Choose **Advanced**, then **Go to (project name)**, then allow.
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
5. Read it out loud and click **approve**.
6. Click the green button. Gmail opens with the email filled in, and you press Send there.
7. Come back and click **I sent it**. That starts the follow-up clock.

**TEST MODE is on**, so Gmail opens with the To line empty. Type your own address and send it to yourself. When it looks right, change TEST MODE to `OFF` in Settings and do it again for real.

**If the brand uses a form:** the tool writes the text. You paste it on their site and click **I submitted it**.

## Every day

1. Click **Check replies**. It opens a Gmail search covering every brand you're waiting on. Record any answer under that brand, and its follow-ups stop.
2. Answer people first. The desk drafts answers for common situations.
3. Send the follow-ups that are due.
4. Send the day's first emails from [the schedule](docs/FIRST_100.md).

**The tool can't see your email.** It only knows what you click, so **I sent it** and **What happened?** matter.

## Log what happens

Open the brand and use **What happened?** for the result, or **Log a product they sent** when a box arrives. The product form gives you the disclosure to use. The Dashboard tab keeps the numbers and writes sentences you can say on camera.

## What the tool refuses to do

It never sends anything itself, and it won't open a Gmail draft that would:

- Go out unapproved, or with text that changed after you approved it.
- Go to a contact you haven't confirmed, a brand that said no, or a brand that publicly refuses pitches.
- Reach the same brand twice, or a shared PR inbox twice within 30 days.
- Be a third follow-up, an early one, or one after a reply.
- Pass your daily limit (10 by default, 20 at most).
- Contain a blank, a follower number above your real one, a fake "Re:", or a begging line.

## If something goes wrong

| You see | Do this |
|---|---|
| "This app is blocked" | You probably have an older copy of the code. Paste the current `OpenDoor.gs` over it, save and run **setup** again. If it still happens, check whether your account has [Advanced Protection](https://support.google.com/accounts/answer/7539956), which can block personal scripts. |
| "This script isn't attached to a spreadsheet" | Open your sheet, choose **Extensions > Apps Script** there, and paste the code into that editor. |
| Gmail opens in the wrong account | Use a Chrome window where only the right account is signed in. |
| "Column is missing" | Open Door > Set up / repair sheets |
| No Open Door menu | Reload the sheet and wait a few seconds |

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

22 automated tests and a full click-through in a real browser pass. They cover import, duplicates, writing, approval, Gmail links, sending rules, follow-up dates, reply searches, the dashboard and saved data. They run against a **simulated** Google account. The first run in a real one will be yours, which is why TEST MODE starts on.
