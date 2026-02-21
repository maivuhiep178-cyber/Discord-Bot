// commands/invite.js
// Command to join a server using an invite link and manage approval

const { PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const db = require('../utils/database');
const fs = require('fs');
const path = require('path');

// Store pending invite requests (guildId -> data)
// This will be used to track invites that are awaiting owner approval
const pendingInvites = new Map();

module.exports = {
    register: {
        name: 'invite',
        description: 'Invite bot to join a server using an invite link',
        options: [
            {
                name: 'link',
                description: 'The invite link to join (e.g., discord.gg/servercode)',
                type: 3, // STRING
                required: true
            }
        ]
    },

    // Export pending invites for external access
    pendingInvites,

    async execute({ client, interaction, OWNER_ID, data, serverConfig }) {
        // Only bot owner can use this command
        if (interaction.user.id !== OWNER_ID) {
            return interaction.reply({
                content: "❌ Only the bot owner can use this command.",
                ephemeral: true
            });
        }

        const inviteLink = interaction.options.getString('link');

        // Extract invite code from various formats
        let inviteCode = inviteLink;
        const ggMatch = inviteLink.match(/(?:discord\.gg\/|discord\.com\/invite\/)(.+)/i);
        if (ggMatch) {
            inviteCode = ggMatch[1];
        }
        if (inviteCode.includes('?')) {
            inviteCode = inviteCode.split('?')[0];
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            // Validate the invite
            const invite = await client.fetchInvite(inviteCode);
            
            if (!invite || !invite.guild) {
                return interaction.editReply({
                    content: "❌ Invalid invite link or invite has expired."
                });
            }

            const targetGuildId = invite.guild.id;
            const targetGuildName = invite.guild.name;

            // Check if bot is already in that server
            const existingGuild = await client.guilds.fetch(targetGuildId).catch(() => null);
            
            if (existingGuild) {
                return interaction.editReply({
                    content: `❌ Bot is already in that server: **${targetGuildName}**`
                });
            }

            // Store the invite data for when the bot joins
            pendingInvites.set(targetGuildId, {
                inviteLink,
                targetGuildName,
                requestedBy: interaction.user.tag,
                requestedAt: new Date().toISOString(),
                status: 'pending' // pending, approved, denied
            });

            // Show instructions to create a bot invite
            const botInviteUrl = `https://discord.com/oauth2/authorize?client_id=1473949099580719177&permissions=8&scope=bot`;

            return interaction.editReply({
                content: `ℹ️ To invite the bot to [💘] Foxname ss2:\n\n` +
                         `Use this OAuth2 URL (must be clicked while logged in as server admin):\n` +
                         `${botInviteUrl}\n\n` +
                         `Or ask a server admin to invite the bot with this link\n\n` +
                         `When the bot joins, you'll receive a DM to approve/deny the server.\n\n` +
                         `what not you , owner only`
            });

        } catch (err) {
            console.error('Invite error:', err);
            
            // If invite not found, it might be a direct OAuth2 link
            if (err.code === 10006) { // Unknown Invite
                return interaction.editReply({
                    content: "❌ Invite is invalid or has expired. Please provide a valid Discord invite link."
                });
            }
            
            return interaction.editReply({
                content: `❌ Error: ${err.message}`
            });
        }
    }
};
