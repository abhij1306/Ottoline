# Under the Varnish

**Ottoline is an AI agent that examines a company's accounts the way a conservator examines a painting.** She leads a studio of specialist agents. They read what a company files with the US regulator, look under the surface, argue with each other, and hand you a short list of things worth asking about. Every figure opens to show where it came from.

Built for the Fly.io hackmas contest. It runs on one [Sprite](https://sprites.dev) and uses two Sprites connectors: Anthropic and Box.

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
| The ledger clerk | Your own spreadsheets and PDFs, from Box |
| The defence | The innocent explanation for every finding |

Switch any of them off, give them extra instructions, or write a new one in Settings.

## Why you can check her

A language model that writes numbers will sooner or later write a wrong one. So these agents can't.

- Every filed figure, quotation and calculation goes into an **evidence book** with a reference such as `F95`. Code does the arithmetic.
- A finding is refused if it contains a figure that is not in the evidence it cites, if a quotation is not word for word in the filing, or if it accuses anyone.
- The workspace has a box called **"Try to get a wrong number past her"**. It runs that same check on whatever you type.
- The studio tab replays each examination from the real log.

The findings are questions, not verdicts. There is no score, and no advice to buy or sell.

## Why a Sprite

- An examination is a long job with several agents at once, and it keeps its evidence book, filings and history on the Sprite's own disk. If it stops half way, she carries on from the work already handed in.
- The Sprite sleeps when nobody needs it. The night porter wakes it to look for new filings, and can start an examination by himself.
- One process has two doors. The owner's needs a Fly.io login. The visitors' door is read-only, and runs the lens and the standard tests on any US company without AI, so visitors can't spend the owner's money.
- There are no keys in the code or on the machine. Claude and Box are reached through connectors.

## Run your own

You need Node 24 or later, and a Sprite with the Anthropic connector. Box is optional.

```sh
npm ci
node --test
SPRITES_TOKEN=... scripts/deploy.sh YOUR_SPRITE
```

Open the owner's door and enter a contact email in Settings. The SEC asks automated readers for one. It is kept on your Sprite and sent only to the SEC.

Each examination has a spending limit, and so do each day and the whole studio. Opus 5.6 draws the conclusions; Sonnet 5.6 does the reading.

## What she can't do

- She knows only what is filed, plus what you put in Box. She does not hear earnings calls or know analysts' forecasts.
- Companies outside the US, funds and very new companies often file no quarterly figures she can read.
- Something read by eye from a PDF can't be checked by code, so it is marked that way.

## Credits

Figures and filings come from the SEC's EDGAR. Fonts: Young Serif and Albert Sans, both under the SIL Open Font License. The idea of an agent that questions company accounts grew out of an earlier project, fin-analyst; all the code here is new.

MIT licence.
