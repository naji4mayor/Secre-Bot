import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REST, Routes } from "discord.js";
import { config } from "./config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const commandFiles = (await fs.readdir(path.join(here, "commands")))
  .filter((file) => file.endsWith(".js"));

const commands = [];
for (const file of commandFiles) {
  const command = await import(`./commands/${file}`);
  commands.push(command.data.toJSON());
}

const rest = new REST({ version: "10" }).setToken(config.token);
const route = config.guildId
  ? Routes.applicationGuildCommands(config.clientId, config.guildId)
  : Routes.applicationCommands(config.clientId);
await rest.put(route, { body: commands });
console.log(`Registered ${commands.length} slash commands.`);
