// commands/removeuser.js
// Remove a user from receiving ping alerts

const { PermissionFlagsBits } = require('discord.js');
const db = require('../utils/database');

module.exports = {
    register: {
        name: 'removeuser',
        description: 'Remove a user from receiving ping alerts',
        options: [
            {
                name: 'user',
                description: 'The user to remove from ping alerts',
                type: 6, // USER
                required: true
            }
        ]
    },

    async execute({ client, interaction, OWNER_ID, data, serverConfig }) {
        // Check if user is owner
        const isOwner = interaction.user.id === OWNER_ID;
        
        // Check if user is in database admins
        const isDbAdmin = data.admins && data.admins.includes(interaction.user.id);
        
        // Check if user has Manage Server permission
        const member = interaction.member;
        const hasManageServer = member && member.permissions.has(PermissionFlagsBits.ManageGuild);
        
        // Check if user has Moderate Members permission
        const hasModerateMembers = member && member.permissions.has(PermissionFlagsBits.ModerateMembers);
        
        // User is authorized if they are:
        // - Owner, OR
        // - DB admin AND has Manage Server permission, OR
        // - Has Moderate Members permission
        const authorized = isOwner || (isDbAdmin && hasManageServer) || hasModerateMembers;
        
        if (!authorized) {
            return interaction.reply({
                content: "❌ You need permission to use this command.\n\n**Requirements:**\n• Be the bot owner, OR\n• Be a registered admin AND have Manage Server permission, OR\n• Have **Moderate Members** permission",
                ephemeral: true
            });
        }

        const targetUser = interaction.options.getUser('user');

        if (!targetUser) {
            return interaction.reply({
                content: 'Please specify a user to remove.',
                ephemeral: true
            });
        }

        // Initialize admins array if it doesn't exist
        if (!data.admins) {
            data.admins = [];
        }

        // Check if user is in the list
        if (!data.admins.includes(targetUser.id)) {
            return interaction.reply({
                content: `⚠️ User **${targetUser.tag}** is not receiving ping alerts.`,
                ephemeral: true
            });
        }

        // Remove user from admins array
        data.admins = data.admins.filter(id => id !== targetUser.id);
        db.saveData(data);

        // Notify the removed user
        try {
            const removedEmbed = {
                color: 0xFF6B6B,
                title: '👋 Removed from PingPolice',
                description: `You have been removed from receiving ping alerts by **${interaction.user.tag}**.`,
                fields: [
                    { name: '📝 Note:', value: 'You will no longer receive notifications about mass pings on monitored servers.' }
                ],
                footer: { text: 'PingPolice', icon_url: client.user.displayAvatarURL({ dynamic: true }) },
                timestamp: new Date().toISOString()
            };
            await targetUser.send({ embeds: [removedEmbed] });
        } catch (err) {
            console.log(`Could not DM user: ${err.message}`);
        }

        return interaction.reply({
            content: `✅ User **${targetUser.tag}** has been removed from receiving ping alerts.`,
            ephemeral: true
        });
    }
};
