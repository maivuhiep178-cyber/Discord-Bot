// commands/say.js
// simple echo command; only owner or admin with Manage Server permission can use

const { PermissionFlagsBits } = require('discord.js');
const OWNER_ID = process.env.OWNER_ID;

module.exports = {
    register: {
        name: 'say',
        description: 'Bot says a message either normally or as a reply',
        options: [
            { name: 'word', description: 'Text to send', type: 3, required: true },
            {
                name: 'mode',
                description: 'normal or reply',
                type: 3,
                required: true,
                choices: [
                    { name: 'normal', value: 'normal' },
                    { name: 'reply', value: 'reply' }
                ]
            },
            {
                name: 'msgid',
                description: 'Message ID to reply to (required when mode=reply)',
                type: 3,
                required: false
            }
        ]
    },

    async execute({ interaction, data, OWNER_ID }) {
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

        const text = interaction.options.getString('word');
        const mode = interaction.options.getString('mode');
        const msgid = interaction.options.getString('msgid');

        try {
            if (mode === 'normal') {
                await interaction.channel.send(text);
            } else if (mode === 'reply') {
                if (!msgid) {
                    return interaction.reply({ content: 'msgid is required when using reply mode.', ephemeral: true });
                }
                const msg = await interaction.channel.messages.fetch(msgid).catch(() => null);
                if (!msg) {
                    return interaction.reply({ content: 'Could not find message with that ID.', ephemeral: true });
                }
                await msg.reply(text);
            } else {
                return interaction.reply({ content: 'Unknown mode.', ephemeral: true });
            }

            return interaction.reply({ content: '✅ Sent.', ephemeral: true });
        } catch (err) {
            console.error(err);
            return interaction.reply({ content: '❌ Failed to send message: ' + err.message, ephemeral: true });
        }
    }
};
