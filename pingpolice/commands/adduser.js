// commands/adduser.js
// Add a user who will receive ping alerts

const { PermissionFlagsBits } = require('discord.js');
const db = require('../utils/database');

module.exports = {
    register: {
        name: 'adduser',
        description: 'Add a user to receive ping alerts',
        options: [
            {
                name: 'user',
                description: 'The user to add for ping alerts',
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
                content: 'Please specify a user to add.',
                ephemeral: true
            });
        }

        // Initialize admins array if it doesn't exist
        if (!data.admins) {
            data.admins = [];
        }

        // Check if user is already in the list
        if (data.admins.includes(targetUser.id)) {
            return interaction.reply({
                content: `⚠️ User **${targetUser.tag}** is already receiving ping alerts.`,
                ephemeral: true
            });
        }

        // Add user to admins array
        data.admins.push(targetUser.id);
        db.saveData(data);

        // Send confirmation to the added user
        try {
            const welcomeEmbed = {
                color: 0x43B581,
                title: '🎉 Welcome to PingPolice!',
                description: `You have been added as an admin by **${interaction.user.tag}** to receive ping alerts.`,
                fields: [
                    { name: '📋 What this means:', value: 'You will receive notifications whenever a mass ping is detected on monitored servers.' },
                    { name: '⚡ Quick Actions:', value: 'You can take action on ping cases by responding with:\n• `#ban` - Ban the offender\n• `#mute` - Timeout the offender\n• `#acquit` - Dismiss the case' }
                ],
                footer: { text: 'PingPolice', icon_url: client.user.displayAvatarURL({ dynamic: true }) },
                timestamp: new Date().toISOString()
            };
            await targetUser.send({ embeds: [welcomeEmbed] });
        } catch (err) {
            console.log(`Could not DM user: ${err.message}`);
        }

        return interaction.reply({
            content: `✅ User **${targetUser.tag}** has been added to receive ping alerts!\n\nThey will now be notified when:\n• @everyone is mentioned\n• @here is mentioned\n• Monitored roles are mass pinged`,
            ephemeral: true
        });
    }
};
