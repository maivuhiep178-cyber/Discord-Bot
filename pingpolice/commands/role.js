// commands/role.js
// Simplified role management command with direct options

const { PermissionFlagsBits } = require('discord.js');

module.exports = {
    register: {
        name: 'role',
        description: 'Add or remove a role from a user',
        options: [
            {
                name: 'action',
                description: 'Add or remove a role',
                type: 3, // STRING
                required: true,
                choices: [
                    { name: 'Add', value: 'add' },
                    { name: 'Remove', value: 'remove' }
                ]
            },
            {
                name: 'user',
                description: 'The user to add/remove the role from',
                type: 6, // USER
                required: true
            },
            {
                name: 'role',
                description: 'The role to add or remove',
                type: 8, // ROLE
                required: true
            }
        ]
    },

    async execute({ interaction, OWNER_ID, data, serverConfig }) {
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

        const action = interaction.options.getString('action');
        const user = interaction.options.getUser('user');
        const role = interaction.options.getRole('role');

        if (!user || !role) {
            return interaction.reply({
                content: 'Missing user or role.',
                ephemeral: true
            });
        }

        try {
            const guild = interaction.guild || await interaction.client.guilds.fetch(interaction.guildId);
            const member = await guild.members.fetch(user.id).catch(() => null);
            const targetRole = await guild.roles.fetch(role.id).catch(() => null);

            if (!member || !targetRole) {
                return interaction.reply({
                    content: 'Could not fetch member or role.',
                    ephemeral: true
                });
            }

            // Check bot permissions
            if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
                return interaction.reply({
                    content: "Bot lacks Manage Roles permission.",
                    ephemeral: true
                });
            }

            // Check role hierarchy
            if (guild.members.me.roles.highest.position <= targetRole.position) {
                return interaction.reply({
                    content: "Bot role must be higher than the target role.",
                    ephemeral: true
                });
            }

            if (action === 'add') {
                await member.roles.add(targetRole, `Role added by ${interaction.user.tag}`);
                return interaction.reply({
                    content: `✅ Added ${targetRole.name} to ${user.tag}.`,
                    ephemeral: true
                });
            }

            if (action === 'remove') {
                await member.roles.remove(targetRole, `Role removed by ${interaction.user.tag}`);
                return interaction.reply({
                    content: `✅ Removed ${targetRole.name} from ${user.tag}.`,
                    ephemeral: true
                });
            }

            return interaction.reply({
                content: 'Unknown action.',
                ephemeral: true
            });

        } catch (err) {
            console.error(err);
            return interaction.reply({
                content: '❌ Error managing role: ' + err.message,
                ephemeral: true
            });
        }
    }
};
