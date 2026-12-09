import fs from "node:fs/promises";
import path from "node:path";
import express from "express";
import {
  Client,
  Collection,
  Events,
  ActivityType,
  GatewayIntentBits,
  Partials,
} from "discord.js";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { pool } from "./db/client.js";
import { migrate } from "./db/migrate.js";
import { awardMessageXp } from "./utils/leveling.js";
import { getSecreAutoResponse } from "./utils/secre-autoresponder.js";
import { enterGiveaway, processExpiredGiveaways } from "./utils/giveaways.js";

if (!config.token || !config.clientId) {
  throw new Error("DISCORD_TOKEN and DISCORD_CLIENT_ID are required.");
}

await migrate();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel],
});
client.commands = new Collection();

const here = path.dirname(fileURLToPath(import.meta.url));
const commandFiles = (await fs.readdir(path.join(here, "commands")))
  .filter((file) => file.endsWith(".js"));

for (const file of commandFiles) {
  const command = await import(`./commands/${file}`);
  client.commands.set(command.data.name, command);
}

async function logToGuild(guild, title, description) {
  const result = await pool.query(
    "SELECT log_channel_id FROM guild_settings WHERE guild_id = $1",
    [guild.id],
  );
  const channelId = result.rows[0]?.log_channel_id;
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId);
  if (channel?.isTextBased()) await channel.send(`**${title}**\n${description}`);
}

client.on(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  processExpiredGiveaways(readyClient).catch((error) => {
    console.error("Could not process expired giveaways:", error);
  });
  const giveawayTimer = setInterval(() => {
    processExpiredGiveaways(readyClient).catch((error) => {
      console.error("Could not process expired giveaways:", error);
    });
  }, 30_000);
  giveawayTimer.unref();
  readyClient.user.setPresence({
    activities: [{ name: "sealing away demons", type: ActivityType.Playing }],
    status: "idle",
  });
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isModalSubmit() && interaction.customId === "modapp:submit") {
      await client.commands.get("modapp")?.handleModalSubmit(interaction);
      return;
    }

    if (
      interaction.isButton() &&
      (interaction.customId.startsWith("modapp:approve:") ||
        interaction.customId.startsWith("modapp:reject:") ||
        interaction.customId === "modapp:next")
    ) {
      await client.commands.get("modapp")?.handleButton(interaction);
      return;
    }

    if (interaction.isButton() && interaction.customId.startsWith("giveaway:enter:")) {
      const messageId = interaction.customId.slice("giveaway:enter:".length);
      await enterGiveaway(interaction, messageId);
      return;
    }

    if (
      interaction.isButton() &&
      (interaction.customId.startsWith("oc:reroll:") ||
        interaction.customId.startsWith("oc:next:"))
    ) {
      const [, action, ownerId, stage] = interaction.customId.split(":");
      if (interaction.user.id !== ownerId) {
        await interaction.reply({
          content: "Only the player who started this character can use its spin buttons.",
        });
        return;
      }

      const command = client.commands.get("oc");
      const handler = action === "reroll" ? command?.reroll : command?.spin;
      if (!handler) throw new Error(`OC ${action} handler is not available.`);
      await handler(interaction, stage, true);
      return;
    }

    if (!interaction.isChatInputCommand()) return;
    const command = client.commands.get(interaction.commandName);
    if (!command) return;
    await command.execute(interaction);
  } catch (error) {
    console.error(error);
    const payload = { content: "Something went wrong while running that command." };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
});

client.on(Events.GuildMemberAdd, async (member) => {
  const result = await pool.query(
    "SELECT welcome_channel_id FROM guild_settings WHERE guild_id = $1",
    [member.guild.id],
  );
  const channelId = result.rows[0]?.welcome_channel_id;
  if (channelId) {
    const channel = member.guild.channels.cache.get(channelId);
    if (channel?.isTextBased()) {
      await channel.send(`Welcome to **${member.guild.name}**, ${member}!`);
    }
  }
  await logToGuild(member.guild, "Member Joined", `${member.user.tag} (${member.id})`);
});

client.on(Events.GuildMemberRemove, async (member) => {
  await logToGuild(member.guild, "Member Left", `${member.user?.tag || member.id} (${member.id})`);
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;

  const result = await awardMessageXp(pool, message.guild.id, message.author.id);
  if (result.leveledUp) {
    await message.reply(`Congratulations ${message.author}! You reached **Level ${result.level}**.`);
  }

  const secreResponse = getSecreAutoResponse(
    message.mentions.users.has(client.user.id),
    message.content,
  );
  if (secreResponse) await message.reply(secreResponse);
});

const app = express();
app.get("/health", (_request, response) => response.status(200).send("ok"));
app.listen(config.port, () => console.log(`Health server listening on port ${config.port}`));

await client.login(config.token);
