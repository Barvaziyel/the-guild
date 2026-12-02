/** The game's privacy policy (DESIGN §16), served by the cloud saves' Worker at /privacy. Keep it true to the game. */
export const PRIVACY_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Depot: privacy policy</title>
<style>
  body { max-width: 40rem; margin: 2rem auto; padding: 0 1rem; font: 16px/1.55 system-ui, sans-serif; color: #2b2420; background: #f3ecdc; }
  h1 { font-size: 1.6rem; margin-bottom: 0.25rem; }
  h2 { font-size: 1.1rem; margin-top: 1.75rem; }
  p.updated { color: #6b6156; margin-top: 0; }
</style>
</head>
<body>
<h1>The Depot: privacy policy</h1>
<p class="updated">Updated 2 December 2026.</p>

<p>The Depot is a game. It doesn't ask who you are, and it has no ads, no analytics and no tracking.</p>

<h2>Your save</h2>
<p>Your game is saved on your phone. It holds only the game: your Depot, its made-up people, and what has happened to them.</p>

<h2>Cloud saves, if you turn them on</h2>
<p>Cloud saves are off until you turn them on in Settings. When they're on, a copy of your save is sent to the game's server, which runs on Cloudflare, so you can get it back on another phone.</p>
<ul>
  <li>There's no account. Your phone makes a recovery code, and the save is filed under a scrambled form of it (a SHA-256 hash), so the server never sees the code itself. Anyone with the code can read and replace that save, so keep it to yourself.</li>
  <li>Nothing else about you is sent: no name, email, contacts, location or device identifier.</li>
  <li>The server keeps the latest copy and one copy a day for the last three days.</li>
  <li>To remove it, turn cloud saves off in Settings and choose to delete the online copy. It's gone from the server at once.</li>
  <li>Like any website, Cloudflare handles your phone's IP address to deliver each request. The game doesn't store it.</li>
</ul>

<h2>Buying the game</h2>
<p>The one purchase, Follow the signal, is made through Google Play. Google handles the payment; the game is told only whether it's bought.</p>

<h2>Notices</h2>
<p>Notices that a crew is back are set on your phone. Nothing is sent anywhere for them.</p>

<h2>Children</h2>
<p>The game isn't made for children under 13.</p>

<h2>Changes and questions</h2>
<p>If this policy changes, the new one will be here with its date. Questions: the email address on the game's store page.</p>
</body>
</html>
`;
