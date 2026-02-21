// commands/trigger.js
// Manage auto-response triggers

const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const db = require('../utils/database');
const path = require('path');

module.exports = {
    register: {
        name: 'trigger',
        description: 'Manage auto-response triggers',
        options: [
            {
                name: 'add',
                description: 'Add a new trigger',
                type: 1, // subcommand
                options: [
                    {
                        name: 'mode',
                        description: 'Response mode: normal or reply',
                        type: 3,
                        required: true,
                        choices: [
                            { name: 'normal', value: 'normal' },
                            { name: 'reply', value: 'reply' }
                        ]
                    },
                    {
                        name: 'msg',
                        description: 'Trigger message (what to watch for)',
                        type: 3,
                        required: true
                    },
                    {
                        name: 'reply',
                        description: 'Response message (what to reply)',
                        type: 3,
                        required: true
                    }
                ]
            },
            {
                name: 'list',
                description: 'List all triggers',
                type: 1 // subcommand
            },
            {
                name: 'remove',
                description: 'Remove a trigger',
                type: 1, // subcommand
                options: [
                    {
                        name: 'msg',
                        description: 'Trigger message to remove',
                        type: 3,
                        required: true
                    }
                ]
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

        const subcommand = interaction.options.getSubcommand();
        
        // Initialize triggers array if not exists
        if (!data.triggers) {
            data.triggers = [];
        }

        if (subcommand === 'add') {
            const mode = interaction.options.getString('mode');
            const msg = interaction.options.getString('msg').toLowerCase();
            const reply = interaction.options.getString('reply');

            // Check if trigger already exists
            const existingIndex = data.triggers.findIndex(t => t.msg === msg);
            if (existingIndex !== -1) {
                return interaction.reply({ 
                    content: `⚠️ A trigger for **"${msg}"** already exists. Remove it first or use a different trigger message.`, 
                    ephemeral: true 
                });
            }

            // Add new trigger
            data.triggers.push({
                msg: msg,
                reply: reply,
                mode: mode,
                createdBy: interaction.user.tag,
                createdAt: new Date().toISOString()
            });
            db.saveData(data);

            return interaction.reply({ 
                content: `✅ **Trigger added!**\n📝 Trigger: "${msg}"\n💬 Response: "${reply}"\n📌 Mode: ${mode}`, 
                ephemeral: true 
            });
        }

        if (subcommand === 'list') {
            if (data.triggers.length === 0) {
                return interaction.reply({ 
                    content: "📝 No triggers configured yet.", 
                    ephemeral: true 
                });
            }

            const embed = new EmbedBuilder()
                .setTitle('📝 Auto-Response Triggers')
                .setDescription(`Total triggers: ${data.triggers.length}`)
                .setColor(0x5865F2)
                .setTimestamp(new Date());

            data.triggers.forEach((trigger, index) => {
                embed.addFields({
                    name: `${index + 1}. "${trigger.msg}"`,
                    value: `💬 Response: "${trigger.reply}"\n📌 Mode: ${trigger.mode}\n👤 By: ${trigger.createdBy}`,
                    inline: false
                });
            });

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        if (subcommand === 'remove') {
            const msg = interaction.options.getString('msg').toLowerCase();
            
            const existingIndex = data.triggers.findIndex(t => t.msg === msg);
            if (existingIndex === -1) {
                return interaction.reply({ 
                    content: "❌ No trigger found for \"" + msg + "\".", 
                    ephemeral: true 
                });
            }

            const removed = data.triggers.splice(existingIndex, 1)[0];
            db.saveData(data);

            return interaction.reply({ 
                content: `✅ **Trigger removed!**\n📝 Trigger: "${removed.msg}"\n💬 Response: "${removed.reply}"`, 
                ephemeral: true 
            });
        }

        return interaction.reply({ content: "Unknown subcommand.", ephemeral: true });
    }
};
