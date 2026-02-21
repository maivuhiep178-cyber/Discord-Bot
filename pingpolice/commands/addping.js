// commands/addping.js
// Add a role to the ping monitoring list

const { PermissionFlagsBits } = require('discord.js');
const db = require('../utils/database');

module.exports = {
    register: {
        name: 'addping',
        description: 'Add a role to the ping monitoring list',
        options: [
            {
                name: 'role',
                description: 'The role to monitor for mass ping',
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
                content: 'Please specify a role to monitor.',
                ephemeral: true
            });
        }

        // Initialize pingRoles array if it doesn't exist
        if (!data.pingRoles) {
            data.pingRoles = [];
        }

        // Check if role is already in the list
        if (data.pingRoles.includes(role.id)) {
            return interaction.reply({
                content: `⚠️ Role **${role.name}** is already being monitored.`,
                ephemeral: true
            });
        }

        // Add role to pingRoles array
        data.pingRoles.push(role.id);
        db.saveData(data);

        return interaction.reply({
            content: `✅ Role **${role.name}** has been added to the ping monitoring list.\n\nWhen anyone mentions this role, it will trigger a ping alert.`,
            ephemeral: true
        });
    }
};
