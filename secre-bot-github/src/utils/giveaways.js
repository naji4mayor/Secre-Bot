import { randomInt } from "node:crypto";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} from "discord.js";
import { pool } from "../db/client.js";

const giveawayColor = 0xc9a646;

function chooseWinners(entries, count, excluded = []) {
  const excludedIds = new Set(excluded);
  const candidates = entries.filter((entry) => !excludedIds.has(entry.user_id));
  const winners = [];
  while (winners.length < count && candidates.length) {
    winners.push(candidates.splice(randomInt(candidates.length), 1)[0].user_id);
  }
  return winners;
}

function entryButton(messageId, disabled = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`giveaway:enter:${messageId}`)
      .setLabel("Enter Giveaway")
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
  );
}

function finishedEmbed(giveaway, winners) {
  return new EmbedBuilder()
    .setColor(giveawayColor)
    .setTitle("🎉 Giveaway Ended")
    .setDescription(
      `**Prize:** ${giveaway.prize}\n**Winner${winners.length === 1 ? "" : "s"}:** ${
        winners.length ? winners.map((userId) => `<@${userId}>`).join(", ") : "No eligible entries"
      }`,
    )
    .setFooter({ text: `Giveaway · ${giveaway.winner_count} winner${giveaway.winner_count === 1 ? "" : "s"}` });
}

async function updateGiveawayMessage(client, giveaway, announcedWinners) {
  const channel = await client.channels.fetch(giveaway.channel_id);
  if (!channel?.isTextBased()) {
    throw new Error(`Giveaway channel ${giveaway.channel_id} is unavailable or not text-based.`);
  }
  const message = await channel.messages.fetch(giveaway.message_id);
  await message.edit({
    embeds: [finishedEmbed(giveaway, giveaway.winner_ids)],
    components: [entryButton(giveaway.message_id, true)],
  });
  if (announcedWinners.length) {
    await channel.send({
      content: `Congratulations ${announcedWinners.map((userId) => `<@${userId}>`).join(", ")}! You won **${giveaway.prize}**.`,
      allowedMentions: { users: announcedWinners },
    });
  }
}

async function drawGiveaway(
  messageId,
  { allowEarly = false, reroll = false, guildId = null } = {},
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT message_id, guild_id, channel_id, prize, winner_count, ends_at,
              ended_at, winner_ids
       FROM giveaways
       WHERE message_id = $1 AND ($2::text IS NULL OR guild_id = $2)
       FOR UPDATE`,
      [messageId, guildId],
    );
    const giveaway = result.rows[0];
    if (!giveaway) {
      await client.query("ROLLBACK");
      return { status: "missing" };
    }

    if (reroll) {
      if (!giveaway.ended_at) {
        await client.query("ROLLBACK");
        return { status: "not-ended" };
      }
    } else {
      if (giveaway.ended_at) {
        await client.query("ROLLBACK");
        return { status: "ended" };
      }
      if (!allowEarly && new Date(giveaway.ends_at).getTime() > Date.now()) {
        await client.query("ROLLBACK");
        return { status: "not-due" };
      }
    }

    const entries = await client.query(
      "SELECT user_id FROM giveaway_entries WHERE message_id = $1",
      [messageId],
    );
    const winners = chooseWinners(
      entries.rows,
      reroll ? 1 : giveaway.winner_count,
      reroll ? giveaway.winner_ids : [],
    );
    let updatedWinnerIds = winners;
    if (reroll) {
      updatedWinnerIds = [...giveaway.winner_ids];
      if (winners.length) {
        const replacedIndex = updatedWinnerIds.length
          ? randomInt(updatedWinnerIds.length)
          : 0;
        if (updatedWinnerIds.length) {
          updatedWinnerIds[replacedIndex] = winners[0];
        } else {
          updatedWinnerIds.push(winners[0]);
        }
      }
      await client.query(
        "UPDATE giveaways SET winner_ids = $2 WHERE message_id = $1",
        [messageId, updatedWinnerIds],
      );
    } else {
      await client.query(
        "UPDATE giveaways SET ended_at = NOW(), winner_ids = $2 WHERE message_id = $1",
        [messageId, winners],
      );
    }
    await client.query("COMMIT");
    return {
      status: "drawn",
      giveaway: {
        ...giveaway,
        winner_ids: updatedWinnerIds,
      },
      winners,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function createGiveaway(interaction) {
  await interaction.deferReply();
  const prize = interaction.options.getString("prize");
  const durationMinutes = interaction.options.getInteger("duration_minutes");
  const winnerCount = interaction.options.getInteger("winners");
  const endsAt = new Date(Date.now() + durationMinutes * 60_000);
  const embed = new EmbedBuilder()
    .setColor(giveawayColor)
    .setTitle("🎉 Giveaway")
    .setDescription(
      `**Prize:** ${prize}\n**Winners:** ${winnerCount}\n**Ends:** <t:${Math.floor(endsAt.getTime() / 1000)}:R>\n\nClick the button below to enter!`,
    )
    .setFooter({ text: `Hosted by ${interaction.user.tag}` });

  const message = await interaction.channel.send({ embeds: [embed] });
  await pool.query(
    `INSERT INTO giveaways
     (message_id, guild_id, channel_id, prize, winner_count, ends_at, host_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      message.id,
      interaction.guildId,
      interaction.channelId,
      prize,
      winnerCount,
      endsAt,
      interaction.user.id,
    ],
  );
  await message.edit({ components: [entryButton(message.id)] });
  return interaction.editReply({ content: `Giveaway created: ${message}` });
}

export async function enterGiveaway(interaction, messageId) {
  await interaction.deferReply({ ephemeral: true });
  const client = await pool.connect();
  let status;
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT ends_at, ended_at FROM giveaways
       WHERE message_id = $1 AND guild_id = $2 FOR UPDATE`,
      [messageId, interaction.guildId],
    );
    const giveaway = result.rows[0];
    if (!giveaway) {
      status = "missing";
    } else if (giveaway.ended_at || new Date(giveaway.ends_at).getTime() <= Date.now()) {
      status = "ended";
    } else {
      const inserted = await client.query(
        `INSERT INTO giveaway_entries (message_id, user_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING user_id`,
        [messageId, interaction.user.id],
      );
      status = inserted.rows.length ? "entered" : "already-entered";
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const responses = {
    entered: "You're entered in the giveaway!",
    "already-entered": "You're already entered in this giveaway.",
    ended: "This giveaway has ended.",
    missing: "This giveaway could not be found.",
  };
  return interaction.editReply({ content: responses[status] });
}

export async function endGiveaway(interaction, messageId, client) {
  await interaction.deferReply();
  const result = await drawGiveaway(messageId, {
    allowEarly: true,
    guildId: interaction.guildId,
  });
  if (result.status !== "drawn") {
    const responses = {
      missing: "No giveaway was found with that message ID.",
      ended: "That giveaway has already ended.",
    };
    return interaction.editReply({ content: responses[result.status] });
  }
  await updateGiveawayMessage(client, result.giveaway, result.winners);
  return interaction.editReply({ content: "Giveaway ended and winners were drawn." });
}

export async function rerollGiveaway(interaction, messageId, client) {
  await interaction.deferReply();
  const result = await drawGiveaway(messageId, {
    reroll: true,
    guildId: interaction.guildId,
  });
  const responses = {
    missing: "No giveaway was found with that message ID.",
    "not-ended": "End the giveaway before rerolling its winner.",
  };
  if (result.status !== "drawn") {
    return interaction.editReply({ content: responses[result.status] });
  }
  await updateGiveawayMessage(client, result.giveaway, result.winners);
  return interaction.editReply({
    content: result.winners.length
      ? `A new winner has been drawn: <@${result.winners[0]}>.`
      : "There are no remaining eligible entrants to reroll.",
  });
}

export async function processExpiredGiveaways(client) {
  const result = await pool.query(
    `SELECT message_id FROM giveaways
     WHERE ended_at IS NULL AND ends_at <= NOW()
     ORDER BY ends_at`,
  );
  for (const { message_id: messageId } of result.rows) {
    const drawn = await drawGiveaway(messageId);
    if (drawn.status === "drawn") {
      try {
        await updateGiveawayMessage(client, drawn.giveaway, drawn.winners);
      } catch (error) {
        console.error(`Could not update ended giveaway ${messageId}:`, error);
      }
    }
  }
}
