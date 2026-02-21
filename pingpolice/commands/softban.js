// commands/softban.js
// Softban command - removes user, deletes messages, allows rejoin

const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'softban',
        description: 'Softban a user (ban and immediately unban to delete messages)',
        options: [
            {
                name: 'user',
                description: 'The user to softban',
                type: 6, // USER
                required: true
            },
            {
                name: 'days',
                description: 'Number of days of messages to delete (1-7)',
                type: 4, // INTEGER
                required: false,
                min_value: 1,
                max_value: 7
            },
            {
                name: 'reason',
                description: 'Reason for the softban',
                type: 3, // STRING
                required: false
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

        const target = interaction.options.getUser('user');
        const days = interaction.options.getInteger('days') || 1;
        const reason = interaction.options.getString('reason') || 'No reason provided';

        if (!target) {
            return interaction.reply({
                content: 'You must specify a user.',
                ephemeral: true
            });
        }

        try {
            const guild = interaction.guild || await client.guilds.fetch(interaction.guildId);
            
            // Get the member before banning (to check if they exist)
            const targetMember = await guild.members.fetch(target.id).catch(() => null);
            
            if (!targetMember) {
                return interaction.reply({
                    content: 'Could not find that member in the guild.',
                    ephemeral: true
                });
            }

            // Calculate delete seconds (days * 86400)
            const deleteSeconds = days * 86400;

            // Perform the ban (this removes the user and deletes messages)
            await guild.bans.create(target.id, {
                deleteMessageSeconds: deleteSeconds,
                reason: `[SOFTBAN] ${reason} - Banned by ${interaction.user.tag}`
            });

            // Immediately unban (this allows user to rejoin with invite)
            await guild.bans.remove(target.id, `[SOFTBAN] Automatic unban after softban by ${interaction.user.tag}`);

            // Log the softban action
            console.log(`[SOFTBAN] ${target.tag} (${target.id}) softbanned by ${interaction.user.tag}. Deleted ${days} days of messages.`);

            return interaction.reply({
                content: `✅ **Softban successful!**\n\n` +
                        `👤 **User:** ${target.tag}\n` +
                        `🗑️ **Messages deleted:** ${days} day(s)\n` +
                        `📝 **Reason:** ${reason}\n\n` +
                        `The user has been removed from the server and can rejoin using an invite link.`,
                ephemeral: true
            });

        } catch (err) {
            console.error(err);
            return interaction.reply({
                content: '❌ Failed to softban user: ' + err.message,
                ephemeral: true
            });
        }
    }
};
