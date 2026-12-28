# Under the Varnish

**Ottoline is an AI agent that examines a company's accounts the way a conservator examines a painting.** She leads a studio of specialist agents. They read what a company files with the US regulator, look under the surface, argue with each other, and hand you a short list of things worth asking about. Every figure opens to show where it came from.

Built for the Fly.io hackmas contest. It runs on one [Sprite](https://sprites.dev) and uses three Sprites connectors: Anthropic, Box and Exa.

## What she does

1. **Puts the company on the easel.** Code reads the filed figures and works out what each single quarter was. Companies print cash flow as "the year so far", and never print their last quarter alone, so some of these numbers appear nowhere in the filings. Drag the lens over the canvas to see them.
2. **Writes each specialist a brief** about this company: which quarters, which filings, what puzzles her.
3. **Sends weak work back.** In her first real examination a specialist's headline claimed more than its evidence showed. She checked the filings herself and returned it.
4. **Hears the defence.** One agent's whole job is to argue the innocent explanation.
5. **Hangs a condition report**, with what was checked and holds, what was not looked at, and the kindest reading of it all. The report and its evidence go to your Box.

You can talk to her, tell her how to work, rule on each finding, and she remembers your rulings next time.

| Specialist | Looks for |
|---|---|
| The plumb line | Totals that don't add up, and explanations that don't fit the company's own numbers |
| Raking light | Sudden jumps, odd signs, reserves released, figures changed later |
| The scales | Profit against cash, deposits, late payment, sold receivables, borrowing |
| The sister piece | Rivals beside the company, and why they differ |
| Provenance | Who the customers, suppliers and related parties are |
| Ultraviolet | Wording that changed between two years' filings |
| The sitter | What management said on earnings calls and in the news, held against the filings |
| The ledger clerk | Your own spreadsheets, from Box: repeated payments, round sums, who gets the money |
| The paymaster | Who is paid from your books, for what, and where that breaks its usual pattern |
| The archivist | Contracts, invoices and notes in Box, held against the entries |
| The defence | The innocent explanation for every finding |

The sitter works only with the Exa connector. The clerk, the paymaster and the archivist work only on private books.

## Private books

She doesn't only read listed companies. Hang your own books: put bank exports, purchase ledgers and contracts in a Box folder, and the canvas becomes one dab per payment. Her first set was real, the UK Ministry of Justice's published list of payments over £25,000. Code read all 1,177 lines in three files and she asked about five invoices to one supplier that appear twice on the same day, for the same sums, under new numbers. It may be a simple reposting. It is worth £5.17 million to find out.

Visitors can test a list of their own without an account. It is tested in memory by code, with no AI, and nothing is kept.

## Settings

Switch any specialist off, give it extra instructions, or write a new one.

## Why you can check her

A language model that writes numbers will sooner or later write a wrong one. So these agents can't.

- Every filed figure, quotation and calculation goes into an **evidence book** with a reference such as `F95`. Code does the arithmetic.
- A finding is refused if it contains a figure that is not in the evidence it cites, if a quotation is not word for word in the filing, or if it accuses anyone.
- **A proofreader** who has not seen the work holds every sentence against the source it cites. In one examination of 74 texts it found two references swapped between two findings, both to real quotations, and put them right.
- The workspace has a box called **"Try to get a wrong number past her"**. It runs that same check on whatever you type.
- The studio tab replays each examination from the real log.

The findings are questions, not verdicts. There is no score, and no advice to buy or sell.

## Why a Sprite

- An examination is a long job with several agents at once, and it keeps its evidence book, filings and history on the Sprite's own disk. If it stops half way, she carries on from the work already handed in.
- The Sprite sleeps when nobody needs it. The night porter wakes it to look for new filings, and can start an examination by himself.
- One process has two doors. The owner's needs a Fly.io login. The visitors' door is read-only, and runs the lens and the standard tests on any US company without AI, so visitors can't spend the owner's money. The owner can set a small daily amount for visitors' questions; it starts at nothing.
- There are no keys in the code or on the machine. Claude, Box and Exa are reached through connectors.

## Run your own

You need Node 24 or later, and a Sprite with the Anthropic connector. Box and Exa are optional.

```sh
npm ci
node --test
SPRITES_TOKEN=... scripts/deploy.sh YOUR_SPRITE
```

Open the owner's door and enter a contact email in Settings. The SEC asks automated readers for one. It is kept on your Sprite and sent only to the SEC.

Each examination has a spending limit, and so do each day and the whole studio. Opus 5.6 draws the conclusions; Sonnet 5.6 does the reading.

## What she can't do

- Figures come only from filings or your own files. She reads published transcripts of earnings calls through web search. Transcripts can contain mistakes, so a quotation from outside the filings is marked as such.
- Companies outside the US, funds and very new companies often file no quarterly figures she can read.
- Something read by eye from a PDF can't be checked by code, so it is marked that way.

## Credits

Figures and filings come from the SEC's EDGAR. Fonts: Young Serif and Albert Sans, both under the SIL Open Font License.

MIT licence.
