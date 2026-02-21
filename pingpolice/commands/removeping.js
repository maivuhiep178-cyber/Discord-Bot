// commands/removeping.js
// Remove a role from the ping monitoring list

const { PermissionFlagsBits } = require('discord.js');
const db = require('../utils/database');

module.exports = {
    register: {
        name: 'removeping',
        description: 'Remove a role from the ping monitoring list',
        options: [
            {
                name: 'role',
                description: 'The role to remove from monitoring',
                type: 8, // ROLE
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

        const role = interaction.options.getRole('role');

        if (!role) {
            return interaction.reply({
                content: 'Please specify a role to remove from monitoring.',
                ephemeral: true
            });
        }

        // Initialize pingRoles array if it doesn't exist
        if (!data.pingRoles) {
            data.pingRoles = [];
        }

        // Check if role is in the list
        if (!data.pingRoles.includes(role.id)) {
            return interaction.reply({
                content: `⚠️ Role **${role.name}** is not being monitored.`,
                ephemeral: true
            });
        }

        // Remove role from pingRoles array
        data.pingRoles = data.pingRoles.filter(roleId => roleId !== role.id);
        db.saveData(data);

        return interaction.reply({
            content: `✅ Role **${role.name}** has been removed from the ping monitoring list.`,
            ephemeral: true
        });
    }
};
