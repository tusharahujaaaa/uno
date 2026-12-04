# Deploying UNO online (Render + Vercel)

The Node server (rooms, rules, WebSockets) runs on **Render**. The static page runs on **Vercel** and talks to Render.
(Render alone also works: it serves the page too. Vercel is optional.)

## 1. Push to GitHub
```
cd uno-lan
git init && git add . && git commit -m "UNO"
git branch -M main
git remote add origin https://github.com/<you>/uno-online.git
git push -u origin main
```

## 2. Render (server)
1. render.com -> New -> Web Service -> pick the repo. It reads `render.yaml`.
   Or set manually: Runtime Node, Build `npm install --omit=dev`, Start `node server.js`, Health check `/healthz`.
2. Deploy. You get a URL like `https://uno-lan.onrender.com`. Open it - the game should already work there.
3. Free plan sleeps after ~15 min idle (first load takes ~30 s). Paid plan avoids that.

## 3. Vercel (frontend)
1. Edit `public/config.js` and set: `window.UNO_SERVER = 'https://uno-lan.onrender.com';` (your Render URL). Commit and push.
2. vercel.com -> Add New -> Project -> import the repo. Framework: Other. `vercel.json` already sets the output folder to `public`, no build step.
3. Deploy. Share the Vercel URL; room links (`?room=ABCD`) work on it.

## Notes
- Game state lives in the server's memory: a Render restart or redeploy ends running games.
- Keep one Render instance (WebSocket rooms are in-process).
