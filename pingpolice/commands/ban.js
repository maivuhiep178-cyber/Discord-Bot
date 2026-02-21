// commands/ban.js
// Ban command - kick user and prevent them from joining again

const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'ban',
        description: 'Ban a user from the server (kick + cannot join again)',
        options: [
            {
                name: 'user',
                description: 'The user to ban',
                type: 6, // USER
                required: true
            },
            {
                name: 'time',
                description: 'Duration (e.g., 1d, 3m, 4w, 3s) - leave empty for permanent',
                type: 3, // STRING
                required: false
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

            // Perform the ban
            await guild.bans.create(target.id, {
                reason: `[BAN] ${reason} - Banned by ${interaction.user.tag}`
            });

            // Schedule unban if time specified
            let durationInfo = '';
            if (timeText) {
                const durationMs = parseDuration(timeText);
                if (durationMs) {
                    setTimeout(async () => {
                        try {
                            await guild.bans.remove(target.id).catch(() => {});
                            console.log(`[BAN] ${target.tag} (${target.id}) has been unbanned after ${timeText}`);
                        } catch {}
                    }, durationMs);
                    durationInfo = ` for ${timeText}`;
                }
            }

            // Log the ban action
            console.log(`[BAN] ${target.tag} (${target.id}) banned by ${interaction.user.tag}${durationInfo}. Reason: ${reason}`);

            return interaction.reply({
                content: `✅ **Ban successful!**\n\n` +
                        `👤 **User:** ${target.tag}\n` +
                        `📝 **Reason:** ${reason}\n` +
                        (durationInfo ? `⏱️ **Duration:** ${timeText}\n` : '') +
                        `\nThe user has been banned and cannot rejoin.`,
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
