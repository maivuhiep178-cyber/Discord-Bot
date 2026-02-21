const db = require("../utils/database");
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");

let lastPing = null;

function parseDuration(input) {
    if (!input) return null;

    const match = input.match(/(\d+)(s|m|h|d|w)/);
    if (!match) return null;

    const value = parseInt(match[1]);
    const unit = match[2];

    const map = {
        s: 1000,
        m: 60000,
        h: 3600000,
        d: 86400000,
        w: 604800000
    };

    return value * map[unit];
}

// Helper function to create ping alert
async function createPingAlert(client, message, pingData, pingType) {
    pingData.pingCount++;
    pingData.pingHistory[pingData.pingCount] = {
        guildId: message.guild.id,
        channelId: message.channel.id,
        userId: message.author.id,
        pingType: pingType,
        resolved: false
    };
    db.saveData(pingData);

    lastPing = {
        guildId: message.guild.id,
        channelId: message.channel.id,
        userId: message.author.id,
        pingNumber: pingData.pingCount
    };

    const link = `https://discord.com/channels/${message.guild.id}/${message.channel.id}/${message.id}`;

    const buttonRow = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId(`ping_mute_${pingData.pingCount}`)
                .setLabel("🔇 Mute")
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId(`ping_ban_${pingData.pingCount}`)
                .setLabel("🔨 Ban")
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId(`ping_modban_${pingData.pingCount}`)
                .setLabel("💀 Modban")
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId(`ping_acquit_${pingData.pingCount}`)
                .setLabel("✅ Acquit")
                .setStyle(ButtonStyle.Success)
        );

    const admins = pingData.admins;
    for (const adminId of admins) {
        try {
            const user = await client.users.fetch(adminId);
            const guild = await client.guilds.fetch(message.guild.id);
            const userAvatar = message.author.displayAvatarURL({ dynamic: true, size: 128 });
            
            const embed = {
                color: 0xFF6B6B,
                title: `🚨 New ${pingType} Alert! Case #${pingData.pingCount}`,
                thumbnail: { url: userAvatar },
                fields: [
                    { name: "📋 Message Link", value: `[Jump to message](${link})`, inline: true },
                    { name: "👤 Offender Info", value: `**Tag:** ${message.author.tag}\n**ID:** \`${message.author.id}\``, inline: true },
                    { name: "💬 Message Content", value: message.content.length > 200 ? message.content.substring(0, 200) + "..." : message.content || "*No text content*", inline: false },
                    { name: "🏠 Server", value: `**${guild.name}**\nID: \`${guild.id}\``, inline: true },
                    { name: "#️⃣ Channel", value: `<#${message.channel.id}>`, inline: true }
                ],
                footer: { text: "PingPolice • Click a button below to take action", icon_url: client.user.displayAvatarURL({ dynamic: true }) },
                timestamp: new Date().toISOString()
            };
            
            await user.send({ embeds: [embed], components: [buttonRow], content: `📝 **Case #${pingData.pingCount}** - Select an action below:` });
        } catch {}
    }
}

module.exports = async (client, message, OWNER_ID) => {

    if (message.author.bot) return;

    const pingData = db.getData();

    if (!pingData.admins) pingData.admins = [];
    if (!pingData.pingCount) pingData.pingCount = 0;
    if (!pingData.pingHistory) pingData.pingHistory = {};
    if (!pingData.pingRoles) pingData.pingRoles = [];
    if (!pingData.triggers) pingData.triggers = [];

    const admins = pingData.admins;

    if (message.guild && pingData.triggers.length > 0) {
        const messageContent = message.content.toLowerCase();
        for (const trigger of pingData.triggers) {
            if (messageContent === trigger.msg || messageContent.includes(trigger.msg)) {
                try {
                    if (trigger.mode === 'reply') await message.reply(trigger.reply);
                    else await message.channel.send(trigger.reply);
                } catch (err) { console.error("Trigger response error:", err); }
                break;
            }
        }
    }

    if (message.guild) {

        const serverConfig = require("../data/server.json");
        if (serverConfig.autoLeave && !serverConfig.approvedGuilds.includes(message.guild.id)) {
            return;
        }

        // Check for @everyone mention
        if (message.mentions.everyone) {
            await createPingAlert(client, message, pingData, "@everyone");
        }
        // Check for @here mention
        else if (message.mentions.here) {
            await createPingAlert(client, message, pingData, "@here");
        }
        // Check for role mentions (mass ping from monitored roles)
        else if (message.mentions.roles.size > 0) {
            const mentionedRoleIds = message.mentions.roles.map(role => role.id);
            const monitoredRoles = pingData.pingRoles || [];
            
            const hasMonitoredRole = mentionedRoleIds.some(roleId => monitoredRoles.includes(roleId));
            
            if (hasMonitoredRole) {
                const roleNames = message.mentions.roles.map(role => role.name).join(", ");
                await createPingAlert(client, message, pingData, `Role ping: ${roleNames}`);
            }
        }

        return;
    }

    if (!admins.includes(message.author.id)) return;

    const content = message.content.trim();

    if (content.toLowerCase() === '#help') {
        const { EmbedBuilder } = require('discord.js');
        
        const helpEmbed = new EmbedBuilder()
            .setTitle('📋 PingPolice Command List')
            .setDescription('Here are all available commands for handling ping cases:')
            .setColor(0x5865F2)
            .addFields(
                { name: '🔨 #ban', value: 'Ban a user with optional duration\nUsage: `ping#<case> #ban <time> <reason>`\nExample: `ping#1 #ban 7d spam`' },
                { name: '🔇 #mute', value: 'Timeout (mute) a user for a duration\nUsage: `ping#<case> #mute <time> <reason>`\nExample: `ping#1 #mute 1h excessive pings`' },
                { name: '💀 #modban', value: 'Ban a user and delete their recent messages\nUsage: `ping#<case> #modban <reason>`\nExample: `ping#1 #modban severe abuse`' },
                { name: '✅ #acquit', value: 'Remove timeout and unban a user (dismiss the case)\nUsage: `ping#<case> #acquit`' },
                { name: '📄 #help', value: 'Show this help message' }
            )
            .setFooter({ text: 'PingPolice • Use these commands in DMs with the bot' })
            .setTimestamp(new Date().toISOString());

        return message.reply({ embeds: [helpEmbed] });
    }

    let targetPingNumbers = null;
    let rest = content;
    const pingMatch = content.match(/^ping#(\d+(?:,\d+)*)(?:\s+(.*))?$/i);
    if (pingMatch) {
        targetPingNumbers = pingMatch[1].split(",").map(n => parseInt(n, 10));
        rest = pingMatch[2] || "";
    }

    if (!targetPingNumbers && !lastPing) {
        return message.reply("No recent ping.");
    }

    const parts = rest.length > 0 ? rest.split(" ") : content.split(" ");
    const mode = parts[0].toLowerCase();
    const timeText = parts[1];
    const reason = parts.slice(2).join(" ") || "No reason provided";

    let pingObjects = [];
    if (targetPingNumbers) {
        for (const num of targetPingNumbers) {
            const entry = pingData.pingHistory[num];
            if (entry) pingObjects.push({ ...entry, pingNumber: num });
        }
        if (pingObjects.length === 0) {
            return message.reply("No matching ping numbers found.");
        }
    } else {
        pingObjects.push(lastPing);
    }

    async function handlePing(pingObj) {
        const guild = await client.guilds.fetch(pingObj.guildId);
        try {
            if (mode === "#acquit") {
                const member = await guild.members.fetch(pingObj.userId).catch(() => null);
                if (member) await member.timeout(null).catch(() => {});
                await guild.bans.remove(pingObj.userId).catch(() => {});
                pingData.lastSolved = { pingNumber: pingObj.pingNumber, admin: message.author.tag };
                if (pingData.pingHistory[pingObj.pingNumber]) {
                    pingData.pingHistory[pingObj.pingNumber].resolved = true;
                }
                db.saveData(pingData);
                await message.reply(`✅ Ping #${pingObj.pingNumber} acquitted.`);
            } else if (["#ban", "#mute", "#modban"].includes(mode)) {
                const member = await guild.members.fetch(pingObj.userId);
                if (mode === "#mute") {
                    const durationMs = parseDuration(timeText);
                    if (!durationMs) return message.reply("Invalid duration.");
                    await member.timeout(durationMs, reason);
                }
                if (mode === "#ban") {
                    await member.ban({ reason });
                }
                if (mode === "#modban") {
                    await member.ban({ deleteMessageSeconds: 86400, reason });
                }
                const actionName = mode === "#mute" ? "muted" : mode === "#ban" ? "banned" : "banned and deleted messages";
                const adminTag = message.author.tag;
                pingData.lastSolved = { pingNumber: pingObj.pingNumber, admin: adminTag };
                if (pingData.pingHistory[pingObj.pingNumber]) {
                    pingData.pingHistory[pingObj.pingNumber].resolved = true;
                }
                db.saveData(pingData);
                for (const adminId of admins) {
                    if (adminId === message.author.id) continue;
                    try {
                        const adminUser = await client.users.fetch(adminId);
                        const actionEmbed = {
                            color: 0x4CAF50,
                            title: `✅ Action Taken on Case #${pingObj.pingNumber}`,
                            fields: [
                                { name: "🔨 Action", value: actionName, inline: true },
                                { name: "🛡️ Moderator", value: adminTag, inline: true },
                                { name: "👤 User ID", value: `\`${pingObj.userId}\``, inline: false },
                                { name: "⏳ Duration", value: timeText || "Permanent", inline: true },
                                { name: "📝 Reason", value: reason, inline: false }
                            ],
                            timestamp: new Date().toISOString(),
                            footer: { text: "PingPolice", icon_url: client.user.displayAvatarURL({ dynamic: true }) }
                        };
                        await adminUser.send({ embeds: [actionEmbed] });
                    } catch {}
                }
                const channel = await client.channels.fetch(pingObj.channelId);
                const resolvedEmbed = {
                    color: 0x4CAF50,
                    title: `⚖️ Ping Case #${pingObj.pingNumber} Resolved`,
                    fields: [
                        { name: "👤 User", value: `<@${pingObj.userId}>`, inline: true },
                        { name: "🔨 Action", value: actionName, inline: true },
                        { name: "⏳ Duration", value: timeText || "Permanent", inline: true },
                        { name: "🛡️ Moderator", value: adminTag, inline: true }
                    ],
                    timestamp: new Date().toISOString()
                };
                await channel.send({ embeds: [resolvedEmbed], allowedMentions: { parse: [] } });
            }
        } catch (err) {
            console.error(err);
            await message.reply(`❌ Failed to process ping #${pingObj.pingNumber}: ${err.message}`);
        }
    }

    for (const pingObj of pingObjects) {
        await handlePing(pingObj);
    }

    if (!targetPingNumbers) {
        lastPing = null;
    }
};
