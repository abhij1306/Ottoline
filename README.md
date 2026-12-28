# Ottoline

**Ottoline reads every payment and finds what doesn’t fit. She is an AI agent that tells you, in plain words, what is worth asking about.** She sends out a team of specialist agents, has one of them look for a normal explanation, and gives you a short list: what she found, why it matters, what would normally explain it, and the question to ask. Every figure opens to show where it came from.

Name a company and press **Find out why**: she opens its filings, shows each step as she takes it, and sets the cause beside the figure. For Etsy it takes about 15 seconds to see that $840 million of its $987 million profit was the sale of one business. The answer is kept until the figures change, so it is paid for once.

Built for the Fly.io hackmas contest. It runs on one [Sprite](https://sprites.dev) and uses four Sprites connectors: Anthropic, Box, Exa and Deepgram.

## What she does

1. **Reads the numbers.** Code takes the figures a company files with the US regulator and works out each single quarter. Companies print cash flow as "the year so far", and never print their last quarter alone, so some of these numbers appear nowhere in the filings.
2. **Gives each specialist a job** about this company: which quarters, which filings, what looks odd.
3. **Sends weak work back.** In her first real examination a specialist's headline claimed more than its evidence showed. She checked the filings herself and returned it.
4. **Looks for a normal explanation.** That is one agent's whole job, for every finding.
5. **Sets two things side by side.** Every finding is shown as the two figures or two real quotations that do not fit, one on each side of the page.
6. **Writes the answer in everyday words**, with the full working behind it. She also lists what she checked and found fine, and what she could not check. The report and its evidence go to your Box.

## How you work with her

Her whole workspace is one conversation. You hand her a company, a file or a question, and she lays findings, figures and her agents' work in front of you.

- **She says what she is chasing and why**, before each agent leaves. When something surprises her she follows it and tells you. When a worry turns out to be ordinary she drops it, and keeps a list of what she dropped.
- **Interrupt her.** What you say during an examination reaches her before her next step.
- **Challenge a finding, or give her a new document.** She looks again, alone or with a specialist, and records whether the finding stands, changes or is withdrawn. She remembers that at the next examination.
- **Ask for anything a button does**: a comparison with a rival, the figures by quarter, a new specialist, a setting.
- **She asks first.** A full examination, a daily check or a higher spending limit is only a proposal until you press the button.

Requests that need no judgement, such as "compare with Dell" or "show me the numbers", are met by code at once, without AI.

| Specialist | What it does |
|---|---|
| Sums checker | Checks that totals add up and that management's explanations fit the numbers |
| Sudden-change finder | Looks for sudden jumps, one-off gains, and figures changed later |
| Cash checker | Compares the profit reported with the cash that really came in |
| Rival comparer | Compares the company with its rivals and asks why they differ |
| Relationship checker | Finds who buys, who supplies, and who is related to whom |
| Wording checker | Compares this year's wording with last year's |
| Earnings-call listener | Listens to the recording of the call and holds what was said against the filings |
| Payments checker | Tests your own lists of payments, for example for repeats |
| Supplier checker | Looks at who gets the money: large shares, look-alike names, split payments |
| Contracts and rules checker | Holds your contracts, rules and letters against the payments |
| Explanation finder | Looks for a normal explanation of every finding |

The earnings-call listener needs the Deepgram connector, and Exa to find recordings. The payments, supplier and contracts checkers work only on private books.

## Quick checks, without AI

Type any US company and about a second later you see what stands out, in the same two-sided form. This is code only. Two dozen checks read the filed quarters and the list of filings: profit that did not arrive as cash, unpaid customer bills growing faster than sales, debt due sooner than cash allows, figures changed in a later filing, a change of auditor, a late report and more.

Each check says how unusual it is. `scripts/survey.js` runs all of them on a sample of 150 US companies of every size and counts how often each one stands out (`src/usual.json`). That count is shown beside every finding, orders the list, and is how the limits were set: a check that goes off everywhere says nothing. The survey also exposed two ways that filed data misleads, and both are handled. Some companies label a whole year's figure as one quarter, and some file two sales lines of which one leaves out part of the business.

Ottoline starts a full examination from these results, so her agents spend their time on why.

The checks then get a weight for how much each has told her so far, which is the next part.

## She learns from her own results

Ask **"What have you learned?"** and she shows the record. Every line in it comes from a round that ran.

- **Cases with a known ending.** `known/cases.json.gz` holds 1,173 real companies as they stood on one day, seen only through what they had filed by then. 283 of them later told investors not to rely on those accounts. The other 890 did not. Many are small and little known.
- **Her test.** She gets a pair of about the same size and says which one later withdrew its accounts. A coin is right 50 times in 100. With every check counting the same she was right 67 times, and after learning 70 times. That is a modest gain, measured once on 295 companies that were kept back until the learning was over.
- **A round.** She thinks of new checks, or Claude does after reading the cases she missed, without names or years. Each is one sum over filed figures with a limit. It is set on one half of the cases and kept only if it also helps on companies that played no part in setting it. In the first round she tried 31 and kept 2. In the second, Claude had six ideas after reading her misses, and none of them held on other companies, so nothing changed. All are listed with the reason.
- **An honest mark.** A quarter of the cases takes no part in any choice. `node scripts/learn.js --from none --final` opens it. On the cases that did help to choose, the score is higher, 65 before and 72 after. Of the 71 troubled companies kept back she now points at 45, up from 30, and she also points at 45 of the 224 others, up from 25.
- **Undo.** The method is data, not code (`src/method.json`). The version before is kept inside the new one, and one press brings it back.
- **What she can't change.** Spending limits, rules of conduct, access, privacy and her own tests are out of her reach. What one visitor tells her changes nothing for anyone else. She learns only when the owner asks.

Payment lists have their own test, `src/lists.js`. It builds lists with planted problems next to harmless look-alikes, such as a monthly rent or a deposit with an equal last part. She found 1,192 of 1,200 planted problems in lists made after the checks were settled, and none of 1,600 look-alikes fooled her.

## Everyday questions, and a memory

"Is Etsy healthy?", "Where does the profit come from?" and "What changed in a year?" are answered in about a second, without AI. She says whether it makes money, whether cash comes in, whether it can pay what is due, and what its own report admits. Every figure opens to its source. She gives general information and never says whether to buy.

She remembers a returning visitor: the companies they looked at, what they asked, and the questions they chose to keep open. When a new report has come out, she says what moved. All of this stays in the visitor's own browser. **Memory** shows it, and one press erases it. Files are not remembered. What she found in one is kept only if the visitor presses **Remember what I found**.

## Your own papers

Drop a contract, a set of spending rules or a letter into the conversation. It goes to the case folder in your Box, and she reads it there. PDFs, Word files, spreadsheets and text all work.

- **Ask about them.** She searches the papers and answers with the exact line. Press the source to see it marked in its place on the page. Code checks that the words really stand there, letter by letter.
- **Hold a rule against every payment.** She finds a rule and says how to test it. Code then reads the whole list: more than a limit in a month, paid after a contract ended, no name where a name is required, a name the rule does not allow, paid late. The line from the paper is shown beside the payments that do not follow it.
- **The number must be in the paper.** A limit of £4,000 is refused if the contract says £4,200.
- **It stays on watch.** A rule tested once is held against every new file you add. That part is code, so it is free. Ask her to drop a rule and she does.

## Three jobs anyone can finish

The visitors' page does whole jobs, not only quick checks. Each ends in a Word case file and a list of all its evidence, ready to download.

- **Investigate a company.** Ottoline reads twelve quarters by code, compares the company with its nearest rival, and chooses the two or three things most worth following. She sends one agent after each, all at once. Each traces its question through three years of filings and comes back with an answer, a dated trail of exact quotations, and the question to put to the company. It is marked *explained*, *partly explained* or *still open*. A second reader holds every sentence against its source. For GameStop this took about a minute and 26 cents.
- **Check your own books.** Give her a list of payments, with a contract or rules if you have them. Code tests the list at once, and her agents then hold every payment against the papers. The files stay in memory for an hour at most, are never written to disk or to Box, and go at once when you press **Forget my files**. Their text goes to Claude only when the agents work or you ask a question. She reads bank exports with money in and out, European and Indian number styles, and headings in other languages.
- **Check real payments against the rules.** The same job on the Ministry of Justice's published list, if you have no file at hand.

A finished investigation of a company is kept, so the next visitor opens it at once and it is paid for once. When a newer report comes out, she offers to look again. Copies of the case file and the evidence go to the owner's Box.

One investigation may cost 50 cents at most. A visitor can start three a day, and all visitors together share the small daily amount the owner allows.

## Her ear

"Listen to their latest call." Ottoline finds the recording a company offers on its own site, hears it through Deepgram, and sets what was filed beside what was said. In her first real call a company's business had used $4.5 million of cash in the year, and in twelve minutes nobody mentioned it.

- **Press Hear it** and that moment plays from the company's own recording, with each word marked as it is spoken.
- **Ask "What did they say about cash?"**, or about debt, customers or the year ahead. The exact sentences come back with the moment and who said them, each ready to play. If nobody mentioned it, she says so. This needs no AI, so visitors can do it too.
- **Code does the comparing**, without AI: the figures that match, the ones mentioned without an amount, and the ones never mentioned.
- **A number she did not hear clearly is refused**, unless a filing confirms it. Deepgram gives a confidence for every word, and code reads it.
- **She respects a no.** Some companies say at the start that their call may not be transcribed. She listens to the first four minutes for that, stops there and keeps nothing.
- **Each call is paid for once** and kept. A twelve-minute call costs about nine cents at most. A limit in Settings, $3 to begin with, holds for all calls together.
- **Bring your own recording.** Add an MP3, M4A or WAV to the conversation and it goes to your Box.

She names speakers by role, such as the chief executive, because a transcript often gets names wrong.

## Beside a rival

"Compare with Dell" sets two companies side by side on eight measures that mean the same for both, such as days to get paid and cash for each dollar of profit. The widest gap comes first. "Compare with a year ago" does the same with the company's own past. Code works out every figure, and rivals are offered from the SEC's own lines of business (`scripts/trades.js`).

## Private books

She doesn't only read listed companies. Put bank exports, purchase ledgers and contracts in a Box folder, and she shows every payment as a dot on a chart. Her first set was real, the UK Ministry of Justice's published list of payments over £25,000. Code read all 1,177 lines in three files and she asked about five invoices to one supplier that appear twice on the same day, for the same sums, under new numbers. It may be a simple reposting. It is worth £5.17 million to find out.

## Settings

Switch any specialist off, give it extra instructions, or write a new one. You can also ask her to do it.

## Why you can trust the numbers

A language model that writes numbers will sooner or later write a wrong one. So these agents can't.

- Every filed figure, quotation and calculation goes into an **evidence book** with a reference such as `F95`. Code does the arithmetic.
- A finding is refused if it contains a figure that is not in the evidence it cites, if a quotation is not word for word in the filing, or if it accuses anyone. It is also refused if it says a figure rose when it fell.
- **She may not ignore a normal explanation.** If the explanation finder says a finding is wrong or explained, she must drop it or write down why she keeps it, and you can read the reason.
- **A credit cancels a repeat.** Payments that were already taken back are not reported as paid twice.
- **A source checker** who has not seen the work holds every sentence against the source it cites. In one examination of 74 texts it found two references swapped between two findings, both to real quotations, and put them right.
- Open any finding's full working and choose **"Try to get a wrong number past her"**. It runs that same check on whatever you type.
- The **How she worked** tab replays each examination from the real log.

The findings are questions, not verdicts. There is no score, and no advice to buy or sell.

## Why a Sprite

- An examination is a long job with several agents at once, and it keeps its evidence book, filings and history on the Sprite's own disk. If it stops half way, she carries on from the work already handed in.
- The Sprite sleeps when nobody needs it. "Check now" looks for new filings. If you want it every day, switch it on in Settings and choose the time: that makes one automation, which wakes the Sprite, looks and lets it sleep. It is off until you do, and switching it off removes it.
- One process has two doors. The owner's needs a Fly.io login. The visitors' door can't change anything of the owner's, and runs the standard checks on any US company without AI. For questions and investigations the owner sets a small daily amount; it starts at nothing. One visitor can use only a share of it, so a script can't spend what is meant for everyone. Addresses are scrambled in memory and never written down.
- There are no keys in the code or on the machine. Claude, Box, Exa and Deepgram are reached through connectors.

## Run your own

You need Node 24 or later, and a Sprite with the Anthropic connector. Box, Exa and Deepgram are optional.

```sh
npm ci
node --test
SPRITES_TOKEN=... scripts/deploy.sh YOUR_SPRITE
```

Open the owner's door and enter a contact email in Settings. The SEC asks automated readers for one. It is kept on your Sprite and sent only to the SEC.

Each examination has a spending limit, and so do each day and the whole studio. Opus 5.6 draws the conclusions; Sonnet 5.6 does the reading.

## What she can't do

- Figures come only from filings or your own files. What was said on a call is quoted as heard, and marked as spoken words, never as a filed figure.
- Many companies offer their calls only through a player that asks for a name and an email. She does not go round that. You can add the recording yourself if you have one.
- Companies outside the US, funds and very new companies often file no quarterly figures she can read.
- A scanned PDF holds no words that code can check. What is read from one is marked as read by eye.

## Credits

Figures and filings come from the SEC's EDGAR. Calls are turned into words by Deepgram. Font: Familjen Grotesk, under the SIL Open Font License.

MIT licence.
