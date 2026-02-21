// commands/help.js
const { EmbedBuilder } = require('discord.js');

module.exports = {
    register: {
        name: 'help',
        description: 'Show a list of available bot commands',
    },

    async execute({ interaction }) {

        const banner = 
"╔══════════════════════════════════════╗\n" +
"║        Welcome to PingPolice         ║\n" +
"║   Your Mass Ping Protection System   ║\n" +
"╚══════════════════════════════════════╝\n";

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle('🛡️ PingPolice Commands')
            .setDescription("`" + "`" + "`\n" + banner + "`" + "`" + "`\n")
            .setThumbnail(interaction.client.user.displayAvatarURL({ dynamic: true }))
            .addFields(
                {
                    name: '📌 General Commands',
                    value:
                        '• `/say` — Bot says a message in normal or reply mode\n' +
                        '• `/adduser` — Add a user to receive ping alerts\n' +
                        '• `/removeuser` — Remove a user from ping alerts\n' +
                        '• `/invite` — Invite bot to join a server (owner only)\n' +
                        '• `/trust` — Trust a server by adding it to approved list\n' +
                        '• `/reset` — Reset bot data (owner only)',
                    inline: false
                },
                {
                    name: '🔨 Moderation Commands',
                    value:
                        '• `/ban` — Ban a user with optional duration and reason\n' +
                        '• `/mute` — Timeout (mute) a user with duration\n' +
                        '• `/kick` — Kick a user from the server\n' +
                        '• `/softban` — Ban and delete messages, allows user to rejoin\n' +
                        '• `/role` — Add or remove a role from a user\n' +
                        '• `/moderationban` — Permanent ban, deletes all messages (7 days)',
                    inline: false
                },
                {
                    name: '🔔 Ping Monitoring',
                    value:
                        '• `/addping` — Add a role to the ping monitoring list\n' +
                        '• `/removeping` — Remove a role from ping monitoring\n' +
                        '• `/trigger` — Manage auto-response triggers (add/list/remove)',
                    inline: false
                },
                {
                    name: '🛡️ Utility Commands',
                    value:
                        '• `/addtcrole` — Add role to toxic filter exempt list',
                    inline: false
                },
                {
                    name: '💡 Usage Examples',
                    value:
                        '`' + '`' + '`\n' +
                        '/say word:Hello mode:reply\n' +
                        '/ban user:@user time:7d reason:Spam\n' +
                        '/mute user:@user time:1h\n' +
                        '/addping role:@MassPingRole\n' +
                        '/trigger add mode:normal msg:hi reply:Hello!' +
                        '\n' + '`' + '`' + '`',
                    inline: false
                }
            )
            .setFooter({
                text: 'PingPolice • Protection | Speed | Precision',
                iconURL: interaction.client.user.displayAvatarURL({ dynamic: true })
            })
            .setTimestamp();

        await interaction.reply({
            embeds: [embed],
            ephemeral: true
        });
    }
};
