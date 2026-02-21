// commands/trust.js
// Trust a server by adding it to the approved guilds list

const fs = require("fs");
const path = require("path");
const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'trust',
        description: 'Trust a server by adding it to the approved list',
        options: [
            {
                name: 'serverid',
                description: 'The server ID to trust',
                type: 3, // STRING
                required: true
            }
        ]
    },

    async execute({ interaction, data, serverConfig, OWNER_ID }) {
        // Check if user is owner
        const isOwner = interaction.user.id === OWNER_ID;
        
        // Check if user is in database admins
        const isDbAdmin = data.admins && data.admins.includes(interaction.user.id);
        
        // Check if user has Manage Server permission
        const member = interaction.member;
        const hasManageServer = member && member.permissions.has(PermissionFlagsBits.ManageGuild);
        
        // User is authorized if they are owner OR (db admin AND has Manage Server)
        const authorized = isOwner || (isDbAdmin && hasManageServer);
        
        if (!authorized) {
            return interaction.reply({
                content: "❌ You need **Admin** permission (Manage Server) to use this command.\n\n**Requirements:**\n• Be the bot owner, OR\n• Be a registered admin AND have Manage Server permission",
                ephemeral: true
            });
        }

        const serverId = interaction.options.getString('serverid');

        // Ensure approvedGuilds array exists
        if (!Array.isArray(serverConfig.approvedGuilds)) {
            serverConfig.approvedGuilds = [];
        }

        // Check if already trusted
        if (serverConfig.approvedGuilds.includes(serverId)) {
            return interaction.reply({
                content: `ℹ️ Server **${serverId}** is already trusted.`,
                ephemeral: true
            });
        }

        // Add to approved guilds
        serverConfig.approvedGuilds.push(serverId);

        // Save to file
        const configPath = path.join(__dirname, "../data/server.json");
        fs.writeFileSync(configPath, JSON.stringify(serverConfig, null, 4));

        return interaction.reply({
            content: `✅ Server **${serverId}** has been trusted and added to the approved list.`,
            ephemeral: true
        });
    }
};
