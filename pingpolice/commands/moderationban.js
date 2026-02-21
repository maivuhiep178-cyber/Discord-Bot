// commands/moderationban.js
// Moderation Ban command - ban user, delete all messages (7 days), cannot join again

const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'moderationban',
        description: 'Ban a user and delete all their messages (7 days)',
        options: [
            {
                name: 'user',
                description: 'The user to ban',
                type: 6, // USER
                required: true
            },
            {
                name: 'reason',
                description: 'Reason for the ban',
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
        const reason = interaction.options.getString('reason') || 'No reason provided';

        if (!target) {
            return interaction.reply({
                content: 'You must specify a user.',
                ephemeral: true
            });
        }

        try {
            const guild = interaction.guild || await client.guilds.fetch(interaction.guildId);
            
            // Try to fetch the member
            const targetMember = await guild.members.fetch(target.id).catch(() => null);
            
            // Check if user is the server owner
            if (targetMember && targetMember.id === guild.ownerId) {
                return interaction.reply({
                    content: '❌ You cannot ban the server owner.',
                    ephemeral: true
                });
            }
            
            // Check if target is bot
            if (target.id === client.user.id) {
                return interaction.reply({
                    content: '❌ You cannot ban the bot.',
                    ephemeral: true
                });
            }
            
            // Check if target is higher than bot in role hierarchy
            if (targetMember && guild.members.me.roles.highest.position <= targetMember.roles.highest.position) {
                return interaction.reply({
                    content: '❌ I cannot ban this user. They have a higher or equal role than me.',
                    ephemeral: true
                });
            }

            // Delete ALL messages (7 days = 604800 seconds)
            const deleteSeconds = 604800;

            // Perform the ban with all messages deleted
            await guild.bans.create(target.id, {
                deleteMessageSeconds: deleteSeconds,
                reason: `[MODBAN] ${reason} - Banned by ${interaction.user.tag}`
            });

            // Log the moderationban action
            console.log(`[MODERATIONBAN] ${target.tag} (${target.id}) banned by ${interaction.user.tag}. All messages deleted. Reason: ${reason}`);

            return interaction.reply({
                content: `✅ **Moderation Ban successful!**\n\n` +
                        `👤 **User:** ${target.tag}\n` +
                        `📝 **Reason:** ${reason}\n` +
                        `🗑️ **Messages deleted:** All (7 days)\n\n` +
                        `The user has been permanently banned and cannot rejoin.`,
                ephemeral: true
            });

        } catch (err) {
            console.error(err);
            return interaction.reply({
                content: '❌ Failed to ban user: ' + err.message,
                ephemeral: true
            });
        }
    }
};
