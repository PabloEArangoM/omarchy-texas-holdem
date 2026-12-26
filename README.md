# Texas Hold'em vs Bots

A small poker game for the Omarchy bar: you against three bots, each with its own personality. No real money, no network, no accounts.

[Léeme en español](README.es.md)

![Poker table](docs/table.png)

## Install

```bash
omarchy plugin add https://github.com/PabloEArangoM/omarchy-texas-holdem.git --enable
```

If the cards icon does not show up on the bar:

```bash
omarchy bar put io.github.pabloearangom.poker --section right
```

Tested on Omarchy 4.6. It has no other dependencies.

## Play

Click the cards icon, choose how much money you start with and press **Play**.

| Key | Action |
|---|---|
| `F` | Fold |
| `C` | Check or call |
| `R` | Bet or raise the selected amount |
| `←` `→` | Change the amount |
| `J` | Show every hand, from best to worst, with yours highlighted |
| `Enter` | Next hand, or rebuy when you are out of money |

- The top line shows your balance and how much you have won or lost. Rebuys count as losses.
- The bots have unlimited money.
- Games are not saved: closing the window ends the game.

![Hand guide](docs/hands.png)

## Language

The game starts in **English**. The first screen also offers **Español, Português, Français and Deutsch**, and remembers your choice. You can set it from a terminal too:

```bash
omarchy bar set io.github.pabloearangom.poker language es   # en, es, pt, fr, de
```

The language is the only thing the plugin stores, in its own entry of `~/.config/omarchy/shell.json`.

## How the bots think

On each turn a bot deals 150 random endings to estimate its chance of winning, using **only its own cards and the table**. It never looks at yours. Its personality then decides what to do:

| Bot | Style | Bets with a pair / two pair / three of a kind or better | Bluffs |
|---|---|---|---|
| Prudencia | Cautious | 30% / 60% / 80% | 4% |
| Dinamita | Aggressive | 65% / 85% / 95% | 20% |
| Ramiro | Balanced | 45% / 75% / 90% | 10% |

- Those betting odds apply after the first three table cards, when nobody has raised yet and the bot is likelier than average to win. They drop when someone has already raised. A very high chance of winning can make a bot bet on its own.
- A hand that is entirely on the table does not count, because everybody has it.
- Better hands bet more, and bluffs copy those sizes, so the amount alone does not give a bluff away.
- Now and then a bot bets well over the pot to scare the others.

### Tuning the odds

Everything is in `PROFILES`, at the top of [`poker.js`](poker.js):

| Setting | Meaning | Prudencia | Dinamita | Ramiro |
|---|---|---|---|---|
| `edgePre` | Advantage needed to raise before the table cards. Lower = raises more | 0.20 | 0.10 | 0.15 |
| `edgePost` | The same, after them | 0.52 | 0.32 | 0.42 |
| `limp` | Advantage needed to pay the blind. Lower = plays more hands | -0.03 | -0.12 | -0.09 |
| `margin` | Extra caution when calling a bet. Lower = folds less | 0 | -0.12 | -0.08 |
| `press` | Chance to bet with nothing / pair / two pair / better | 0, 0.3, 0.6, 0.8 | 0, 0.65, 0.85, 0.95 | 0, 0.45, 0.75, 0.9 |
| `bluff` | Chance to bet with nothing | 0.04 | 0.20 | 0.10 |
| `size` | Multiplies every bet | 0.8 | 1.2 | 1.0 |

`MAX_BOT_RAISES` limits how many raises a betting round can have before the bots stop raising, and `SIMULATIONS` sets how many endings they imagine. Restart the shell after editing (`omarchy restart shell`).

The current values came from playing and measuring 4,000 simulated hands per version, with a player who always calls:

| Version | Two or three bots see the first table cards | Two or three reach the end | Strong bot bets per hand |
|---|---|---|---|
| First | 50% | 28% | not measured |
| Bots fold less | 97% | 80% | 0.4 |
| Bots bet their hands (current) | 95% | 63% | 1.3 |

Always calling loses money. A simulated player who folds bad cards and bets good ones comes out ahead, so the bots can be beaten.

## Rules

No-limit Texas Hold'em. The big blind is 1% of your starting money and the small blind is half of that. Side pots, split pots and minimum raises follow the usual rules.

## Tests

```bash
node --test tests/poker.test.mjs
```

## Remove

```bash
omarchy plugin remove io.github.pabloearangom.poker
```

## License

[MIT](LICENSE)
