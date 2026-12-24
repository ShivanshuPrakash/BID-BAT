# BID&BAT (Node.js)

Real-time multiplayer IPL-style player auction. Node.js server (plain `http` + `ws`), no build step.

## Run
1. Install Node.js 18 or newer from https://nodejs.org (LTS).
2. In this folder:

       npm install
       npm start

3. Open http://localhost:8000 . One person creates a room, the others join with the 5-letter code.

Playing with friends over the internet: expose port 8000, e.g. `npx ngrok http 8000` or `cloudflared tunnel --url http://localhost:8000`, and share the link. Set another port with `PORT=3000 npm start` (Windows PowerShell: `$env:PORT=3000; npm start`).

## Test
    npm test          # 18 rule tests (engine)
    npm run e2e       # real WebSocket flow: create, join, select, bid, sold, reconnect, late-join refused

## Layout
- src/engine.js    all game rules
- src/server.js    HTTP + WebSocket server
- public/          UI (index.html, style.css, app.js): scoreboard look, team colours, gavel animation, sound toggle
- data/players.json  339 players: name, type, overseas, wicketkeeper (review/edit freely)

## Player photos
Real player photos are not bundled (they are copyrighted). Each flashcard shows a designed placeholder with the player's initials.
To show a photo, drop it in `public/photos/` named after the player, e.g. `devon-conway.jpg` (jpg, jpeg, png or webp). It appears
automatically, no restart needed. See `public/photos/README.txt`. Only use photos you have the right to use.

## Wishlist
During player selection, tap the star on a player to wishlist him (this also adds him to the auction pool). Your wishlist is private.
When a wishlisted player comes up, you get an alert with a one-tap bid button, and the "My wishlist" panel tracks every wishlisted player (coming up, on stage, sold, unsold).

## Host controls during the auction
Pause/resume, **End auction** (two clicks), and the **Pools left** bar: tap a pool to bring it forward as the next pool.

## Notes
- Batting hand and bowling style in `data/players.json` (fields `bat`, `bowl`) were filled in from general cricket knowledge and may contain errors: please review.
- Defaults: purse 120 Cr, base price 1 Cr, bid buttons 10/25/50 lakh (all changeable by the host). Money is stored in lakhs (100 L = 1 Cr).
- Host can end the auction at any time (two clicks to confirm). Venue = state, ground and conditions dropdowns. Rooms live in memory: restarting the server loses them.
- 2025 roles come from CricTracker; 2024 roles and overseas/keeper flags were filled in by hand - please review.

## Trades and saving teams
- The 🔁 Trades button (top bar) jumps to the trade panel. Trades work during the auction and after it.
- Offer players both ways plus cash (I pay / I receive, in Cr). The other team can Accept, Reject or Counter.
- Press **Save team** when your XI is ready (teams with fewer than 11 players can save as they are). When every team has saved, the final squads and playing XI screen appears. A new trade unlocks the teams involved until they save again.

## Team rankings (after the auction)
When every team has saved, the final screen grades each team S, A, B or C and writes a report with pros and cons for every section. Grades use only `data/stats.json` and ignore money spent and purse left. Stats are never sent to players during the auction.

- **Playing XI score** (what decides S/A/B/C): openers (slots 1-2), middle order (3-5), hitting and finishing (6-8), batting depth, pace attack, spin attack, bowling by phase (powerplay, middle, death, rated over by over), and team balance. Each batter is rated for the slot he is placed in (a usual opener placed at No. 7 is rated as a No. 7). Spin and pace are judged by overs bowled, so one good spinner plus part-timers is fine.
- **Impact player** and **bench strength** get their own rating and pros/cons and are not part of the XI score.
- The **conditions** chosen by the host shift the ratings (spin on turning pitches, pace on green tops, hitters on flat tracks, and so on). See `CONDS` in `src/rating.js`.
- Tier cut-offs are `CUTS` in `src/rating.js`; `node test/calibrate.js` prints the score spread of random teams to re-tune them.
- Players marked low confidence had thin public data; the report says so. Edit `data/stats.json` to correct any rating.

## Player list and team picker
`data/players.json` now has 399 players: the auction lists plus everyone who played at least one IPL 2024 or 2025 match (including retained stars such as Virat Kohli). Each player has a `team` and `season`: the franchise of his most recent season. On the selection screen use the **Team squad** dropdown to view one team and tick players, or press "Select all". Players with no `team` appear under "Other players". Squad lists were compiled from public pages and may have small errors; edit `team`/`season` in `data/players.json` to correct them.

## Removing a team
The host sees a **Remove** button (press twice to confirm) next to every other team in the lobby and in the squads list. A removed team is disconnected and cannot bid, trade or rejoin. If it held the top bid, that bid is void and the player restarts from base price. Its squad stays on record, and it is ignored when checking whether the auction is over, whether everyone has saved, and in the rankings.

## Bid buttons, reloads and logos
- Default bid buttons are +1 Cr, +2.5 Cr and +5 Cr (host can change them in settings; values are in lakh).
- Reloading the page puts you straight back in your room. If the room no longer exists (server restarted) you land on the start screen.
- Team logos: put `CSK.png`, `MI.png`, `RCB.png` ... (png, svg, jpg or webp, named with the team code) in `public/logos/`. Reload the page to see them. Without a file the coloured badge is used.

## Home
Click the BID&BAT logo to go to the home screen. Your team stays in the room, and a "Rejoin room" button brings you back.

## Invite link
In the waiting room the host sees an invite link (`http://<address>/?room=CODE`) with a **Copy invite link** button. Opening it shows the join form with the room code filled in. When playing over ngrok, open the ngrok address yourself first, so the copied link uses that address.

## Going back
- **⌂ Home** (top bar) or the BID&BAT logo: leave to the home screen, then use "Rejoin room" to return.
- **← Back to waiting room** (host, during player selection): returns everyone to the waiting room. Picks are cleared, teams and settings stay. Once the auction has started it cannot be rewound; use Pause, End auction or Remove team instead.

## Bidding rules added
- **Early sale:** when every other team has passed (or cannot bid any more), the top bidder wins at once without waiting for the timer. If nobody bids and everyone passes, the player goes unsold.
- **Custom bid:** type an amount in Cr (for example 15) in the Custom bid box and press "Bid this amount". It must be higher than the current bid by at least the smallest bid step, and within your purse. A jump of more than 5 Cr triggers a full-screen "NEW BID" alert with money rain, and all bid buttons are locked for 3 seconds so nobody taps +1 Cr by accident. Constants: `BIG_JUMP` and `BIG_LOCK` in `src/engine.js`.

## Playing XI order
The XI is a batting order: slots 1 and 2 open. Drag a player onto another to swap, use the ▲ ▼ buttons to move, and drag a bench player onto an XI slot to replace the player there. Buying players or trading never resets your lineup; new players join the bench and traded-away players leave the XI. Your unsaved lineup is also remembered if you reload.

## Auction order
Host can pick **Mix** to jumble every selected player into one random order (a surprise), or keep pool by pool.

## Look & feel additions
- **Jersey cards**: each player is a shirt in his team's colours with the surname on the back.
- **Team bid bar**: above the lot, every team's purse and squad count; the leading bidder is highlighted, teams that can't bid (squad full, overseas limit, low purse, passed) are greyed with the reason.
- **Squad board**: the final screen shows each team's XI on a pitch in batting order, with impact player and bench.

## Logos, flags and the franchise SOLD animation
- Team logos are in `public/logos/<CODE>.png` (all ten teams). They show in the team picker, badges and results.
- A flag picture can be set per team in `public/flags/<CODE>.jpg`; Punjab uses its own picture. Teams without one get a flag in their colours with the logo.
- Players who pick an IPL franchise get a longer SOLD animation: waving flag, brick wall breaking, jersey with initials, SOLD stamp and confetti. Custom teams keep the hammer. It is skipped when the system asks for reduced motion.
- Team report sections show a short summary with a **Read more** button that opens the full strengths and concerns.

## Player photos and the Kohli moment
- Put a player photo in `public/photos/<player-name>.jpg` (lower-case, hyphens, e.g. `virat-kohli.jpg`). It replaces the jersey on his auction card. Virat Kohli's photo is already included.
- A volume slider sits next to the sound button in the top bar. It scales every effect (hammer, coins, wall crash, big-bid sounds) and is remembered in the browser.
- During the auction the host can tap **Mix** in the pool bar to jumble every player still to come into one surprise order (tap a pool to go back to pool order).
- Virat Kohli has a special sold animation for any team: the throne picture (`public/epic/virat-kohli.jpg`), "The King" title, a gold shockwave, a counting price and fireworks. The pause after his sale is longer (6.6 s). To add another player, add him to `EPIC` in `src/engine.js` and `public/app.js` with a picture in `public/epic/`.

## Impact players, team sheet and rankings list
- Each team picks **two impact players**: one if you bat first (comes on when you field, usually a bowler) and one if you bowl first (comes on when you chase, usually a batter). The same player can fill both, so one extra player is enough. The report rates each choice for its situation.
- The final screen shows each team as a **plain text sheet** (XI in batting order, captain, keeper, overseas, both impact players, bench) with a **Copy team** button and a **Copy all teams** button for pasting into another AI.
- Rankings are a collapsed list in rank order. **Expand** a team to see the section scores, Read more pros and cons, impact players and bench.
- Data fixes: Noor Ahmed is overseas; Abhishek Sharma, Naman Dhir, Nitish Rana, Tim David and other batters are now Batsmen, and Ashwin, Harpreet Brar and a few others are Spinners; duplicate entries for Vyshak and Arshad Khan were removed (399 players).

## Ratings from real ball-by-ball data

Player ratings are now computed from cricsheet IPL ball-by-ball files (`tools/build_stats.py`, output `data/computed.json`, name map `tools/cricsheet_map.json`).
- Batters: runs above the league average per 100 balls (wickets cost ~18 runs), overall and for powerplay / middle / death. Bowlers: runs saved per over (wickets valued the same way), by phase.
- Recent seasons count most (each season back keeps 55% of the weight), so retired players fade and new players with a good first season rate fairly. Small samples are pulled toward the league average, not toward zero.
- Role ratings depend on where a player really bats (average batting position). Overs for all-rounders come from how often and how much they really bowl.
- About 323 of 399 players have IPL data. The rest (debutants, uncapped, overseas newcomers) keep the older researched rating and show "limited IPL data".
- To rebuild after new matches: `python3 tools/build_stats.py <folder of cricsheet IPL json files>`.
- Tier cut-offs were recalibrated for the new scale (`node test/calibrate.js`).

## Career vs recent form, and the numbers behind each grade
- A player's rating blends the last seasons (recent weighted most) with his 2016-26 career. Players still active keep credit for a long record (proven match winners such as Bumrah are not dropped for a quiet spell); players who have not played since 2024 rely on recent data only.
- "Read more" under each ranking section now ends with "The numbers behind this grade": for each player an **Overall profile (2016-2026)** and a **Last 2 years (2024-2026)** table (runs, strike rate, average, phase strike rates, or overs, wickets, economy, dot balls, phase economy), a season-by-season bar chart, and a plain verdict (proven, rising, dropping, limited data).
- Team cards are now drawn as images. Each team shows a card with Copy image and Copy as text; the final bar has Copy all as image and Copy all as text. If the browser blocks image copy, the PNG is downloaded instead.

## Legend sold-animations
Nine players get their own sold animation, with sound, instead of the standard franchise one: Virat Kohli (The King, the longest and biggest: floodlights, lightning, throne reveal, 18, crown, fireworks, gold rain), Jasprit Bumrah (Boom Boom), Hardik Pandya (Clutch Pandya), KL Rahul (Kamal Lajawab), Rajat Patidar (Hamza Ali Mazari), Bhuvneshwar Kumar (Swing King), Josh Hazlewood (Hazel God), Shreyas Iyer (Sarpanch Sahab) and Shubman Gill (Prince of Cricket).
- Code: `public/legends.js` (`LEGENDS` table at the top: names, titles, colours, timings). The engine holds the result screen for the animation length (`LEGEND_GAP` in `src/engine.js`; keep it at `dur + 0.4 s`).
- Pictures: the animation uses `public/epic/<player-name>.jpg` if it exists (for example `public/epic/jasprit-bumrah.jpg`), otherwise the normal player photo from `public/photos/`.
- To add a legend: add a row in `LEGENDS` and in `LEGEND_GAP`; pick one of the existing themes (boom, clutch, silk, dark, swing, divine, panch, royal, king).
- With "reduce motion" turned on in the system, the simple animation is used instead.

The legend scenes have a dark cinematic layer in front of the picture: drifting smoke, fire along the bottom, thunderstorm flashes with bolts and rumble (and rain for Bhuvneshwar). Strength per theme is in the `ATM` table in `public/legends.js`. The posters in `public/epic/` are the pictures used for the animations.

Extra legends: Rohit Sharma ("Hitman Sharma": sixes flying out of the ground, big 45) and MS Dhoni ("Thala for a reason": Tamil தல, parai drum beats, whistle, temple-lamp fire). Their animation posters are `public/epic/rohit-sharma.jpg` and `public/epic/ms-dhoni.jpg`; the cards keep the normal photos from `public/photos/`.
Kohli now has a stylised lion that roars behind him (jaw drops, eyes flare, claw marks tear across the screen, mane burns, real roar sound) twice during the scene.

## Head to head (compare two teams, play 1,000 matches)

After the rankings appear, the **Head to head** button lets you pick any two teams.

- The **?** button next to the title explains what is measured and what it does not mean (luck, limited data, XI only). A reminder line also sits under every result.
- **Compare stats** shows, line by line (openers, middle order, finishers, lower order, powerplay / middle / death bowling), how many runs each side adds or saves per match, plus the biggest contributors and weakest links with their IPL numbers.
- **Play 1,000 matches** simulates the two playing XIs and gives a win percentage for each, the average score, and the first five matches.

How it works (`src/h2h.js`): a team's expected score is the league average (2024–26) plus the runs its batters add, minus the runs the other side's bowlers save. It uses the same cricsheet-based player values as the ratings. Each match adds normal match-to-match swing (about 29 runs), and players with little IPL data add extra uncertainty, so the result is an estimate, not a promise.

Notes: only the playing XI counts (not impact players); picking the teams in either order gives the same answer; both teams must have saved their XI.

## Playing XI: any batting slot

The XI builder has 11 fixed batting slots. You can fill them in any order, for example put a bowler straight into slots 10 and 11 and leave the rest empty. Tap an empty slot and then a bench player, drag a player onto a slot, or tap a bench player to fill the first empty slot. The ▲ ▼ buttons move a player into the next slot even if it is empty. Save is available once all 11 slots are filled.

## Jos Buttler, "Jos the Boss"

Legend animation `boss` (pink spotlights, three big hits, camera flashes, confetti, a huge BOSS word). Card photo: `public/photos/jos-buttler.jpg`; animation picture: `public/epic/jos-buttler.jpg`.

## Smoother animations

Legend animations draw on smaller canvases (about one million pixels), reuse cached glow images, and no longer use film grain, full-screen blends, animated blur or shadow blur. The animation also watches its own speed: on a slow computer it quietly drops the smoke, fire, flashes and shake, and keeps that setting for the next animations. The background dust pauses while a legend plays.

## Kohli: predator eyes, and the Elite players button

The cartoon lion is gone. The eyes were tried and removed; the Kohli animation will be redesigned later.

In player selection there are two buttons. **👑 Add legendary players** ticks everyone who has a sold animation. **★ Add elite players** ticks everyone who has a card photo but no animation. Tap again to remove them. Use both to add everyone. They read `public/photos` and the table in `public/legends.js`, so new photos and animations join automatically.

## Sold animation shows the player photo

When a player who has a card photo is sold (and has no legend animation), the sold screen shows his photo in a framed picture instead of the jersey. Players without a photo still show the jersey.

Photos added for: Sunil Narine, Rishabh Pant, Mohammed Siraj, Kuldeep Yadav, Mohammed Shami, Sai Sudharsan, Trent Boult, Kagiso Rabada, David Miller, Mitchell Starc, Heinrich Klaasen, Nitish Kumar Reddy, Travis Head, Pat Cummins, Devdutt Padikkal, Tim David, Krunal Pandya, Varun Chakravarthy, Vaibhav Suryavanshi (all elite players now). Shimron Hetmyer has a joke placeholder: replace public/photos/shimron-hetmyer.jpg with a real photo (480x600) whenever you like.

More elite photos: Jofra Archer, Noor Ahmed, Marcus Stoinis, Yuzvendra Chahal, Marco Jansen.

Selection list view: tapping Legendary or Elite ticks the group and shows just those players below, so single players can be unticked or ticked again. Chips under the search bar switch the view: All players, Legendary, Elite, Legendary + Elite. Legendary names carry a crown and elite names a star.

## Start page (one screen)

Everything is on one page: a carousel of team logos (‹ › arrows, tap a side logo, keyboard arrows, or swipe), then your name, the room code if you join, and one button. The whole screen background changes with the team. The last card is **Custom team**: type a team name and pick your flag colour, and the auction theme follows it. The arrows and the button never move, because the logo area has a fixed size. If someone in the room already has your team you get a message and can pick another.

Client only (`entryHTML`, `tpApply` in `public/app.js`, `.land*` in `style.css`); the server protocol is unchanged.

## Player photos appear instantly

All card photos and sold posters are loaded in the background as soon as the player list arrives, so a card shows its photo the moment the player comes up (no jersey first, no slow fade-in). The jersey is only used for players without a photo or if a photo file is missing. The gentle floating of the player card was removed. Photos are cached by the browser for 10 minutes.

## Quick sell

During the auction every squad card (XI, bench and impact slots) has a 💰 button. Tap it, then tap again ("Sell for ₹X?") to confirm. You get half of what you paid back, the player leaves your XI, bench or impact slot, and he goes back into the auction (at the end of his own pool, or into the unsold list if all pools are finished, where the host can re-auction him). The team that sold him cannot buy him back. Everyone else sees a notice. Not available once the auction has ended (trades still are).

## Trade messages

Every offer, counter, accept and reject can carry an optional short message (up to 200 characters). Each trade shows its message log, and a toast tells you when an offer arrives or when your offer is answered, with the other side's message.

## Virat Kohli's auction

While Kohli is up for bidding (not for any other player):
- **Entrance:** "THE KING HAS ARRIVED / THE GOAT IS BACK" plays once with a boom, a crowd swell and a clap chant. It does not block clicks, and Kohli's bidding timer gets 3.5 extra seconds so nobody loses time (`INTRO_GAP` in `src/engine.js`).
- **Fire theme:** the whole screen turns dark red and orange with flickering edges, flame tongues along the bottom, and rising embers (`public/kohli.js`, `body.kohli` in `style.css`).
- **Cash flow:** every bid sends rupee notes flying up the screen with a cash sound.
- When he is sold the theme switches off and his existing sold animation plays.
On slow computers the embers and flames are reduced or switched off automatically (same speed check as the legend animations), and reduced-motion settings turn the effects off.

## Impact player can also be in the XI
There is no toss, so a player in the playing XI can also be named as an impact player (bat first, bowl first, or both). On an XI card tap ⚡ to switch: bat first, bowl first, both, none. An overseas player already in the XI does not count as an extra overseas player.

## Rating changes
Virat Kohli's batting is raised (opening 71 to 83, middle order 70 to 82) and Hardik Pandya's pace bowling from 39 to 52. Set in `TUNE` in `src/rating.js`; it also feeds head to head.

## Player ratings rebuilt (runs added per match in the role)
Batting ratings used to compare runs per 100 balls and ignored how many balls a batter really faces, which flattered finishers (Stubbs 79) and undersold openers (Abhishek 62). Now:
- `tools/build_stats.py` measures each batter per phase against the league average of that season, with a dismissal costing 20 / 16 / 9 runs (powerplay / middle / death) and recent seasons weighted 1 / 0.45 / 0.2.
- `src/rating.js` multiplies those rates by the balls a batter in the slot really faces (`SLOT_BALLS`, `SLOT_MIX`), giving runs added per match, and places that on a 0 to 100 scale per role (`ANCHORS`). Short records are pulled toward average. There is no separate career blend any more: IPL recent form leads.
- Every player now has a "Why this rating" box (recent seasons, phase numbers, usual innings, rating per role) in the ranking details, and the ranking panel has a "How player ratings are worked out" explainer.
- Only Hardik Pandya's pace bowling is hand-set (`TUNE`, 52).
- Team tier cut-offs (`CUTS`) were re-checked with `node test/calibrate.js`; head to head uses the same player numbers and its spread is unchanged.

## Accounts and saved palettes
- Type a username and a PIN (4 to 8 digits) on the selection screen. A new username creates the account. No email. A forgotten PIN cannot be recovered.
- A palette is a named list of players, tagged with the room sizes it suits (3, 4, 5 and so on). The ones matching your room are shown first.
- Only the host sees and loads palettes. Loading fills one shared pool that every friend can add to or remove from for **this game only**. The saved palette changes only if the host saves it.
- Everyone presses **Ready** to lock the pool. The host can then close selection and start.
- The host chooses when saving: update the loaded palette, or save a new one. Agreed rating changes are saved with it.

### Keeping accounts after a redeploy (Render)
Render's free disk is wiped on every redeploy or sleep, so accounts and palettes need a small free database:
1. Make a free Postgres database (for example at neon.tech or supabase.com) and copy its connection string (it starts with `postgres://`).
2. In Render open your service, then Environment, add `DATABASE_URL` with that string, and save. Render restarts the app.
3. That is all. The app creates its own table. Without `DATABASE_URL` it saves to `data/store.json`, which is fine on your own computer.

## Rating changes by agreement (optional)
The host opens "Adjust ratings" during selection and proposes up to 10 points up or down for a player. Everyone must agree. A player who disagrees can send a different number; the host can put it to a new vote. Anyone who is not the host can suggest a number to the host. Changes lock when the auction starts and feed the team rankings, head to head and the "Why this rating" box.

## Late joining
Open the invite link during the auction and you wait in a waiting screen. The host gets a pop-up with the players left, how many places the other teams still need, and the purse offered (the average of everyone's purse now). The host lets you in or says not now, and everyone is told. You bid from the next player. Results show "joined late".

## Team badge designer
When you choose a custom team on the start page you can design a badge (shape, colours, pattern, symbol or animal, letters). It is drawn in code and shows everywhere your team shows, including the team-card image.

## How a game runs now (host picks, waiting arena)
1. The host creates the room, sets the purse and rules, and shares the invite link. Friends can join straight away, including while the host is choosing players.
2. There is no picking round for friends. Only the host picks the players (by hand or by loading a saved palette).
3. When the host presses "Done picking", everyone moves to the **waiting arena**. Friends see the full list, can wishlist players, and can type the name of a missing player. Everyone sees the request, and the host adds the player or dismisses it.
4. Every friend presses **Ready**. The host can start the auction once all friends are ready.
5. Settings in the waiting room: **Quick sell** on or off (off removes the button for everyone), and **Joining after the auction starts**: "I will decide each time" or "Not allowed".
6. A friend who opens the link mid-auction waits while the host gets a pop-up. The pop-up shows the average purse of the other teams. The host can type any purse (or tap "+10 Cr"), then lets him in or says not now.

## Old IPL players (till 2020)
`data/players.json` also has 266 players who were in an IPL playing XI (8 or more matches) up to 2020 and are not in the current pool, marked `legacy: true`. Each sits on the current franchise he played most for (Delhi Daredevils = DC, Kings XI = PBKS, Deccan Chargers = SRH); players who only played for defunct teams were spread over the franchises. Their ratings come from their own IPL career up to 2020 (`tools/build_stats.py`, recency counted from their last season). Type, wicketkeeper and overseas are worked out from the data (overseas = played international cricket for a country other than India); batting hand and bowling style are not in the data. Rebuild with `python3 tools/add_legacy_players.py <ipl json> <t20 json> 8` then `python3 tools/build_stats.py <ipl json>`.

## Waiting room and picking (current flow)
Everyone picks the players they want and presses Ready; a player chosen by two teams counts once. The auction needs at least squad size x number of teams players. The host can set a selection timer, remove a team, and start the auction. Only players who were in an IPL playing XI from 2022 to 2026 can be picked (`data/recent_ids.json`, rebuilt with `python3 tools/build_recent.py <ipl json dir>`). The only older players kept are AB de Villiers, Chris Gayle and Suresh Raina; the other old players added earlier were removed.

## Computer teams and trade alerts
In the lobby settings the host picks 0 to 6 computer teams (Aggressive Ambani, Cautious Chacha, Sixer Singh, L Punjabi, Silent Sethji, Last-ball Lala). They join when the auction starts with a random funny name and style (Aggressive Ambani, Cautious Chacha, Bargain Bhai ...), the same purse and squad rules as everyone, and bid from the same stats-based ratings with some randomness. They answer after a short human-like pause, never trade, and get an automatic playing XI at the end. Finished trades between teams show in a "Trade alerts" panel under Live activity.

## Smarter bots, elite animations, suggested XI
- **Bots plan a balanced squad** (about 30% batters with a keeper or two, 17% all-rounders, 13% spinners, the rest pace bowlers) and never buy far beyond that plan. Each bot also plans its money: it keeps enough to fill the remaining spots, can spend only a share of the spare money early (more as the squad fills), and never pays more than 30% of a full purse for one player. Within that, the price ceiling is random for every bot and player, so nobody can learn a fixed cap.
- **Trading with bots** is a lobby setting ("Trade with computer teams"). A bot answers after a few seconds: it accepts when what it gets (players weighted by its needs, plus cash) is worth clearly more than what it gives, says "close, add about X" when near, and refuses otherwise.
- **Elite animations** (`public/legends.js`) are back for Kohli, Rahul, Patidar, Hardik, Bumrah, Bhuvneshwar, Hazlewood, Shreyas, Rohit, Dhoni, Buttler, Gill, plus new ones for ABD (alien saucer, balls shot in all 360 degrees) and Gayle (red planet, sixes out of the world). They start in a light mode and drop extra effects by themselves if frames get slow. Every other sale and every unsold player gets the hammer strike.
- **Suggest a balanced XI** picks 5 batters, 2 or 3 all-rounders and the rest bowlers (a spinner if the squad has one), best rated first, at most 4 overseas, and orders the batting by each player's real average batting position (openers first, bowlers last).

Price effects: for Kohli, rain and falling rupee signs appear from 10 Cr and grow at 20, 30 and 40 Cr (one rain layer plus 4 to 14 rupee signs). For ABD, the fog goes from 3 to 8 patches in more colours, and stronger, at each 10 Cr; the first two patches follow the colour of the team holding the bid. Both are CSS-only (no canvas) and switch off when his bidding ends.
