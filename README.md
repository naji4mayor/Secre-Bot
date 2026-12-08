# Secre Bot

A modular Discord community bot built with Node.js, Discord.js, and PostgreSQL.

## Features

- Slash commands
- Welcome messages
- Server setup configuration
- Kick, ban, timeout, and purge moderation
- Support tickets
- XP and level leaderboard
- Member profiles
- Join/leave logging
- A six-category Black Clover-inspired OC spin system with kingdom-locked grimoires
- Public staged character spins with up to three rerolls per category, Royal-only Family Spins, and three character creations per day

## Upload to GitHub

1. Extract `secre-bot-github.zip` on your computer.
2. Create a repository at [github.com/new](https://github.com/new).
3. In the new repository, choose **Add file → Upload files**.
4. Upload the extracted project files and folders. GitHub needs the extracted files; uploading the ZIP alone will not create the repository contents.
5. Commit the upload on GitHub.

The ZIP excludes `node_modules` and `.env`. Keep your Discord token and database credentials private; add them only to your local `.env` file or Railway's environment settings.

## Local setup

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Add the Discord bot token and application ID.
5. Add a PostgreSQL connection string.
6. Invite the bot with `bot` and `applications.commands` scopes.
7. Run `npm run db:migrate`.
8. Run `npm run deploy`.
9. Run `npm start`.

Use `/oc start` to post the public spin sequence, then `/oc spin` to reveal Race. Use the public **Next Category** button to continue and the **Reroll** button (or `/oc reroll`) up to three times per category, then `/oc finish` to save the completed character. Only the player who started the character can use the spin buttons. Administrators can use `/oc reset user` to restart another member's active spin from Race; this does not change saved characters or their daily creation count. All command responses are public in their channel. Ticket channels remain visible only to the ticket opener and bot.

## Railway deployment

1. Add this repository to a Railway project.
2. Create a PostgreSQL database and connect it to the service.
3. Set `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, and `DISCORD_GUILD_ID`.
4. Railway provides `DATABASE_URL` automatically.
5. Deploy the service.
6. Guild commands are instant when `DISCORD_GUILD_ID` is set; remove it to register global commands.
