# Book a job (test version)

Open `index.html` in a browser. There is no build step or server.

- **Client view**: pick a trade and task, mark free times, add photos and the setting, then chat.
- **My view**: requests, one-to-one chats, booking a time, and a schedule where times can be blocked.

Data is saved only in the browser (`localStorage`). Two windows in the same browser
stay in sync, so you can play both sides. Real clients on their own phones need a
backend with accounts, a database, photo storage and notifications.

Trades and tasks are in `TRADES`, and time slots in `SLOT` and `HRS`, near the top of the script.
