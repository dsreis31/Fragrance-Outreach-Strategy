# Operation Open Door

A free outreach desk for DiogoScents: a brand database, personal pitches, approval before every send, follow-ups and honest numbers. It's one file you open in Chrome, and you send from your own Gmail. No paid tools, no sign-in, no permissions.

> **This repository is public.** Your replies, results and mailing address live in your browser, your backup files and, if you use the synced version, your private Claude page. Never commit a backup here, or the link to that page.

## Set it up

You need a computer with Chrome (not the phone app).

1. Open [`dist/OpenDoor.html`](dist/OpenDoor.html) and click GitHub's **Download raw file** button.
2. Move the file somewhere you'll find it, like your desktop.
3. Double-click it. If it opens in another browser, right-click it and choose **Open with > Chrome**. The desk opens with 217 brands.
4. Click **Settings** and fill in:
   - **Follower counts**, and the date you checked them.
   - **TikTok handle**, if you want it in your signature.
   - **Mailing address (footer)**. Read [why](docs/RULES.md#email-law) before deciding.

You can change these any time. Emails you haven't sent yet pick up the new details, and one you'd already approved needs approving again.

## Send your first email

1. Open the desk. The list on the left shows what's up next.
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
5. Click **Back up > Download backup** and put the file in Google Drive.

**Your data is saved in Chrome on this one computer.** Clearing Chrome's cookies and site data deletes it. The backup is how you get it back, or move to another computer. Always use the same Chrome profile, and never an Incognito window.

**The tool can't see your email.** It only knows what you click, so **I sent it** and **What happened?** matter.

## Log what happens

Open the brand and use **What happened?** for the result, or **Log a product they sent** when a box arrives. The product form gives you the disclosure to use. **Numbers** keeps score and writes sentences you can say on camera.

## What the tool refuses to do

It never sends anything itself, and it won't open a Gmail draft that would:

- Go out unapproved, or with text that changed after you approved it.
- Go to a contact you haven't confirmed, a brand that said no, or a brand that publicly refuses pitches.
- Reach the same brand twice, or a shared PR inbox twice within 30 days.
- Be a third follow-up, an early one, or one after a reply.
- Pass your daily limit (10 by default, 20 at most).
- Contain a blank, a follower number above your real one, a fake "Re:", or a begging line.

## Read the wall

The home screen is one door per brand. Shut means you haven't written yet, ajar means you have, and wide open means they said yes. A lamp above a door means a follow-up is due, and a bottle in the doorway means they sent you something. The color is the region. It only ever shows your real results.

**Recording your screen?** Click **Hide private info** at the top right first. While it's on, solid bars cover your mailing address, contact names and emails, and your private notes. The email underneath doesn't change, and neither does its approval. The setting is remembered until you click it again. Three things it can't hide: brand names, anything you type into a public field, and Gmail itself, which shows the full email in its own tab. Stop recording before you open Gmail, or cut that part.

**Camera view** is for a clean shot of the wall. It hides the brand names and menus and fills the screen. Press Esc or click to leave.

## Use it on your phone too

`dist/OpenDoorSync.html` is the same desk made to run as a private page on a Claude account. It saves there, so your laptop and phone show the same thing. Opened from disk, it can't save.

- **What goes online:** your mailing address, follower counts, every email you write, and the replies and gifts you log. The page is private and its data is locked to the owner. Claude can also read it when you ask it to work on the page.
- **Moving in:** in the downloaded file, click **Back up > Download backup**. In the Claude page, click **Back up** and bring that file in. From then on, use only the Claude page. The two don't sync with each other.
- **Two devices at once:** each brand is saved separately. If you're typing when the other device changes the same brand, your text stays and you get a warning.
- **No connection:** it needs the internet, and tells you when something wasn't saved.
- **Gmail on a phone:** the filled-in link may open empty in the Gmail app. The desk also gives you **Open in mail app** and copy buttons.

## If something goes wrong

| You see | Do this |
|---|---|
| The desk is empty or your brands are reset | You're probably in another browser or Chrome profile. Go back to the usual one, or click **Back up** and bring in your latest backup. |
| "This page can't save anything here" | You're looking at a preview. Download the file and open it in Chrome. |
| "Your saved data can't be read" | Click **Back up** and bring in your latest backup. |
| Gmail opens in the wrong account | Use a Chrome profile where only the right account is signed in. |

To update later, download the new `OpenDoor.html` and open it in the same Chrome profile. Your data stays.

**Want it in Google Sheets?** Click **Back up > Download brands for Google Sheets**, then choose **File > Import** in a new sheet. That's a copy to look at; the desk doesn't read it back.

**Google Sheets version:** `dist/OpenDoor.gs` is the same desk running inside a Google Sheet through Apps Script. Some Google accounts refuse it with "This app is blocked". You don't need it.

## What's here

| File | What it is |
|---|---|
| [`docs/STRATEGY.md`](docs/STRATEGY.md) | Assessment, positioning, scoring, messaging, research routine |
| [`docs/FIRST_100.md`](docs/FIRST_100.md) | Who to contact on which day |
| [`docs/CAMPAIGN.md`](docs/CAMPAIGN.md) | 30-day plan, weekly review, content series |
| [`docs/TEMPLATES.md`](docs/TEMPLATES.md) | All ten templates, follow-ups and reply scripts |
| [`docs/RULES.md`](docs/RULES.md) | Gmail limits, email law, FTC disclosure, with sources |
| [`data/brands.csv`](data/brands.csv) | The brand database |
| `src/`, `tools/`, `test/` | Source code. `node tools/build.js` rebuilds `dist/`; `node --test test/run.test.js`, `node test/desk.e2e.js`, `node test/local.e2e.js`, `node test/sync.e2e.js` and `node test/layout.e2e.js` run the tests. |

## What has and hasn't been tested

26 automated tests pass, and so do three full click-throughs in a real browser. One opens the actual `OpenDoor.html` from disk. It writes, approves and logs emails, closes Chrome, comes back nine days later for the follow-up, backs up, wipes the data and restores it. Another runs the synced version in a laptop-sized and a phone-sized browser at once, including both saving at the same moment, a lost connection and moving a backup in.

Not tested: the synced version on a real phone, and a real email through your real Gmail. Your first test email does that, which is why TEST MODE starts on.
