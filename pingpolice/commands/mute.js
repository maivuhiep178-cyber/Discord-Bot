// commands/mute.js
// Mute command - timeout a user

const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'mute',
        description: 'Timeout (mute) a user',
        options: [
            {
                name: 'user',
                description: 'The user to mute',
                type: 6, // USER
                required: true
            },
            {
                name: 'time',
                description: 'Duration (e.g., 1d, 3m, 4w, 3s)',
                type: 3, // STRING
                required: false
            },
            {
                name: 'reason',
                description: 'Reason for the mute',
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
        const timeText = interaction.options.getString('time');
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
                    content: 'Could not find that member in the guild.',
                    ephemeral: true
                });
            }
            
            // Check if target is the server owner
            if (targetMember.id === guild.ownerId) {
                return interaction.reply({
                    content: '❌ You cannot mute the server owner.',
                    ephemeral: true
                });
            }
            
            // Check if target is bot
            if (target.id === client.user.id) {
                return interaction.reply({
                    content: '❌ You cannot mute the bot.',
                    ephemeral: true
                });
            }
            
            // Check if target is higher than bot in role hierarchy
            if (guild.members.me.roles.highest.position <= targetMember.roles.highest.position) {
                return interaction.reply({
                    content: '❌ I cannot mute this user. They have a higher or equal role than me.',
                    ephemeral: true
                });
            }

            // Calculate duration
            let durationMs = null;
            let durationInfo = '';
            
            if (timeText) {
                durationMs = parseDuration(timeText);
                if (durationMs) {
                    durationInfo = ` for ${timeText}`;
                }
            } else {
                // Default duration: 1 hour
                durationMs = 3600000;
                durationInfo = ' for 1 hour (default)';
            }

            // Perform the timeout
            await targetMember.timeout(durationMs, `[MUTE] ${reason} - Muted by ${interaction.user.tag}`);

            // Log the mute action
            console.log(`[MUTE] ${target.tag} (${target.id}) muted by ${interaction.user.tag}${durationInfo}. Reason: ${reason}`);

            return interaction.reply({
                content: `✅ **Mute successful!**\n\n` +
                        `👤 **User:** ${target.tag}\n` +
                        `📝 **Reason:** ${reason}\n` +
                        `⏱️ **Duration:** ${timeText || '1 hour (default)'}\n\n` +
                        `The user has been timed out.`,
                ephemeral: true
            });

        } catch (err) {
            console.error(err);
            return interaction.reply({
                content: '❌ Failed to mute user: ' + err.message,
                ephemeral: true
            });
        }
    }
};

// Helper function to parse duration
function parseDuration(input) {
    if (!input) return null;
    const match = input.match(/(\d+)(s|m|h|d|w)/);
    if (!match) return null;
    const value = parseInt(match[1]);
    const unit = match[2];
    const map = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
    return value * map[unit];
}
