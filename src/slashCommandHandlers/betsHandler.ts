import { ChatInputCommandInteraction } from "discord.js";

import { AllBetsFooterMessage, UnsettledBetsMsg } from "../common/constants";
import {
  betToString,
  fiendWagerToString,
  getServerNickname,
} from "../common/util";
import {
  getFiend,
  getFiendWagersByBet,
  getFiendWagersByBetAndUser,
  getUnsettledBets,
  getUnsettledBetsByUser,
} from "../database/dbController";

const MAX_MESSAGE_BYTES = 2000;

export default async function HandleBets(
  interaction: ChatInputCommandInteraction,
) {
  const userOption = interaction.options.getUser("user");
  const descriptionSearch = interaction.options.getString("description");

  if (userOption) {
    const userId = userOption.id;
    const fiend = getFiend(userId);
    const username = fiend
      ? fiend.name
      : await getServerNickname(userOption, interaction);
    let unsettledBets = getUnsettledBetsByUser(userId);
    if (descriptionSearch !== null) {
      unsettledBets = filterBetsByDescription(unsettledBets, descriptionSearch);
    }

    if (unsettledBets.length === 0) {
      await interaction.reply(
        descriptionSearch !== null
          ? `No unsettled bets found for ${username} with description containing ${descriptionSearch}`
          : `No unsettled bets found for ${username}.`,
      );
      return;
    }

    const betMessages = unsettledBets.map(
      (bet) =>
        betToString(bet) + "\n" + formatFiendWagersForUser(bet.id, userId),
    );

    await replyWithBetMessages(
      interaction,
      descriptionSearch !== null
        ? `${UnsettledBetsMsg} for ${username} containing string ${descriptionSearch}:\n`
        : `${UnsettledBetsMsg} for ${username}:\n`,
      betMessages,
    );
  } else {
    let unsettledBets = getUnsettledBets();
    if (descriptionSearch !== null) {
      unsettledBets = filterBetsByDescription(unsettledBets, descriptionSearch);
    }

    if (unsettledBets.length === 0) {
      await interaction.reply(
        descriptionSearch !== null
          ? `No unsettled bets found with description containing ${descriptionSearch}`
          : "There are no unsettled bets at the moment.",
      );
      return;
    }

    const betMessages = unsettledBets.map(
      (bet) => betToString(bet) + "\n" + formatFiendWagers(bet.id),
    );

    await replyWithBetMessages(
      interaction,
      descriptionSearch !== null
        ? `${UnsettledBetsMsg} containing ${descriptionSearch}:\n`
        : `${UnsettledBetsMsg}:\n`,
      betMessages,
    );
  }
}

function filterBetsByDescription<T extends { description: string }>(
  bets: T[],
  search: string,
): T[] {
  const normalizedSearch = search.toLowerCase();
  return bets.filter((bet) =>
    bet.description.toLowerCase().includes(normalizedSearch),
  );
}

async function replyWithBetMessages(
  interaction: ChatInputCommandInteraction,
  header: string,
  betMessages: string[],
): Promise<void> {
  const messages: string[] = [];
  let currentBets: string[] = [];

  for (const betMessage of betMessages) {
    if (
      Buffer.byteLength(formatBetMessage(header, [betMessage]), "utf8") >
      MAX_MESSAGE_BYTES
    ) {
      throw new Error(
        "A single bet exceeds Discord's 2000-byte message limit.",
      );
    }

    const candidate = formatBetMessage(header, [...currentBets, betMessage]);

    if (Buffer.byteLength(candidate, "utf8") <= MAX_MESSAGE_BYTES) {
      currentBets.push(betMessage);
      continue;
    }

    messages.push(formatBetMessage(header, currentBets));
    currentBets = [betMessage];
  }

  messages.push(formatBetMessage(header, currentBets));
  await interaction.reply(messages[0]);

  for (const message of messages.slice(1)) {
    await interaction.followUp(message);
  }
}

function formatBetMessage(header: string, betMessages: string[]): string {
  return `${header}${betMessages.join("\n")}${AllBetsFooterMessage}`;
}

function formatFiendWagers(betId: number): string {
  const wagers = getFiendWagersByBet(betId);

  if (wagers.length === 0) {
    return "";
  }

  return (
    wagers.map((wager) => "    " + fiendWagerToString(wager)).join("\n") + "\n"
  );
}

function formatFiendWagersForUser(betId: number, userId: string): string {
  const wagers = getFiendWagersByBetAndUser(betId, userId);

  if (wagers.length === 0) {
    return "";
  }

  return (
    wagers.map((wager) => "    " + fiendWagerToString(wager)).join("\n") + "\n"
  );
}
