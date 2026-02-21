// commands/kick.js
// Kick command - kick a user from the server

const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'kick',
        description: 'Kick a user from the server',
        options: [
            {
                name: 'user',
                description: 'The user to kick',
                type: 6, // USER
                required: true
            },
            {
                name: 'reason',
                description: 'Reason for the kick',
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
            
            if (!targetMember) {
                return interaction.reply({
                    content: 'Could not find that member in the guild. They may have already left.',
                    ephemeral: true
                });
            }
            
            // Check if user is the server owner
            if (targetMember.id === guild.ownerId) {
                return interaction.reply({
                    content: '❌ You cannot kick the server owner.',
                    ephemeral: true
                });
            }
            
            // Check if target is bot
            if (target.id === client.user.id) {
                return interaction.reply({
                    content: '❌ You cannot kick the bot.',
                    ephemeral: true
                });
            }
            
            // Check if target is higher than bot in role hierarchy
            if (guild.members.me.roles.highest.position <= targetMember.roles.highest.position) {
                return interaction.reply({
                    content: '❌ I cannot kick this user. They have a higher or equal role than me.',
                    ephemeral: true
                });
            }

            // Check if user is kickable
            if (!targetMember.kickable) {
                return interaction.reply({
                    content: '❌ I cannot kick this user. They may have higher permissions than me.',
                    ephemeral: true
                });
            }

            // Perform the kick
            await targetMember.kick(`[KICK] ${reason} - Kicked by ${interaction.user.tag}`);

            // Log the kick action
            console.log(`[KICK] ${target.tag} (${target.id}) kicked by ${interaction.user.tag}. Reason: ${reason}`);

            return interaction.reply({
                content: `✅ **Kick successful!**\n\n` +
                        `👤 **User:** ${target.tag}\n` +
                        `📝 **Reason:** ${reason}\n\n` +
                        `The user has been kicked from the server.`,
                ephemeral: true
            });

        } catch (err) {
            console.error(err);
            return interaction.reply({
                content: '❌ Failed to kick user: ' + err.message,
                ephemeral: true
            });
        }
    }
};
