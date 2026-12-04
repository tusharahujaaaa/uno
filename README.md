# UNO LAN

UNO Classic, UNO Flip and UNO Show 'Em No Mercy, playable by everyone on the same WiFi in a browser (phones and laptops).

## Run it
1. Install Node.js 18 or newer on ONE computer (the host).
2. In this folder run: `npm start` (the `node_modules` folder is included; if it is missing, run `npm install` first).
3. The terminal prints an "On your WiFi" address such as `http://192.168.1.25:3000`.
4. Everyone on the same WiFi opens that address. One person creates a room; the others join with the 4-letter code (or the shared link).
5. Host picks the game, flips the rule switches, adds bots if needed, and presses Start.

If others cannot connect: allow Node.js through the host's firewall (Windows asks the first time), and check that the WiFi does not use "client isolation". Some office networks block device-to-device traffic; a phone hotspot is a good fallback.

## 3D room
The table is a 3D casino lounge: opponents sit around a felt table holding their cards, played cards fly onto the pile, and the room tints purple on the Flip dark side. Your hand stays as normal cards at the bottom. In the ☰ menu you can switch to the Classic 2D view or set 3D graphics to Low on slower phones/laptops.

## Rules and toggles
Defaults are the official Mattel rules for each game. The host can change any of them in the lobby, for example:
- **+4 on +4** (wild draw on wild draw)
- **Stack same / higher / lower draw cards**
- **Allow winning with a Wild card** and **with an action card**
- Wild Draw challenge, Jump-In, 7-0, draw-until-playable, forced play, UNO penalty size, Mercy limit, points to win.

Press "Reset to official" to restore defaults. Rules are locked once the game starts (the table menu shows the active ones).

## Tests
`npm test` runs rule unit tests and bot-vs-bot simulations of all three variants with random toggles.
