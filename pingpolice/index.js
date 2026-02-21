require("dotenv").config();

const { Client, GatewayIntentBits, Events, ActivityType } = require("discord.js");
const express = require("express");

// handlers are optional; stubs are provided to avoid runtime errors
const messageHandler = require("./handlers/messageHandler");
const interactionHandler = require("./handlers/interactionHandler");
const guildHandler = require("./handlers/guildHandler");
const toxicFilter = require("./handlers/toxicFilter");

const TOKEN = process.env.TOKEN;
const OWNER_ID = process.env.OWNER_ID;
const serverConfig = require("./data/server.json");
const PORT = process.env.PORT || 19345;

/* Express */
const app = express();
app.get("/", (req, res) => res.send("Bot running."));
// start web server but don't crash if port already in use
app.listen(PORT, () => console.log("Web server running."))
    .on('error', err => {
        if (err.code === 'EADDRINUSE') {
            console.warn(`Port ${PORT} already in use; web server disabled.`);
        } else {
            console.error('Web server error:', err);
        }
    });

/* Discord Client */
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.DirectMessages
    ]
});

client.once(Events.ClientReady, async () => {
    console.log(`Logged in as ${client.user.tag}`);

    client.user.setPresence({
        activities: [{
            name: 'Join For Fun',
            state: '.gg/foxname',
            type: ActivityType.Custom
        }],
        status: 'online'
    });
    
    // If autoLeave is enabled, leave any unapproved guilds
    if (serverConfig.autoLeave && serverConfig.approvedGuilds.length > 0) {
        console.log(`Auto-leaving unapproved guilds...`);
        for (const guild of client.guilds.cache.values()) {
            if (!serverConfig.approvedGuilds.includes(guild.id)) {
                console.log(`Leaving unapproved guild: ${guild.name} (${guild.id})`);
                try {
                    await guild.leave();
                } catch (err) {
                    console.error(`Failed to leave guild ${guild.id}:`, err.message);
                }
            }
        }
    }
});

client.on("messageCreate", async (message) => {
    // Run toxic filter first
    if (message.guild) {
        if (serverConfig.autoLeave && !serverConfig.approvedGuilds.includes(message.guild.id)) return;
        
        // Check for toxic words before processing other handlers
        const toxicHandled = await toxicFilter.handleToxicFilter(client, message);
        if (toxicHandled) return; // Stop if toxic content was found and handled
    }
    messageHandler(client, message, OWNER_ID);
});

client.on("interactionCreate", (interaction) => {
    if (interaction.guild) {
        if (serverConfig.autoLeave && !serverConfig.approvedGuilds.includes(interaction.guild.id)) return;
    }
    interactionHandler(client, interaction, OWNER_ID);
});

client.on("guildCreate", async (guild) => {
    // Check if this is a pending invite from our /invite command
    const inviteCommand = require('./commands/invite');
    const pendingInvite = inviteCommand.pendingInvites.get(guild.id);
    
    if (pendingInvite) {
        // This is a pending invite - ask owner for approval
        console.log(`Bot joined pending server: ${guild.name} (${guild.id})`);
        
        try {
            const owner = await client.users.fetch(OWNER_ID);
            
            const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
            
            const row = new ActionRowBuilder()
                .addComponents(
                    new ButtonBuilder()
                        .setCustomId('invite_approve_' + guild.id)
                        .setLabel('✅ Join')
                        .setStyle(ButtonStyle.Success),
                    new ButtonBuilder()
                        .setCustomId('invite_deny_' + guild.id)
                        .setLabel('❌ Deny')
                        .setStyle(ButtonStyle.Danger)
                );
            
            await owner.send({
                content: `🤖 Bot joined new server: **${guild.name}**\n` +
                         `📋 Requested by: ${pendingInvite.requestedBy}\n` +
                         `⏰ Time: ${new Date(pendingInvite.requestedAt).toLocaleString()}\n\n` +
                         `Do you want to keep this server?`,
                components: [row]
            });
            
            console.log(`Sent approval request to owner for guild: ${guild.name}`);
        } catch (err) {
            console.error(`Failed to DM owner: ${err.message}`);
            // If DM fails, auto-leave the server
            await guild.leave();
            console.log(`Auto-left guild ${guild.id} due to DM failure`);
        }
        
        // Remove from pending
        inviteCommand.pendingInvites.delete(guild.id);
        return;
    }
    
    // Normal guild join behavior
    if (serverConfig.autoLeave && !serverConfig.approvedGuilds.includes(guild.id)) {
        console.log(`Leaving unapproved guild ${guild.id}`);
        
        // Send the message before leaving
        try {
            // Try to find a channel to send the message
            const channels = await guild.channels.fetch();
            let textChannel = channels.find(ch => ch.type === 0 && ch.permissionsFor(guild.members.me).has('SendMessages'));
            
            if (textChannel) {
                await textChannel.send("@everyone my owner force me not to join this server");
            }
        } catch (err) {
            console.log(`Could not send leave message: ${err.message}`);
        }
        
        return guild.leave();
    }
guildHandler(client, guild, OWNER_ID);
});

client.login(TOKEN);
